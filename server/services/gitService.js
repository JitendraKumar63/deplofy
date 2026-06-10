const simpleGit = require('simple-git');
const path = require('path');
const fs = require('fs');

async function cloneRepo(repoUrl, jobId) {
  const clonePath = path.join(__dirname, '..', 'tmp', jobId);
  
  if (!fs.existsSync(clonePath)) {
    fs.mkdirSync(clonePath, { recursive: true });
  }

  const git = simpleGit();
  await git.clone(repoUrl, clonePath);
  return clonePath;
}

module.exports = { cloneRepo };
