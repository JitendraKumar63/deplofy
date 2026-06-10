require('dotenv').config();
const express = require('express');
const http = require('http');
const path = require('path');
const { Server } = require('socket.io');
const cors = require('cors');
const deployRoutes = require('./routes/deployRoutes');
const { router: authRoutes } = require('./routes/authRoutes');

// Static file server (port 8080) — serves deployed apps without Docker
const staticApp = express();
const PUBLIC_DIR = path.join(__dirname, '..', 'docker', 'nginx', 'public');

staticApp.use((req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  next();
});

// Serve static assets (JS, CSS, images, etc.) directly
staticApp.use(express.static(PUBLIC_DIR));

// SPA fallback: /slug or /slug/ or /slug/any/deep/path → /slug/index.html
staticApp.use((req, res) => {
  const parts = req.url.split('/').filter(Boolean);
  const slug = parts[0];
  if (!slug) {
    return res.status(200).send('<h2>DeployNow — Static Server Running</h2><p>Access deployed apps at <code>/SLUG/</code></p>');
  }
  const indexFile = path.join(PUBLIC_DIR, slug, 'index.html');
  res.sendFile(indexFile, err => {
    if (err) res.status(404).send(`<h2>404 — App "${slug}" not found</h2>`);
  });
});


const app = express();
const server = http.createServer(app);

const io = new Server(server, {
  cors: { origin: '*', methods: ['GET', 'POST'] }
});

// ── CORS ──────────────────────────────────────────────────────────────────────
app.use(cors({
  origin: '*',
  methods: ['GET', 'POST', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'x-api-key']
}));
app.use(express.json());

// ── Request logger ────────────────────────────────────────────────────────────
app.use((req, res, next) => {
  console.log(`[${new Date().toISOString()}] ${req.method} ${req.url}`);
  next();
});

// ── Pass io globally so worker can use it ─────────────────────────────────────
global._io = io;

// ── Try to connect BullMQ (Redis optional) ────────────────────────────────────
let deployQueue = null;

async function tryConnectQueue() {
  let testQueue = null;
  try {
    const { Queue } = require('bullmq');
    // enableOfflineQueue:false + short connectTimeout means we fail fast instead of retrying forever
    const redisOpts = {
      host: process.env.REDIS_HOST || '127.0.0.1',
      port: parseInt(process.env.REDIS_PORT) || 6379,
      connectTimeout: 3000,
      maxRetriesPerRequest: 0,
      enableOfflineQueue: false,
      lazyConnect: true,
    };
    testQueue = new Queue('deploy-queue', { connection: redisOpts });

    // Explicitly try to connect — will throw quickly if Redis is down
    await testQueue.waitUntilReady();
    deployQueue = testQueue;
    console.log('✅ Connected to Redis — using BullMQ queue');

    // Start worker only if Redis is available
    require('./workers/builderWorker');
  } catch (err) {
    // Close the queue client so ioredis stops retrying
    if (testQueue) {
      try { await testQueue.close(); } catch (_) {}
    }
    console.warn('⚠️  Redis not available — running in DIRECT mode (no queue)');
    console.warn('   Start Redis/Docker to enable BullMQ queue mode');
    deployQueue = null;
  }
}

// ── Make queue + io available to routes ───────────────────────────────────────
app.use((req, res, next) => {
  req.deployQueue = deployQueue;
  req.io = io;
  next();
});

// ── Routes ─────────────────────────────────────────────────────────────────────
app.use('/api/auth', authRoutes);
app.use('/api', deployRoutes);

// ── Health check ───────────────────────────────────────────────────────────────
app.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    mode: deployQueue ? 'queue' : 'direct',
    timestamp: new Date().toISOString()
  });
});

// ── WebSocket ──────────────────────────────────────────────────────────────────
io.on('connection', (socket) => {
  console.log(`🔌 Client connected: ${socket.id}`);
  socket.on('subscribe', (jobId) => {
    socket.join(jobId);
    console.log(`🔔 Socket ${socket.id} subscribed to job ${jobId}`);
  });
  socket.on('disconnect', () => {
    console.log(`🔌 Client disconnected: ${socket.id}`);
  });
});

// ── Error handler ──────────────────────────────────────────────────────────────
app.use((err, req, res, next) => {
  console.error('Server error:', err);
  res.status(500).json({ error: err.message || 'Internal server error' });
});

// ── Start ──────────────────────────────────────────────────────────────────────
const PORT        = process.env.PORT        || 3001;
const STATIC_PORT = process.env.STATIC_PORT || 8080;

async function start() {
  await tryConnectQueue();

  // API + WebSocket server
  server.listen(PORT, '127.0.0.1', () => {
    console.log(`\n🚀 DeployNow Backend  → http://localhost:${PORT}`);
    console.log(`   Health             → http://localhost:${PORT}/health`);
  });

  // Static file server — only starts if port 8080 is free (Docker/Nginx not running)
  const staticServer = staticApp.listen(STATIC_PORT, '127.0.0.1', () => {
    console.log(`🌐 Static file server → http://localhost:${STATIC_PORT}`);
    console.log(`   Deployed apps at   → http://localhost:${STATIC_PORT}/SLUG/\n`);
  });

  staticServer.on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
      console.log(`ℹ️  Port ${STATIC_PORT} already in use (Docker/Nginx running) — using Nginx to serve apps.\n`);
    } else {
      console.error('Static server error:', err.message);
    }
  });
}

start();

module.exports = { io };

