const fs = require('fs');
const path = require('path');
const { promisify } = require('util');
const cp = require('child_process');

const execAsync = promisify(cp.exec);

async function deployBuild(buildOutputPath, slug) {
  const destPath = path.join(__dirname, '..', '..', 'docker', 'nginx', 'public', slug);
  
  if (!fs.existsSync(destPath)) {
    fs.mkdirSync(destPath, { recursive: true });
  }

  // Windows simple directory copy
  // we could use 'xcopy' or modern 'fs.cpSync' since Node v16.7.0
  fs.cpSync(buildOutputPath, destPath, { recursive: true });
  
  return destPath;
}

module.exports = { deployBuild };
