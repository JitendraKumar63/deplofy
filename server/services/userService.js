const fs   = require('fs');
const path = require('path');

const DATA_DIR  = path.join(__dirname, '..', 'data');
const USERS_FILE = path.join(DATA_DIR, 'users.json');

function ensureUsersFile() {
  if (!fs.existsSync(DATA_DIR))  fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(USERS_FILE)) fs.writeFileSync(USERS_FILE, '[]', 'utf-8');
}

function loadUsers() {
  ensureUsersFile();
  try { return JSON.parse(fs.readFileSync(USERS_FILE, 'utf-8')); }
  catch { return []; }
}

function writeUsers(users) {
  ensureUsersFile();
  fs.writeFileSync(USERS_FILE, JSON.stringify(users, null, 2), 'utf-8');
}

function findUserByEmail(email) {
  return loadUsers().find(u => u.email === email.toLowerCase()) || null;
}

function findUserById(id) {
  return loadUsers().find(u => u.id === id) || null;
}

function createUser({ id, name, email, passwordHash }) {
  const users = loadUsers();
  const user  = { id, name, email: email.toLowerCase(), passwordHash, createdAt: new Date().toISOString() };
  users.push(user);
  writeUsers(users);
  return user;
}

module.exports = { findUserByEmail, findUserById, createUser };
