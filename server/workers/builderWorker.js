const { Worker } = require('bullmq');
const fs = require('fs');
const path = require('path');
const { cloneRepo } = require('../services/gitService');
const { detectAndBuild } = require('../services/buildService');
const { deployBuild } = require('../services/deployService');
const { generateRandomSlug } = require('../services/urlService');
const { saveDeployment } = require('../services/historyService');

// Windows-safe recursive delete: strips read-only flags before removal (fixes EPERM on .git dirs)
function rimrafSync(dirPath) {
  if (!fs.existsSync(dirPath)) return;
  // Walk and chmod before deleting
  const entries = fs.readdirSync(dirPath, { withFileTypes: true });
  for (const entry of entries) {
    const full = path.join(dirPath, entry.name);
    try { fs.chmodSync(full, 0o666); } catch (_) {}
    if (entry.isDirectory()) {
      rimrafSync(full);
    } else {
      try { fs.unlinkSync(full); } catch (_) {}
    }
  }
  try { fs.rmdirSync(dirPath); } catch (_) {}
}

const worker = new Worker('deploy-queue', async (job) => {
  const { jobId, repoUrl } = job.data;
  const io = global._io;
  const tmpPath = path.join(__dirname, '..', 'tmp', jobId);

  const emitStatus = (status) => {
    if (io) io.to(jobId).emit('status', status);
    console.log(`[${jobId}] Status: ${status}`);
  };

  const emitLog = (message, error = false) => {
    if (io) io.to(jobId).emit('log', { message, error });
    console.log(`[${jobId}] ${error ? 'ERR' : 'LOG'}: ${message}`);
  };

  emitStatus('building');
  emitLog(`🚀 Starting deployment for: ${repoUrl}`);

  try {
    emitLog('📦 Cloning repository...');
    const projectPath = await cloneRepo(repoUrl, jobId);
    emitLog(`✅ Repository cloned`);

    emitLog('🔧 Detecting project type and building...');
    const buildPath = await detectAndBuild(projectPath, io, jobId);
    emitLog(`✅ Build output at: ${buildPath}`);

    emitLog('🚚 Deploying files...');
    const slug = generateRandomSlug();
    await deployBuild(buildPath, slug);

    const publicUrl = `http://localhost:8080/${slug}/`;
    emitLog(`🎉 Deployed! URL: ${publicUrl}`);
    emitStatus('success');

    if (io) io.to(jobId).emit('deployedUrl', publicUrl);

    // Persist deployment record
    await saveDeployment({ id: jobId, repoUrl, url: publicUrl, slug, status: 'success', timestamp: new Date().toISOString() });

  } catch (error) {
    console.error(`[${jobId}] Job failed:`, error);
    emitLog(`❌ Error: ${error.message}`, true);
    emitStatus('failed');
    await saveDeployment({ id: jobId, repoUrl, url: null, slug: null, status: 'failed', timestamp: new Date().toISOString() });
    throw error;
  } finally {
    // Cleanup tmp directory using Windows-safe rimraf (handles read-only .git files)
    try {
      rimrafSync(tmpPath);
      console.log(`[${jobId}] 🧹 Cleaned up tmp dir`);
    } catch (cleanupErr) {
      console.warn(`[${jobId}] ⚠️ Could not clean tmp dir: ${cleanupErr.message}`);
    }
  }
}, {
  connection: {
    host: process.env.REDIS_HOST || '127.0.0.1',
    port: parseInt(process.env.REDIS_PORT) || 6379
  }
});

worker.on('failed', (job, err) => {
  console.error(`Worker failed job ${job?.id}: ${err.message}`);
});

worker.on('completed', (job) => {
  console.log(`✅ Worker completed job ${job.id}`);
});

console.log('🔨 Builder worker started');

module.exports = worker;
