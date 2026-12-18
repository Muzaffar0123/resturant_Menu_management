import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowRight, CloudCog, Eye, EyeOff, LockKeyhole, Mail, ShieldCheck, Monitor, UtensilsCrossed } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { ThemeToggle } from '../context/ThemeContext'
import { Alert, Button, Input } from '../components/ui'

// Render the administrator sign-in experience.
export default function Login() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const { login } = useAuth()
  const navigate = useNavigate()

  // Authenticate and send the administrator to the workspace.
  const handleSubmit = async (event) => {
    event.preventDefault()
    setError('')
    if (!email.trim() || !password) {
      setError('Enter both your email and password.')
      return
    }
    setLoading(true)
    try {
      await login(email.trim(), password)
      navigate('/dashboard')
    } catch (requestError) {
      setError(requestError.response?.data?.error || 'Unable to sign in. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <main className="login-shell">
      <section className="login-aside">
        <div className="login-photo" aria-hidden="true" />
        <div className="relative z-10 login-brand">
          <div className="login-cloud-logo"><CloudCog className="h-7 w-7" /></div>
          <div><p className="brand-name">MZ CloudDine</p><p>Restaurant Operations</p></div>
        </div>

        <div className="relative z-10 login-copy">
          <h1>One place for<br />every menu.</h1>
          <p>Manage restaurant access and<br />keep every public display current.</p>
        </div>

        <div className="relative z-10 login-feature-list">
          <span><span className="login-feature-icon"><UtensilsCrossed /></span>Restaurants</span>
          <span><span className="login-feature-icon"><Monitor /></span>Live displays</span>
          <span><span className="login-feature-icon"><ShieldCheck /></span>Secure access</span>
        </div>
      </section>

      <section className="login-form-wrap">
        <div className="login-panel">
          <div className="mb-12 flex items-center justify-between">
            <div className="flex items-center gap-3 md:hidden">
              <img src="/logo.png" alt="MZ CloudDine" className="h-10 w-10 object-contain" />
              <div><p className="brand-name font-extrabold">MZ CloudDine</p><p className="text-xs text-slate-500">Restaurant operations</p></div>
            </div>
            <div className="hidden md:block" />
            <ThemeToggle />
          </div>
          <p className="text-xs font-bold uppercase tracking-[.14em] text-violet-500">Administrator sign in</p>
          <h2 className="mt-3 text-4xl font-extrabold leading-tight text-slate-900">Welcome back.</h2>
          <form onSubmit={handleSubmit} className="login-form" noValidate>
            {error && <Alert>{error}</Alert>}
            <label className="login-field">
              <Mail className="login-field-icon" />
              <span><strong>Email address</strong><input id="email" name="email" type="email" autoComplete="username" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="admin@example.com" required /></span>
            </label>
            <label className="login-field">
              <LockKeyhole className="login-field-icon" />
              <span><strong>Password</strong><input id="password" name="password" type={showPassword ? 'text' : 'password'} autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Enter your password" required /></span>
              <button type="button" onClick={() => setShowPassword((visible) => !visible)} className="login-password-toggle" aria-label={showPassword ? 'Hide password' : 'Show password'}>{showPassword ? <EyeOff /> : <Eye />}</button>
            </label>
            <Button type="submit" loading={loading} glow={false} className="login-submit">
              <span>Sign in</span><ArrowRight />
            </Button>
          </form>
          <p className="login-secure">
            <ShieldCheck className="h-4 w-4 text-violet-500" /> Protected administrator session
          </p>
        </div>
      </section>
    </main>
  )
}
