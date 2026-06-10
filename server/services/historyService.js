const fs = require('fs');
const path = require('path');

const DATA_DIR = path.join(__dirname, '..', 'data');
const DATA_FILE = path.join(DATA_DIR, 'deployments.json');

function ensureDataFile() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(DATA_FILE)) fs.writeFileSync(DATA_FILE, '[]', 'utf-8');
}

function loadDeployments() {
  ensureDataFile();
  try {
    return JSON.parse(fs.readFileSync(DATA_FILE, 'utf-8'));
  } catch {
    return [];
  }
}

function writeDeployments(deployments) {
  ensureDataFile();
  fs.writeFileSync(DATA_FILE, JSON.stringify(deployments, null, 2), 'utf-8');
}

async function saveDeployment(record) {
  const deployments = loadDeployments();
  // Prepend so newest is first
  deployments.unshift(record);
  writeDeployments(deployments);
}

function getAllDeployments() {
  return loadDeployments();
}

function deleteDeployment(id) {
  const deployments = loadDeployments();
  const idx = deployments.findIndex(d => d.id === id);
  if (idx === -1) return null;
  const [removed] = deployments.splice(idx, 1);
  writeDeployments(deployments);
  return removed;
}

module.exports = { saveDeployment, getAllDeployments, deleteDeployment };
