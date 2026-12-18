import { FormEvent, useEffect, useState } from 'react'
import { ArrowRight, Eye, EyeOff, LockKeyhole, Mail, Monitor, ShieldCheck, Store, Loader2 } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'

function CloudChefLogo({ size = 48 }: { size?: number }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 72 72" fill="none">
      <defs>
        <linearGradient id="cloudChefGradient" x1="12" y1="8" x2="60" y2="64" gradientUnits="userSpaceOnUse">
          <stop stopColor="#6D4AFF" />
          <stop offset="1" stopColor="#8B5CF6" />
        </linearGradient>
      </defs>
      <path d="M23 51H18C10.8 51 5 45.2 5 38s5.8-13 13-13c1.7-8.1 8.9-14 17.4-14 9.8 0 17.7 7.7 18.2 17.4C61 29.2 67 35.4 67 43c0 7.7-6.3 14-14 14H47" stroke="url(#cloudChefGradient)" strokeWidth="5" strokeLinecap="round" />
      <path d="M28 24c-5.6 0-10-4-10-9 0-4.7 3.7-8.5 8.4-8.5 1.7 0 3.3.5 4.6 1.4C32.8 5.2 35.9 3 39.5 3 44.5 3 48.7 7 49 11.9c4.1.4 7.3 3.8 7.3 8.1 0 4.5-3.7 8.1-8.3 8.1H28v-4Z" fill="url(#cloudChefGradient)" />
      <rect x="23" y="30" width="26" height="24" rx="5" fill="white" fillOpacity=".96" stroke="#6D4AFF" strokeWidth="2" />
      <circle cx="31.5" cy="41" r="2.5" fill="#6D4AFF" />
      <circle cx="40.5" cy="41" r="2.5" fill="#6D4AFF" />
      <path d="M31 48h10" stroke="#6D4AFF" strokeWidth="2" strokeLinecap="round" />
    </svg>
  )
}

export default function LoginPage() {
  const [email, setEmail] = useState('muzaffar@gmail.com')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [emailError, setEmailError] = useState('')
  const [passwordError, setPasswordError] = useState('')
  const [formError, setFormError] = useState('')
  const { login } = useAuth()
  const navigate = useNavigate()

  useEffect(() => {
    document.documentElement.dataset.theme = 'light'
    document.documentElement.classList.remove('dark')
    document.documentElement.classList.remove('glow-on')
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', '#F3F1FF')
    return () => {
      const savedTheme = localStorage.getItem('clouddine-theme') === 'dark' ? 'dark' : 'light'
      document.documentElement.dataset.theme = savedTheme
      document.documentElement.classList.toggle('dark', savedTheme === 'dark')
      document.documentElement.classList.toggle('glow-on', localStorage.getItem('glow') === 'true')
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', savedTheme === 'dark' ? '#080b17' : '#F3F1FF')
    }
  }, [])

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setEmailError('')
    setPasswordError('')
    setFormError('')

    const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
    if (!emailValid) setEmailError('Enter a valid email address.')
    if (!password) setPasswordError('Password is required.')
    else if (password.length < 6) setPasswordError('Password must be at least 6 characters.')
    if (!emailValid || !password || password.length < 6) return

    setLoading(true)
    try {
      // TODO: Replace this existing auth adapter call with the real API integration if needed.
      await login(email.trim(), password)
      navigate('/dashboard')
    } catch (error: any) {
      setFormError(error?.response?.data?.error || 'Unable to sign in. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  const featureRows = [
    { label: 'Restaurants', Icon: Store },
    { label: 'Live displays', Icon: Monitor },
    { label: 'Secure access', Icon: ShieldCheck },
  ]

  return (
    <main className="login-reference-shell">
      <section className="login-reference-frame" aria-label="MZ CloudDine administrator login">
        <aside className="login-reference-left" aria-label="MZ CloudDine restaurant operations">
          <img className="login-reference-bg" src="/restaurant-bg.png" alt="" aria-hidden="true" onError={(event) => { event.currentTarget.style.display = 'none' }} />
          <div className="login-reference-left-overlay" aria-hidden="true" />
          <div className="login-reference-brand">
            <img src="/logo.png" alt="MZ CloudDine" className="h-[76px] w-[76px] object-contain drop-shadow-[0_10px_22px_rgba(167,139,250,.34)]" />
            <p>MZ CloudDine</p>
            <span>Restaurant Operations</span>
          </div>

          <div className="login-reference-headline">
            <h1><span>One place for</span><br /><strong>every menu.</strong></h1>
            <p className="login-reference-message">Manage restaurants, publish beautiful menus, and keep every digital display up to date.</p>
          </div>

          <div className="login-reference-features" aria-label="Product features">
            {featureRows.map(({ label, Icon }) => (
              <div className="login-reference-feature" key={label}>
                <span><Icon size={15} strokeWidth={2} aria-hidden="true" /></span>
                <p>{label}</p>
              </div>
            ))}
          </div>

        </aside>

        <section className="login-reference-right">
          <div className="login-wave login-wave-one" aria-hidden="true" />
          <div className="login-wave login-wave-two" aria-hidden="true" />

          <div className="login-reference-card">
            <div className="login-reference-card-logo"><img src="/logo.png" alt="MZ CloudDine" className="h-16 w-16 object-contain drop-shadow-[0_8px_18px_rgba(139,92,246,.24)]" /></div>
            <h2>Welcome back,</h2>
            <p className="login-reference-subtext">Sign in to manage your restaurants and menus.</p>

            <form className="login-reference-form" onSubmit={handleSubmit} noValidate>
              {formError && <p className="login-reference-form-error" role="alert" aria-live="polite">{formError}</p>}

              <div className={`login-reference-field ${emailError ? 'has-error' : ''}`}>
                <div className="login-reference-field-icon"><Mail size={15} aria-hidden="true" /></div>
                <div className="login-reference-field-content">
                  <label htmlFor="login-email">Email address</label>
                  <input
                    id="login-email"
                    name="email"
                    type="email"
                    autoComplete="username"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    aria-describedby={emailError ? 'login-email-error' : undefined}
                  />
                </div>
              </div>
              {emailError && <p id="login-email-error" className="login-reference-field-error" aria-live="polite">{emailError}</p>}

              <div className={`login-reference-field ${passwordError ? 'has-error' : ''}`}>
                <div className="login-reference-field-icon"><LockKeyhole size={15} aria-hidden="true" /></div>
                <div className="login-reference-field-content">
                  <label htmlFor="login-password">Password</label>
                  <input
                    id="login-password"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    placeholder="Enter your password"
                    aria-describedby={passwordError ? 'login-password-error' : undefined}
                  />
                </div>
                <button
                  type="button"
                  className="login-reference-eye"
                  onClick={() => setShowPassword((visible) => !visible)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  aria-pressed={showPassword}
                >
                  {showPassword ? <EyeOff size={15} aria-hidden="true" /> : <Eye size={15} aria-hidden="true" />}
                </button>
              </div>
              {passwordError && <p id="login-password-error" className="login-reference-field-error" aria-live="polite">{passwordError}</p>}

              <button className="login-reference-submit" type="submit" disabled={loading}>
                <span>{loading ? 'Signing in...' : 'Sign in'}</span>
                {loading ? <Loader2 className="animate-spin" size={17} aria-hidden="true" /> : <ArrowRight size={17} aria-hidden="true" />}
              </button>
            </form>

            <div className="login-reference-divider" />
            <div className="login-reference-footer">
              <ShieldCheck size={13} aria-hidden="true" />
              <span>Protected administrator session</span>
            </div>
          </div>
        </section>
      </section>
    </main>
  )
}
