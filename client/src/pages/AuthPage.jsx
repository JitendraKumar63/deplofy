import { useState } from 'react'
import { Rocket, Mail, Lock, User, Eye, EyeOff, AlertCircle, CheckCircle } from 'lucide-react'
import { useAuth } from '../context/AuthContext'

// ── Input Field ───────────────────────────────────────────────────────────────
function Field({ id, label, type = 'text', value, onChange, placeholder, icon: Icon, rightSlot }) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-xs font-medium text-gray-400 tracking-wide uppercase">
        {label}
      </label>
      <div className="relative">
        {Icon && (
          <Icon className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500 pointer-events-none" />
        )}
        <input
          id={id}
          type={type}
          value={value}
          onChange={onChange}
          placeholder={placeholder}
          autoComplete="off"
          className={`w-full bg-[#0B0F19] border border-gray-700 rounded-xl py-3 text-white text-sm
            placeholder-gray-600 transition-all focus:outline-none focus:ring-2 focus:ring-blue-500/50
            focus:border-blue-500/50
            ${Icon ? 'pl-10' : 'pl-4'}
            ${rightSlot ? 'pr-10' : 'pr-4'}`}
        />
        {rightSlot && (
          <div className="absolute right-3 top-1/2 -translate-y-1/2">{rightSlot}</div>
        )}
      </div>
    </div>
  )
}

// ── Auth Page ─────────────────────────────────────────────────────────────────
export default function AuthPage() {
  const { login } = useAuth()
  const [tab, setTab]       = useState('login')   // 'login' | 'signup'
  const [name, setName]     = useState('')
  const [email, setEmail]   = useState('')
  const [password, setPassword] = useState('')
  const [showPw, setShowPw] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError]   = useState('')
  const [success, setSuccess] = useState('')

  const reset = () => { setError(''); setSuccess('') }

  const switchTab = (t) => { setTab(t); reset(); setName(''); setEmail(''); setPassword('') }

  const handleSubmit = async (e) => {
    e.preventDefault()
    reset()
    setLoading(true)

    const endpoint = tab === 'login' ? '/api/auth/login' : '/api/auth/signup'
    const body = tab === 'login'
      ? { email, password }
      : { name, email, password }

    try {
      const res  = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      const data = await res.json()

      if (!res.ok) {
        setError(data.error || 'Something went wrong')
        return
      }

      if (tab === 'signup') {
        setSuccess('Account created! Signing you in…')
      }
      // Small delay so success message is visible
      setTimeout(() => login(data.token, data.user), tab === 'signup' ? 800 : 0)

    } catch {
      setError('Cannot reach the server. Make sure the backend is running on port 3001.')
    } finally {
      setLoading(false)
    }
  }

  const isLogin  = tab === 'login'
  const btnLabel = loading ? (isLogin ? 'Signing in…' : 'Creating account…') : (isLogin ? 'Sign In' : 'Create Account')

  return (
    <div className="min-h-screen flex flex-col items-center justify-center px-4 relative overflow-hidden">

      {/* Ambient glow */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute top-[-20%] left-1/2 -translate-x-1/2 w-[600px] h-[600px]
          bg-blue-600/10 rounded-full blur-[120px]" />
        <div className="absolute bottom-[-10%] right-[-10%] w-[400px] h-[400px]
          bg-cyan-500/8 rounded-full blur-[100px]" />
      </div>

      {/* Card */}
      <div className="relative w-full max-w-md animate-fade-in-down">

        {/* Logo */}
        <div className="flex flex-col items-center mb-8 gap-3">
          <div className="w-12 h-12 bg-blue-600 rounded-2xl flex items-center justify-center
            shadow-lg shadow-blue-600/30">
            <Rocket className="w-6 h-6 text-white" />
          </div>
          <div className="text-center">
            <h1 className="text-2xl font-black tracking-tight">DeployNow</h1>
            <p className="text-gray-500 text-sm mt-1">
              {isLogin ? 'Welcome back. Sign in to continue.' : 'Create your account to get started.'}
            </p>
          </div>
        </div>

        {/* Glass card */}
        <div className="bg-[#111827]/80 backdrop-blur-xl border border-gray-800 rounded-2xl
          shadow-2xl shadow-black/40 p-8 space-y-6">

          {/* Tab switcher */}
          <div className="flex bg-[#0B0F19] rounded-xl p-1 gap-1">
            {['login', 'signup'].map(t => (
              <button
                key={t}
                onClick={() => switchTab(t)}
                className={`flex-1 py-2 rounded-lg text-sm font-semibold transition-all duration-200
                  ${tab === t
                    ? 'bg-blue-600 text-white shadow-md shadow-blue-600/20'
                    : 'text-gray-500 hover:text-gray-300'}`}
              >
                {t === 'login' ? 'Sign In' : 'Sign Up'}
              </button>
            ))}
          </div>

          {/* Error / Success banners */}
          {error && (
            <div className="flex items-start gap-2.5 px-4 py-3 rounded-xl bg-red-500/10
              border border-red-500/25 text-red-400 text-sm animate-fade-in-down">
              <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
              {error}
            </div>
          )}
          {success && (
            <div className="flex items-center gap-2.5 px-4 py-3 rounded-xl bg-emerald-500/10
              border border-emerald-500/25 text-emerald-400 text-sm animate-fade-in-down">
              <CheckCircle className="w-4 h-4 flex-shrink-0" />
              {success}
            </div>
          )}

          {/* Form */}
          <form onSubmit={handleSubmit} className="space-y-4">

            {!isLogin && (
              <Field
                id="auth-name"
                label="Full Name"
                value={name}
                onChange={e => setName(e.target.value)}
                placeholder="John Doe"
                icon={User}
              />
            )}

            <Field
              id="auth-email"
              label="Email Address"
              type="email"
              value={email}
              onChange={e => setEmail(e.target.value)}
              placeholder="you@example.com"
              icon={Mail}
            />

            <Field
              id="auth-password"
              label="Password"
              type={showPw ? 'text' : 'password'}
              value={password}
              onChange={e => setPassword(e.target.value)}
              placeholder={isLogin ? '••••••••' : 'Min. 8 characters'}
              icon={Lock}
              rightSlot={
                <button
                  type="button"
                  onClick={() => setShowPw(v => !v)}
                  className="text-gray-600 hover:text-gray-400 transition-colors"
                  tabIndex={-1}
                >
                  {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              }
            />

            <button
              id="auth-submit-btn"
              type="submit"
              disabled={loading}
              className="w-full mt-2 bg-blue-600 hover:bg-blue-500 active:scale-[0.98] disabled:opacity-60
                disabled:cursor-not-allowed text-white font-semibold py-3 rounded-xl transition-all
                shadow-lg shadow-blue-600/20 flex items-center justify-center gap-2"
            >
              {loading && (
                <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              )}
              {btnLabel}
            </button>
          </form>

          {/* Footer switch */}
          <p className="text-center text-sm text-gray-500">
            {isLogin ? "Don't have an account?" : 'Already have an account?'}
            {' '}
            <button
              onClick={() => switchTab(isLogin ? 'signup' : 'login')}
              className="text-blue-400 hover:text-blue-300 font-semibold transition-colors"
            >
              {isLogin ? 'Sign up' : 'Sign in'}
            </button>
          </p>
        </div>

        <p className="text-center text-xs text-gray-700 mt-6">
          DeployNow &mdash; Your personal deployment platform
        </p>
      </div>
    </div>
  )
}
