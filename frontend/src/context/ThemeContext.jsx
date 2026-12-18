import { useContext, useEffect, useState } from 'react'
import { Moon, Sparkles, Sun } from 'lucide-react'
import { ThemeContext } from './themeState'

// Persist the selected theme and expose it to the application.
export function ThemeProvider({ children }) {
  const [glow, setGlow] = useState(() => {
    try {
      return localStorage.getItem('glow') === 'true'
    } catch {
      return false
    }
  })

  const [theme, setTheme] = useState(() => {
    try {
      return localStorage.getItem('clouddine-theme') === 'dark' ? 'dark' : 'light'
    } catch {
      return 'light'
    }
  })

  useEffect(() => {
    if (window.location.pathname === '/login') {
      document.documentElement.dataset.theme = 'light'
      document.documentElement.classList.remove('dark')
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', '#F3F1FF')
      return
    }
    document.documentElement.dataset.theme = theme
    document.documentElement.classList.toggle('dark', theme === 'dark')
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#080b17' : '#F3F1FF')
    try {
      localStorage.setItem('clouddine-theme', theme)
    } catch {
      // The current selection still applies when storage is unavailable.
    }
  }, [theme])

  useEffect(() => {
    if (window.location.pathname === '/login') {
      document.documentElement.classList.remove('glow-on')
      return
    }
    document.documentElement.classList.toggle('glow-on', glow)
    try {
      localStorage.setItem('glow', String(glow))
    } catch {
      // Glow remains active for the current session.
    }
  }, [glow])

  // Switch between the two supported application themes.
  const toggleTheme = () => {
    const nextTheme = theme === 'dark' ? 'light' : 'dark'
    setTheme(nextTheme)
    document.documentElement.dataset.theme = nextTheme
    document.documentElement.classList.toggle('dark', nextTheme === 'dark')
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', nextTheme === 'dark' ? '#080b17' : '#F3F1FF')
    try {
      localStorage.setItem('clouddine-theme', nextTheme)
    } catch {
      // The selected theme remains active for the current page.
    }
  }

  const toggleGlow = () => setGlow((value) => !value)

  return <ThemeContext.Provider value={{ theme, toggleTheme, glow, toggleGlow }}>{children}</ThemeContext.Provider>
}

// Render the shared application theme control.
export function GlowToggle({ className = '' }) {
  const { glow, toggleGlow } = useContext(ThemeContext)

  return (
    <button
      type="button"
      className={`shell-icon-button ${glow ? 'is-glow-on' : ''} ${className}`}
      onClick={toggleGlow}
      aria-label="Toggle glow effect"
      aria-pressed={glow}
      title="Toggle glow effect"
    >
      <Sparkles className="h-4 w-4" />
    </button>
  )
}

export function ThemeToggle({ className = '' }) {
  const { theme, toggleTheme } = useContext(ThemeContext)
  const Icon = theme === 'dark' ? Sun : Moon

  return (
    <button
      type="button"
      className={`shell-icon-button ${className}`}
      onClick={toggleTheme}
      aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
      title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
    >
      <Icon className="h-4 w-4" />
    </button>
  )
}