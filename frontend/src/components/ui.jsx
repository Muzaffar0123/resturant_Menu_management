import { AlertCircle, CheckCircle2, LoaderCircle, X } from 'lucide-react'
import { useEffect, useId } from 'react'
import { createPortal } from 'react-dom'

// Render a consistently styled application action.
export function Button({
  as: Component = 'button',
  children,
  variant = 'primary',
  className = '',
  loading = false,
  disabled = false,
  glow = true,
  ...props
}) {
  const variants = {
    primary: 'ui-button-primary',
    secondary: 'ui-button-secondary',
    danger: 'ui-button-danger',
    ghost: 'ui-button-ghost',
  }

  return (
    <Component
      className={`ui-button inline-flex items-center justify-center gap-2 shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-60 ${glow ? 'glow-btn' : ''} ${variants[variant]} ${className}`}
      disabled={Component === 'button' ? loading || disabled : undefined}
      aria-disabled={Component !== 'button' && (loading || disabled) ? true : undefined}
      {...props}
    >
      {loading && <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />}
      {children}
    </Component>
  )
}

// Frame reusable page content with the shared surface treatment.
export function Card({ children, className = '' }) {
  return <section className={`ui-card glow-card ${className}`}>{children}</section>
}

// Render an existing card with an animated accent border beam.
export function GlowCard({ accent = '#a78bfa', delay = '-1.2s', index = 0, className = '', children }) {
  const handleMouseMove = (event) => {
    const rect = event.currentTarget.getBoundingClientRect()
    event.currentTarget.style.setProperty('--mx', `${event.clientX - rect.left}px`)
    event.currentTarget.style.setProperty('--my', `${event.clientY - rect.top}px`)
  }

  return (
    <section
      className={`glow-card ui-card ${className}`}
      style={{ '--accent': accent, '--delay': delay, '--i': index }}
      onMouseMove={handleMouseMove}
    >
      {children}
      <span className="glow-spot" aria-hidden="true" />
    </section>
  )
}

// Show a compact status label using the active theme palette.
export function Badge({ tone = 'gray', children, className = '' }) {
  const tones = {
    gray: 'ui-badge-gray',
    green: 'ui-badge-green',
    red: 'ui-badge-red',
    blue: 'ui-badge-blue',
  }
  return <span className={`ui-badge inline-flex items-center ${tones[tone]} ${className}`}>{children}</span>
}

// Render a labeled input that follows the application theme.
export function Input({ label, error, className = '', ...props }) {
  const errorId = useId()
  return (
    <label className="block">
      {label && <span className="ui-label mb-1.5 block text-sm font-medium">{label}</span>}
      <input
        className={`ui-input w-full text-sm shadow-sm ${error ? 'border-red-400' : ''} ${className}`}
        aria-invalid={error ? 'true' : undefined}
        aria-describedby={error ? errorId : undefined}
        {...props}
      />
      {error && <span id={errorId} className="mt-1.5 block text-xs font-medium text-red-600">{error}</span>}
    </label>
  )
}

// Display an accessible modal dialog when open.
export function Modal({ open, title, description, onClose, children, footer }) {
  if (!open) return null
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-labelledby="modal-title">
      <button className="absolute inset-0 bg-slate-950/50 backdrop-blur-sm" onClick={onClose} aria-label="Close dialog" />
      <div className="ui-modal glow-card relative max-h-[calc(100dvh-2rem)] w-full max-w-md overflow-y-auto">
        <div className="flex items-start justify-between border-b border-slate-200 px-5 py-4">
          <div>
            <h2 id="modal-title" className="text-lg font-semibold text-slate-900">{title}</h2>
            {description && <p className="mt-1 text-sm text-slate-500">{description}</p>}
          </div>
          <button onClick={onClose} className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500" aria-label="Close">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="px-5 py-5">{children}</div>
        {footer && <div className="flex justify-end gap-3 border-t border-slate-200 px-5 py-4">{footer}</div>}
      </div>
    </div>,
    document.body,
  )
}

// Present a themed error or success message.
export function Alert({ tone = 'error', title, children }) {
  const isError = tone === 'error'
  const Icon = isError ? AlertCircle : CheckCircle2
  return (
    <div className={`ui-alert flex gap-3 text-sm ${isError ? 'ui-alert-error' : 'ui-alert-success'}`} role={isError ? 'alert' : 'status'}>
      <Icon className="mt-0.5 h-4 w-4 shrink-0" />
      <div>{title && <p className="font-semibold">{title}</p>}<div className="mt-0.5">{children}</div></div>
    </div>
  )
}

// Render a neutral loading placeholder.
export function Skeleton({ className = '' }) {
  return <div className={`animate-pulse rounded-md bg-slate-200 ${className}`} />
}

// Show a transient success notification and dismiss it automatically.
export function Toast({ message, onDismiss }) {
  useEffect(() => {
    if (!message) return undefined
    const timeout = window.setTimeout(() => onDismiss(''), 3200)
    return () => window.clearTimeout(timeout)
  }, [message, onDismiss])

  if (!message) return null
  return (
    <div className="fixed right-4 top-4 z-[70] flex max-w-[min(24rem,calc(100vw-2rem))] items-center gap-3 rounded-md border border-emerald-200 bg-white px-4 py-3 text-sm text-slate-800 shadow-lg" role="status" aria-live="polite">
      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
      <span className="flex-1">{message}</span>
      <button type="button" className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700" onClick={() => onDismiss('')} aria-label="Dismiss notification">
        <X className="h-4 w-4" />
      </button>
    </div>
  )
}
