const express = require('express');
const { v4: uuidv4 } = require('uuid');
const fs = require('fs');
const path = require('path');
const { getAllDeployments, deleteDeployment, saveDeployment } = require('../services/historyService');
const { requireAuth } = require('./authRoutes');

// Windows-safe rimraf: strips read-only attributes before deletion (prevents EPERM on .git dirs)
function rimrafSync(dirPath) {
  if (!fs.existsSync(dirPath)) return;
  const entries = fs.readdirSync(dirPath, { withFileTypes: true });
  for (const entry of entries) {
    const full = path.join(dirPath, entry.name);
    try { fs.chmodSync(full, 0o666); } catch (_) {}
    if (entry.isDirectory()) rimrafSync(full);
    else try { fs.unlinkSync(full); } catch (_) {}
  }
  try { fs.rmdirSync(dirPath); } catch (_) {}
}

const router = express.Router();

// ── POST /api/deploy ───────────────────────────────────────────────────────────
router.post('/deploy', requireAuth, async (req, res) => {
  let { repoUrl } = req.body;
  console.log(`[deploy] Received request: ${repoUrl}`);

  if (!repoUrl || typeof repoUrl !== 'string' || !repoUrl.trim()) {
    return res.status(400).json({ error: 'repoUrl is required and must be a non-empty string' });
  }

  // Sanitize url to remove any leading/trailing spaces or invisible chars
  repoUrl = repoUrl.trim();

  const jobId = uuidv4();
  const queue = req.deployQueue;

  try {
    if (queue) {
      await queue.add('deploy-job', { jobId, repoUrl }, { jobId });
      console.log(`[deploy] Job ${jobId} added to queue`);
    } else {
      console.log(`[deploy] Running job ${jobId} in direct mode (no queue)`);
      setImmediate(() => runJobDirectly({ jobId, repoUrl }));
    }

    res.json({ jobId, status: 'queued', message: 'Deployment queued successfully' });
  } catch (err) {
    console.error(`[deploy] Failed to start job:`, err);
    res.status(500).json({ error: 'Failed to queue deployment: ' + err.message });
  }
});

// ── GET /api/deployments ───────────────────────────────────────────────────────
router.get('/deployments', (req, res) => {
  try {
    const deployments = getAllDeployments();
    res.json({ deployments });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── DELETE /api/deployments/:id ────────────────────────────────────────────────
router.delete('/deployments/:id', requireAuth, (req, res) => {
  const { id } = req.params;
  const removed = deleteDeployment(id);

  if (!removed) {
    return res.status(404).json({ error: 'Deployment not found' });
  }

  // Also remove the deployed nginx folder if it exists
  if (removed.slug) {
    const nginxPath = path.join(__dirname, '..', '..', 'docker', 'nginx', 'public', removed.slug);
    try {
      if (fs.existsSync(nginxPath)) {
        fs.rmSync(nginxPath, { recursive: true, force: true });
        console.log(`[delete] Removed nginx folder: ${removed.slug}`);
      }
    } catch (e) {
      console.warn(`[delete] Could not remove nginx folder: ${e.message}`);
    }
  }

  res.json({ success: true, removed });
});

// ── GET /api/status/:jobId (poll fallback) ─────────────────────────────────────
router.get('/status/:jobId', (req, res) => {
  res.json({ jobId: req.params.jobId, message: 'Use WebSocket for real-time status' });
});

// ── Direct job runner (no Redis/BullMQ) ───────────────────────────────────────
async function runJobDirectly(data) {
  const { cloneRepo } = require('../services/gitService');
  const { detectAndBuild } = require('../services/buildService');
  const { deployBuild } = require('../services/deployService');
  const { generateRandomSlug } = require('../services/urlService');
  const { jobId, repoUrl } = data;
  const io = global._io;
  const tmpPath = path.join(__dirname, '..', 'tmp', jobId);

  const emitStatus = (status) => {
    if (io) io.to(jobId).emit('status', status);
    console.log(`[${jobId}] Status → ${status}`);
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
    emitLog(`✅ Build complete`);

    emitLog('🚚 Deploying files...');
    const slug = generateRandomSlug();
    await deployBuild(buildPath, slug);

    const publicUrl = `http://localhost:8080/${slug}/`;
    emitLog(`🎉 Deployed! URL: ${publicUrl}`);
    emitStatus('success');
    if (io) io.to(jobId).emit('deployedUrl', publicUrl);

    await saveDeployment({ id: jobId, repoUrl, url: publicUrl, slug, status: 'success', timestamp: new Date().toISOString() });

  } catch (error) {
    emitLog(`❌ Error: ${error.message}`, true);
    emitStatus('failed');
    await saveDeployment({ id: jobId, repoUrl, url: null, slug: null, status: 'failed', timestamp: new Date().toISOString() });
  } finally {
    // Cleanup tmp using Windows-safe rimraf
    try {
      rimrafSync(tmpPath);
      console.log(`[${jobId}] 🧹 Cleaned up tmp dir`);
    } catch (e) {
      console.warn(`[${jobId}] Could not clean tmp: ${e.message}`);
    }
  }
}

module.exports = router;
