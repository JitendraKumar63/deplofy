const { exec } = require('child_process');
const fs = require('fs');
const path = require('path');

function executeCommand(command, cwd, io, jobId) {
  return new Promise((resolve, reject) => {
    const child = exec(command, { cwd });

    child.stdout.on('data', (data) => {
      if (io) io.to(jobId).emit('log', { message: data.trim() });
    });

    child.stderr.on('data', (data) => {
      if (io) io.to(jobId).emit('log', { message: data.trim(), error: false }); // stderr is often just warnings
    });

    child.on('close', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`Command failed with exit code ${code}`));
    });
  });
}

// Find the first directory that has a package.json with a build script
function findBuildableDir(baseDir) {
  const candidates = [
    baseDir,           // root
    path.join(baseDir, 'client'),
    path.join(baseDir, 'frontend'),
    path.join(baseDir, 'app'),
    path.join(baseDir, 'web'),
  ];

  for (const dir of candidates) {
    const pkgPath = path.join(dir, 'package.json');
    if (fs.existsSync(pkgPath)) {
      try {
        const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf-8'));
        if (pkg.scripts && pkg.scripts.build) {
          return { dir, pkg };
        }
      } catch (_) {}
    }
  }

  // If no build script found anywhere, return root package.json if it exists
  const rootPkg = path.join(baseDir, 'package.json');
  if (fs.existsSync(rootPkg)) {
    return { dir: baseDir, pkg: JSON.parse(fs.readFileSync(rootPkg, 'utf-8')) };
  }

  return null;
}

// Find the built output directory
function findBuildOutput(buildDir) {
  const possibleDirs = ['dist', 'build', 'out', '.next', 'public'];
  for (const dir of possibleDirs) {
    const candidate = path.join(buildDir, dir);
    if (fs.existsSync(candidate) && fs.statSync(candidate).isDirectory()) {
      // Make sure it has at least an index.html
      const hasIndex = fs.existsSync(path.join(candidate, 'index.html'));
      if (hasIndex) return candidate;
    }
  }
  return null;
}

async function detectAndBuild(projectPath, io, jobId) {
  const emit = (msg, error = false) => {
    if (io) io.to(jobId).emit('log', { message: msg, error });
    console.log(`[${jobId}] ${msg}`);
  };

  // Is it a plain static site? (has index.html at root, no package.json)
  const rootIndex = path.join(projectPath, 'index.html');
  const rootPkg   = path.join(projectPath, 'package.json');

  if (fs.existsSync(rootIndex) && !fs.existsSync(rootPkg)) {
    emit('📄 Static HTML site detected — no build required.');
    return projectPath;
  }

  // Find a directory with a buildable package.json
  const found = findBuildableDir(projectPath);

  if (!found) {
    emit('📄 No package.json found — deploying as static site.');
    return projectPath;
  }

  const { dir: buildDir, pkg } = found;
  const isSubDir = buildDir !== projectPath;
  if (isSubDir) {
    emit(`📁 Found buildable sub-directory: ${path.relative(projectPath, buildDir)}`);
  }

  emit('📦 Installing dependencies...');
  await executeCommand('npm install --legacy-peer-deps', buildDir, io, jobId);

  if (pkg.scripts && pkg.scripts.build) {
    emit('🔨 Building project...');
    await executeCommand('npm run build', buildDir, io, jobId);

    const builtOut = findBuildOutput(buildDir);
    if (builtOut) {
      emit(`✅ Build output found at: ${path.relative(projectPath, builtOut)}`);
      return builtOut;
    }

    // Fallback: maybe it built but to a non-standard directory
    emit('⚠️  Could not find standard build output (dist/build). Deploying source.');
    return buildDir;
  }

  emit('ℹ️  No build script. Deploying as-is.');
  return buildDir;
}

module.exports = { detectAndBuild };
