import { useState, useEffect, useRef, useCallback } from 'react'
import {
  Rocket, GitBranch, Globe, Wifi, WifiOff, ChevronRight,
  Trash2, RefreshCw, CheckCircle, XCircle, BarChart2,
  Clock, X, AlertTriangle, LogOut, ServerCrash
} from 'lucide-react'
import io from 'socket.io-client'
import DeployStatus from './components/DeployStatus'
import LogsTerminal from './components/LogsTerminal'
import AuthPage from './pages/AuthPage'
import { useAuth } from './context/AuthContext'

// ── Socket (relative — proxied by Vite) ───────────────────────────────────────
const socket = io({ autoConnect: true, path: '/socket.io' })

// ── Helpers ───────────────────────────────────────────────────────────────────
function fmtDate(iso) {
  if (!iso) return '—'
  const d = new Date(iso)
  return d.toLocaleDateString() + ' ' + d.toLocaleTimeString()
}

function authHeaders(token) {
  return {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {})
  }
}

// ── Stats Bar ─────────────────────────────────────────────────────────────────
function StatsBar({ deployments }) {
  const total    = deployments.length
  const successes = deployments.filter(d => d.status === 'success').length
  const rate     = total === 0 ? 0 : Math.round((successes / total) * 100)
  const last     = deployments[0]?.timestamp

  return (
    <div className="grid grid-cols-3 gap-4">
      {[
        { label: 'Total Deploys', value: total,                  icon: BarChart2,   color: 'text-primary' },
        { label: 'Success Rate',  value: `${rate}%`,             icon: CheckCircle, color: rate >= 80 ? 'text-success' : 'text-warning' },
        { label: 'Last Deploy',   value: last ? fmtDate(last) : 'Never', icon: Clock, color: 'text-gray-300', small: true },
      ].map(({ label, value, icon: Icon, color, small }) => (
        <div key={label} className="bg-[#111827] border border-gray-800 rounded-xl px-5 py-4 flex items-center gap-4">
          <div className={`p-2 rounded-lg bg-gray-800 ${color}`}><Icon className="w-4 h-4" /></div>
          <div>
            <p className="text-xs text-gray-500 mb-0.5">{label}</p>
            <p className={`font-bold ${color} ${small ? 'text-sm' : 'text-xl'}`}>{value}</p>
          </div>
        </div>
      ))}
    </div>
  )
}

// ── History Card ──────────────────────────────────────────────────────────────
function HistoryCard({ deployment, onDelete, onRedeploy }) {
  const [confirming, setConfirming] = useState(false)

  return (
    <div className={`flex items-center justify-between px-5 py-4 bg-[#111827] border rounded-xl transition-all ${
      confirming ? 'border-danger/50 bg-danger/5' : 'border-gray-800 hover:border-gray-700'
    }`}>
      <div className="flex items-center gap-3 min-w-0 flex-1">
        <div className={`w-2 h-2 rounded-full flex-shrink-0 ${
          deployment.status === 'success' ? 'bg-success' : 'bg-danger'
        }`} />
        <div className="min-w-0">
          <p className="text-sm text-gray-300 truncate font-mono">{deployment.repoUrl}</p>
          <p className="text-xs text-gray-600 mt-0.5">{fmtDate(deployment.timestamp)}</p>
        </div>
      </div>

      <div className="flex items-center gap-3 flex-shrink-0 ml-4">
        {deployment.url && (
          <a href={deployment.url} target="_blank" rel="noopener noreferrer"
            className="text-xs text-primary hover:text-blue-400 font-mono transition-colors hidden sm:block">
            {deployment.url}
          </a>
        )}

        <button onClick={() => onRedeploy(deployment.repoUrl)} title="Redeploy"
          className="p-1.5 rounded-lg text-gray-500 hover:text-primary hover:bg-primary/10 transition-all">
          <RefreshCw className="w-3.5 h-3.5" />
        </button>

        <button
          onClick={() => { if (!confirming) { setConfirming(true); return } onDelete(deployment.id); setConfirming(false) }}
          title={confirming ? 'Click again to confirm' : 'Delete'}
          className={`p-1.5 rounded-lg transition-all flex items-center gap-1 ${
            confirming ? 'text-danger bg-danger/10 text-xs px-2' : 'text-gray-500 hover:text-danger hover:bg-danger/10'
          }`}
        >
          {confirming ? <><AlertTriangle className="w-3 h-3" /> Confirm</> : <Trash2 className="w-3.5 h-3.5" />}
        </button>
        {confirming && (
          <button onClick={() => setConfirming(false)}
            className="p-1.5 rounded-lg text-gray-500 hover:text-white transition-colors">
            <X className="w-3 h-3" />
          </button>
        )}
      </div>
    </div>
  )
}

// ── Server Offline Banner ─────────────────────────────────────────────────────
function OfflineBanner() {
  return (
    <div className="flex items-center gap-3 px-5 py-3.5 rounded-xl bg-orange-500/10 border border-orange-500/25
      text-orange-300 text-sm mb-2 animate-fade-in-down">
      <ServerCrash className="w-4 h-4 flex-shrink-0" />
      <span>
        <strong>Server unreachable.</strong> Make sure the backend is running on port 3001
        (<code className="text-orange-200 text-xs">cd server &amp;&amp; node server.js</code>).
      </span>
    </div>
  )
}

// ── Main App ──────────────────────────────────────────────────────────────────
function Dashboard() {
  const { user, token, logout } = useAuth()

  const [repoUrl, setRepoUrl]       = useState('')
  const [jobId, setJobId]           = useState(null)
  const [status, setStatus]         = useState('idle')
  const [logs, setLogs]             = useState([])
  const [deployedUrl, setDeployedUrl] = useState('')
  const [isOffline, setIsOffline]   = useState(!navigator.onLine)
  const [deployments, setDeployments] = useState([])
  const [serverDown, setServerDown] = useState(false)

  // ── Online/offline ──────────────────────────────────────────────────────────
  useEffect(() => {
    const up = () => setIsOffline(false)
    const dn = () => setIsOffline(true)
    window.addEventListener('online', up)
    window.addEventListener('offline', dn)
    return () => { window.removeEventListener('online', up); window.removeEventListener('offline', dn) }
  }, [])

  // ── Load history ────────────────────────────────────────────────────────────
  const loadHistory = useCallback(() => {
    fetch('/api/deployments', { headers: authHeaders(token) })
      .then(r => r.json())
      .then(data => { if (data.deployments) setDeployments(data.deployments); setServerDown(false) })
      .catch(() => setServerDown(true))
  }, [token])

  useEffect(() => { loadHistory() }, [loadHistory])

  // ── Socket subscriptions ────────────────────────────────────────────────────
  useEffect(() => {
    if (!jobId) return
    socket.emit('subscribe', jobId)

    const onStatus = (s) => setStatus(s)
    const onLog    = (log) => setLogs(prev => [...prev, log])
    const onUrl    = (url) => { setDeployedUrl(url); loadHistory() }

    socket.on('status', onStatus)
    socket.on('log', onLog)
    socket.on('deployedUrl', onUrl)

    return () => {
      socket.off('status', onStatus)
      socket.off('log', onLog)
      socket.off('deployedUrl', onUrl)
    }
  }, [jobId, loadHistory])

  // ── Deploy ──────────────────────────────────────────────────────────────────
  const handleDeploy = async (e, overrideUrl) => {
    if (e) e.preventDefault()
    let url = overrideUrl || repoUrl
    if (!url?.trim()) return
    url = url.trim()

    setRepoUrl(url)
    setStatus('queued')
    setLogs([])
    setDeployedUrl('')
    setJobId(null)
    setServerDown(false)

    try {
      const res  = await fetch('/api/deploy', {
        method: 'POST',
        headers: authHeaders(token),
        body: JSON.stringify({ repoUrl: url }),
      })
      const data = await res.json()

      if (res.status === 401) {
        setStatus('failed')
        setLogs([{ message: '401 Unauthorized — your session may have expired. Please log in again.', error: true }])
        return
      }
      if (data.jobId) {
        setJobId(data.jobId)
      } else {
        setStatus('failed')
        setLogs([{ message: data.error || 'Failed to queue deployment', error: true }])
      }
    } catch {
      setStatus('failed')
      setServerDown(true)
      setLogs([{ message: 'Cannot reach the server. Is the backend running on port 3001?', error: true }])
    }
  }

  const handleRedeploy = useCallback((url) => {
    handleDeploy(null, url)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }, [token])

  const handleDelete = useCallback(async (id) => {
    try {
      const res = await fetch(`/api/deployments/${id}`, {
        method: 'DELETE',
        headers: authHeaders(token),
      })
      if (res.ok) setDeployments(prev => prev.filter(d => d.id !== id))
    } catch (err) {
      console.error('Delete failed:', err)
    }
  }, [token])

  // ── Offline screen ──────────────────────────────────────────────────────────
  if (isOffline) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen gap-5 p-6 text-center">
        <div className="w-20 h-20 rounded-full bg-gray-800 flex items-center justify-center border border-gray-700">
          <WifiOff className="w-9 h-9 text-gray-400" />
        </div>
        <div>
          <h1 className="text-2xl font-bold mb-2">You are offline</h1>
          <p className="text-gray-400 max-w-sm">The dashboard is available offline, but you need an internet connection to trigger deployments.</p>
        </div>
        <span className="px-4 py-1.5 rounded-full bg-gray-800 border border-gray-700 text-sm text-gray-400">
          Reconnect to resume
        </span>
      </div>
    )
  }

  const isDeploying = status === 'queued' || status === 'building'

  return (
    <div className="min-h-screen flex flex-col">

      {/* Top Nav */}
      <nav className="flex items-center justify-between px-8 py-4 border-b border-gray-800
        bg-[#0B0F19]/80 backdrop-blur-sm sticky top-0 z-10">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 bg-blue-600 rounded-lg flex items-center justify-center shadow-lg shadow-blue-600/20">
            <Rocket className="w-4 h-4 text-white" />
          </div>
          <span className="font-bold text-lg tracking-tight">DeployNow</span>
        </div>

        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2 text-sm text-gray-400">
            <Wifi className="w-4 h-4 text-success" />
            <span className="hidden sm:inline">Connected</span>
          </div>

          {/* User info */}
          {user && (
            <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-lg bg-gray-800/60 border border-gray-700">
              <div className="w-6 h-6 rounded-full bg-blue-600 flex items-center justify-center text-xs font-bold">
                {user.name?.[0]?.toUpperCase() || 'U'}
              </div>
              <span className="text-sm text-gray-300">{user.name}</span>
            </div>
          )}

          <button
            id="logout-btn"
            onClick={logout}
            title="Sign out"
            className="flex items-center gap-2 px-3 py-1.5 rounded-lg text-gray-400
              hover:text-white hover:bg-gray-800 transition-all text-sm"
          >
            <LogOut className="w-4 h-4" />
            <span className="hidden sm:inline">Logout</span>
          </button>
        </div>
      </nav>

      <div className="flex-grow max-w-6xl w-full mx-auto px-6 py-10 space-y-10">

        {/* Hero */}
        <div className="text-center space-y-3 animate-fade-in-down">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-500/10
            border border-blue-500/20 text-blue-400 text-xs font-medium mb-2">
            <span className="w-1.5 h-1.5 rounded-full bg-blue-400 animate-pulse" />
            Automated Deployments
          </div>
          <h1 className="text-5xl font-black tracking-tighter">
            Ship code{' '}
            <span className="bg-gradient-to-r from-blue-500 to-cyan-400 bg-clip-text text-transparent">instantly.</span>
          </h1>
          <p className="text-gray-400 text-lg max-w-xl mx-auto">
            Paste a Git URL, click deploy, get a live link. That's it.
          </p>
        </div>

        {/* Stats Bar */}
        {deployments.length > 0 && (
          <div className="animate-fade-in-up"><StatsBar deployments={deployments} /></div>
        )}

        {/* Server offline banner */}
        {serverDown && <OfflineBanner />}

        {/* Deploy Input */}
        <div className="bg-[#111827] border border-gray-800 rounded-2xl p-6 shadow-2xl animate-fade-in-up">
          <form onSubmit={handleDeploy} className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-grow">
              <GitBranch className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-500 w-5 h-5 pointer-events-none" />
              <input
                id="repo-url-input"
                type="url"
                placeholder="https://github.com/username/repo"
                className="w-full bg-[#0B0F19] text-white border border-gray-700 rounded-xl py-3.5 pl-12 pr-4
                  focus:outline-none focus:ring-2 focus:ring-blue-500/60 focus:border-blue-500/50
                  transition-all placeholder-gray-600"
                value={repoUrl}
                onChange={(e) => setRepoUrl(e.target.value)}
                required
                disabled={isDeploying}
              />
            </div>
            <button
              id="deploy-button"
              type="submit"
              disabled={isDeploying}
              className="bg-blue-600 hover:bg-blue-500 active:scale-95 disabled:opacity-50
                disabled:cursor-not-allowed text-white font-semibold py-3.5 px-8 rounded-xl
                transition-all shadow-lg shadow-blue-600/20 flex items-center gap-2 whitespace-nowrap"
            >
              {isDeploying ? (
                <>
                  <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  Deploying...
                </>
              ) : (
                <><Rocket className="w-4 h-4" /> Deploy</>
              )}
            </button>
          </form>
        </div>

        {/* Status + Logs Panel */}
        {status !== 'idle' && (
          <div className="grid lg:grid-cols-[320px_1fr] gap-6 animate-fade-in-up">
            <div className="space-y-4">
              <div className="bg-[#111827] border border-gray-800 rounded-2xl p-5 shadow-xl">
                <h2 className="text-sm font-semibold text-gray-400 uppercase tracking-widest mb-4">
                  Deployment Status
                </h2>
                <DeployStatus status={status} />
              </div>

              {deployedUrl && status === 'success' && (
                <a href={deployedUrl} target="_blank" rel="noopener noreferrer"
                  className="block bg-success/5 border border-success/25 rounded-2xl p-5
                    hover:bg-success/10 transition-colors group">
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-2 text-success text-sm font-semibold">
                      <Globe className="w-4 h-4" /> Live URL
                    </div>
                    <ChevronRight className="w-4 h-4 text-success opacity-0 group-hover:opacity-100 transition-opacity" />
                  </div>
                  <p className="text-white text-sm font-mono break-all">{deployedUrl}</p>
                </a>
              )}
            </div>

            <div className="bg-[#0D1117] border border-gray-800 rounded-2xl shadow-xl overflow-hidden flex flex-col"
              style={{ minHeight: '480px' }}>
              <div className="flex items-center gap-2 px-5 py-3.5 border-b border-gray-800 bg-[#111827]">
                <div className="flex gap-1.5">
                  <span className="w-3 h-3 rounded-full bg-danger/80" />
                  <span className="w-3 h-3 rounded-full bg-warning/80" />
                  <span className="w-3 h-3 rounded-full bg-success/80" />
                </div>
                <span className="ml-2 text-xs font-mono text-gray-500">build-output.log</span>
                <span className="ml-auto text-xs font-mono text-gray-600">{logs.length} lines</span>
              </div>
              <LogsTerminal logs={logs} />
            </div>
          </div>
        )}

        {/* Deployment History */}
        {deployments.length > 0 && (
          <div className="animate-fade-in-up space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-gray-400 uppercase tracking-widest">
                Deployment History
              </h2>
              <span className="text-xs text-gray-600 font-mono">{deployments.length} total</span>
            </div>
            <div className="space-y-2">
              {deployments.map((d) => (
                <HistoryCard key={d.id} deployment={d} onDelete={handleDelete} onRedeploy={handleRedeploy} />
              ))}
            </div>
          </div>
        )}
      </div>

      <footer className="text-center py-6 text-xs text-gray-600 border-t border-gray-800">
        DeployNow &mdash; Built with React, Node.js, BullMQ &amp; Redis
      </footer>
    </div>
  )
}

// ── Root: Auth gate ───────────────────────────────────────────────────────────
export default function App() {
  const { user, loading } = useAuth()

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <span className="w-8 h-8 border-2 border-blue-600/30 border-t-blue-600 rounded-full animate-spin" />
      </div>
    )
  }

  return user ? <Dashboard /> : <AuthPage />
}
