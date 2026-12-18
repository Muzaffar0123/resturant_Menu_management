import { useEffect, useRef, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import {
  Building2,
  CircleHelp,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  LayoutDashboard,
  LogOut,
  Menu as MenuIcon,
  Monitor,
  Search,
  UserRound,
  X,
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { GlowToggle, ThemeToggle } from '../context/ThemeContext'
import { Alert } from './ui'

// Render the authenticated workspace navigation and route content.
export default function Layout() {
  const [open, setOpen] = useState(false)
  const [collapsed, setCollapsed] = useState(false)
  const [profileOpen, setProfileOpen] = useState(false)
  const [search, setSearch] = useState('')
  const [logoutError, setLogoutError] = useState('')
  const { admin, logout } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const searchRef = useRef(null)

  // Focus route search with the displayed Ctrl/Command+K shortcut.
  useEffect(() => {
    const focusSearch = (event) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        searchRef.current?.focus()
      }
    }
    window.addEventListener('keydown', focusSearch)
    return () => window.removeEventListener('keydown', focusSearch)
  }, [])

  // End the current authenticated session and return to sign in.
  const handleLogout = async () => {
    setLogoutError('')
    try {
      await logout()
      navigate('/login')
    } catch (error) {
      setLogoutError(error.response?.data?.error || 'Unable to end your session. Please try again.')
    }
  }

  const navItems = [
    { to: '/dashboard', label: 'Overview', icon: LayoutDashboard },
    { to: '/restaurants', label: 'Restaurants', icon: Building2 },
    { to: '/menu-management', label: 'Menu Management', icon: Monitor },
    { to: '/about', label: 'About', icon: CircleHelp },
  ]
  const searchResults = navItems.filter((item) => item.label.toLowerCase().includes(search.trim().toLowerCase()))
  const initials = (admin?.displayName || admin?.email || 'A')
    .split(/[\s@._-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join('')

  return (
    <div className={`shell-layout ${collapsed ? 'is-collapsed' : ''}`}>
      {open && <button className="fixed inset-0 z-40 bg-slate-950/55 backdrop-blur-[1px] md:hidden" onClick={() => setOpen(false)} aria-label="Close navigation" />}
      <aside className={`shell-sidebar ${open ? 'is-open' : ''}`}>
        <div className="flex h-[118px] shrink-0 items-center justify-center border-b border-white/10 px-4">
          <div className={`flex min-w-0 flex-col items-center justify-center text-center ${collapsed ? 'py-2' : ''}`}>
            <img src="/logo.png" alt="MZ CloudDine" className={`${collapsed ? 'h-16 w-16' : 'h-20 w-20'} shrink-0 object-contain drop-shadow-[0_10px_22px_rgba(167,139,250,.34)]`} />
            {!collapsed && <div className="mt-[-2px] min-w-0"><p className="brand-name truncate text-[15px] font-extrabold tracking-wide">MZ CloudDine</p><p className="mt-0.5 truncate text-[10px] font-semibold uppercase tracking-[.12em] text-slate-400">Admin portal</p></div>}
          </div>
          <button className="shell-icon-button h-8 w-8 border-white/10 bg-white/5 text-slate-300 md:hidden" onClick={() => setOpen(false)} aria-label="Close menu"><X className="h-4 w-4" /></button>
        </div>
        <div className="px-3 pt-6">
          <nav className="space-y-1.5" aria-label="Main navigation">
            {navItems.map(({ to, label, icon: Icon }) => (
              <NavLink key={to} to={to} onClick={() => setOpen(false)} title={collapsed ? label : undefined} className={({ isActive }) => `shell-nav-link ${isActive ? 'active glow-nav-active' : ''} ${collapsed ? 'justify-center px-0' : ''}`}>
                <Icon className="h-[17px] w-[17px] shrink-0" />{!collapsed && <span className="shell-label">{label}</span>}
              </NavLink>
            ))}
          </nav>
        </div>
        <div className="mt-auto p-3">
          {logoutError && <div className="mb-2"><Alert>{logoutError}</Alert></div>}
          <div className={`flex items-center gap-2 rounded-lg border border-white/10 bg-white/[.04] p-2 ${collapsed ? 'justify-center' : ''}`}>
            <div className="shell-avatar h-8 w-8">{initials}</div>
            {!collapsed && <div className="min-w-0"><p className="truncate text-xs font-semibold text-slate-100">{admin?.displayName || 'Administrator'}</p><p className="truncate text-[10px] text-slate-400">{admin?.email}</p></div>}
          </div>
          <button onClick={() => setCollapsed((value) => !value)} className="mt-3 hidden w-full items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-slate-400 transition hover:bg-white/5 hover:text-white md:flex" aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}>
            {collapsed ? <ChevronRight className="h-4 w-4" /> : <><ChevronLeft className="h-4 w-4" />Collapse navigation</>}
          </button>
        </div>
      </aside>

      <div className="relative z-10 min-w-0">
        <header className="shell-topbar">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <button className="shell-icon-button shrink-0 md:hidden" onClick={() => setOpen(true)} aria-label="Open navigation"><MenuIcon className="h-4 w-4" /></button>
            <div className="relative min-w-0 flex-1">
              <label className="shell-search" aria-label="Search workspace pages">
                <Search className="h-4 w-4 shrink-0" />
                <input ref={searchRef} value={search} onChange={(event) => setSearch(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter' && searchResults[0]) { navigate(searchResults[0].to); setSearch('') } }} placeholder="Search workspace" />
                <kbd className="shell-search-shortcut">Ctrl K</kbd>
              </label>
              {search.trim() && <div className="shell-search-results">{searchResults.length ? searchResults.map(({ to, label, icon: Icon }) => <button key={to} className="shell-search-result" onClick={() => { navigate(to); setSearch('') }}><Icon className="h-4 w-4" /><span className="text-sm">{label}</span></button>) : <p className="px-3 py-2 text-xs text-[var(--text-muted)]">No matching pages</p>}</div>}
            </div>
          </div>
          <div className="flex items-center gap-2.5">
            <ThemeToggle />
            <GlowToggle />
            <div className="relative">
              <button className="flex items-center gap-2 rounded-full p-1 transition hover:bg-[var(--surface-raised)]" onClick={() => setProfileOpen((value) => !value)} aria-expanded={profileOpen} aria-label="Open profile menu">
                <span className="shell-avatar">{initials}</span><ChevronDown className="hidden h-3.5 w-3.5 text-[var(--text-muted)] sm:block" />
              </button>
              {profileOpen && <div className="shell-profile-menu absolute right-0 top-[calc(100%+10px)] z-50 w-56 p-2">
                <div className="border-b border-[var(--line)] px-3 py-2"><p className="truncate text-sm font-semibold text-[var(--text-primary)]">{admin?.displayName || 'Administrator'}</p><p className="truncate text-xs text-[var(--text-muted)]">{admin?.email}</p></div>
                <button className="shell-search-result mt-1" onClick={() => { navigate('/profile'); setProfileOpen(false) }}><UserRound className="h-4 w-4" /><span className="text-sm">Profile settings</span></button>
                <button className="shell-search-result text-rose-400" onClick={handleLogout}><LogOut className="h-4 w-4" /><span className="text-sm">Sign out</span></button>
              </div>}
            </div>
          </div>
        </header>
        <main className="shell-main"><div key={location.pathname} className="page-enter"><Outlet /></div></main>
      </div>
    </div>
  )
}
