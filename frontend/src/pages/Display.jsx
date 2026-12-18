import { useCallback, useEffect, useRef, useState } from 'react'
import { useParams } from 'react-router-dom'
import { Clock3, Download } from 'lucide-react'
import { api } from '../api/client'

function formatUpdatedAt(value) {
  if (!value) return ''
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleString()
}

function formatTimeRemaining(milliseconds) {
  const totalSeconds = Math.max(0, Math.ceil(milliseconds / 1000))
  const days = Math.floor(totalSeconds / 86_400)
  const hours = Math.floor((totalSeconds % 86_400) / 3_600)
  const minutes = Math.floor((totalSeconds % 3_600) / 60)
  const seconds = totalSeconds % 60
  const clock = [hours, minutes, seconds].map((value) => String(value).padStart(2, '0')).join(':')
  return days ? `${days}d ${clock}` : clock
}

function versionedImageUrl(imageUrl, version) {
  const image = new URL(imageUrl, window.location.href)
  const isSigned = [...image.searchParams.keys()].some((key) =>
    /signature|credential|token|^sig$|^se$/i.test(key),
  )
  if (!isSigned && version !== undefined && version !== null) {
    image.searchParams.set('v', String(version))
  }
  return image.href
}

export default function Display() {
  const { code } = useParams()
  const [state, setState] = useState({ status: 'loading', imageUrl: '', downloadUrl: '', downloadFileName: '', version: null, name: '', updatedAt: null, scheduledEndAt: null, connectionError: false })
  const [countdownNow, setCountdownNow] = useState(() => Date.now())
  const pollingRef = useRef(null)
  const cursorTimerRef = useRef(null)
  const lastVersionRef = useRef(null)
  const requestIdRef = useRef(0)
  const scheduledEndTime = state.scheduledEndAt ? new Date(state.scheduledEndAt).getTime() : null

  useEffect(() => {
    if (state.status !== 'ready' || !scheduledEndTime || !Number.isFinite(scheduledEndTime)) return undefined
    const intervalId = window.setInterval(() => setCountdownNow(Date.now()), 1000)
    return () => window.clearInterval(intervalId)
  }, [state.status, scheduledEndTime])

  const timeRemaining = scheduledEndTime ? scheduledEndTime - countdownNow : null

  const pollVersion = useCallback(async (forceDisplayRefresh = false) => {
    const requestId = ++requestIdRef.current
    let version = lastVersionRef.current || 0
    try {
      if (!forceDisplayRefresh) {
        const { data: marker } = await api.get(`/display/${encodeURIComponent(code)}/version`, {
          headers: { 'Cache-Control': 'no-cache' },
        })
        if (requestId !== requestIdRef.current) return
        if (marker.subscriptionStatus?.toLowerCase() === 'inactive') {
          setState((current) => ({ ...current, status: 'inactive', imageUrl: '', connectionError: false }))
          lastVersionRef.current = null
          return
        }

        version = Number(marker.version || 0)
        if (lastVersionRef.current === version) {
          setState((current) => ({ ...current, connectionError: false }))
          return
        }
      }

      const { data } = await api.get(`/display/${encodeURIComponent(code)}`, {
        headers: { 'Cache-Control': 'no-cache' },
      })
      if (requestId !== requestIdRef.current) return
      version = Number(data.version ?? version)
      if (data.subscriptionStatus?.toLowerCase() === 'inactive') {
        setState((current) => ({ ...current, status: 'inactive', imageUrl: '', connectionError: false }))
        return
      }
      if (!data.currentImageUrl) {
        setState({ status: 'no-menu', imageUrl: '', downloadUrl: '', downloadFileName: '', version: 0, name: data.name || '', updatedAt: data.updatedAt || null, scheduledEndAt: null, connectionError: false })
        lastVersionRef.current = version
        return
      }

      const nextImageUrl = versionedImageUrl(data.currentImageUrl, version)
      const image = new Image()
      image.onload = () => {
        if (requestId !== requestIdRef.current) return
        lastVersionRef.current = version
        setState({ status: 'ready', imageUrl: nextImageUrl, downloadUrl: data.downloadUrl || data.currentImageUrl, downloadFileName: data.downloadFileName || `${code}-menu`, version, name: data.name || '', updatedAt: data.updatedAt || null, scheduledEndAt: data.scheduledEndAt || null, connectionError: false })
      }
      image.onerror = () => {
        if (requestId !== requestIdRef.current) return
        setState((current) => current.status === 'ready'
          ? { ...current, connectionError: true }
          : { status: 'error', imageUrl: '', downloadUrl: '', downloadFileName: '', version, name: data.name || '', updatedAt: data.updatedAt || null, scheduledEndAt: data.scheduledEndAt || null, connectionError: true })
      }
      image.src = nextImageUrl
    } catch (error) {
      if (requestId !== requestIdRef.current) return
      if (error.response?.status === 404) {
        setState({ status: 'not-found', imageUrl: '', version: null, name: '', updatedAt: null, connectionError: false })
        lastVersionRef.current = null
      } else if (error.response?.status === 403) {
        setState((current) => ({ ...current, status: 'inactive', imageUrl: '', connectionError: false }))
        lastVersionRef.current = null
      } else {
        setState((current) => current.status === 'ready'
          ? { ...current, connectionError: true }
          : { status: 'error', imageUrl: '', version: null, name: '', updatedAt: null, connectionError: true })
      }
    }
  }, [code])

  useEffect(() => {
    const intervalSeconds = Number.parseInt(import.meta.env.VITE_POLL_INTERVAL || '7', 10)
    const intervalMs = (Number.isFinite(intervalSeconds) && intervalSeconds > 0
      ? intervalSeconds
      : 7) * 1000

    pollVersion()
    pollingRef.current = window.setInterval(pollVersion, intervalMs)

    const apiBase = new URL(api.defaults.baseURL, window.location.href)
    const streamPath = `${apiBase.pathname.replace(/\/$/, '')}/display/${encodeURIComponent(code)}/stream`
    const eventSource = new EventSource(new URL(streamPath, apiBase.origin))
    const markConnected = () => {
      setState((current) => ({ ...current, connectionError: false }))
    }
    const refreshDisplay = () => {
      markConnected()
      pollVersion(true)
    }
    eventSource.onopen = markConnected
    eventSource.onerror = () => {
      setState((current) => ({ ...current, connectionError: true }))
    }
    eventSource.addEventListener('connected', markConnected)
    eventSource.addEventListener('menu_updated', refreshDisplay)
    eventSource.addEventListener('subscription_changed', refreshDisplay)

    const resetCursor = () => {
      document.body.classList.remove('cursor-none')
      window.clearTimeout(cursorTimerRef.current)
      cursorTimerRef.current = window.setTimeout(() => {
        document.body.classList.add('cursor-none')
      }, 3000)
    }
    resetCursor()
    window.addEventListener('mousemove', resetCursor)
    window.addEventListener('keydown', resetCursor)

    return () => {
      if (pollingRef.current) window.clearInterval(pollingRef.current)
      eventSource.close()
      window.clearTimeout(cursorTimerRef.current)
      document.body.classList.remove('cursor-none')
      window.removeEventListener('mousemove', resetCursor)
      window.removeEventListener('keydown', resetCursor)
    }
  }, [code, pollVersion])

  const statusContent = {
    loading: ['Loading menu', 'Preparing the display'],
    'not-found': ['Restaurant not found', 'Check the public display address'],
    'no-menu': ['Menu coming soon', 'This restaurant is preparing its digital menu. Please check back soon.'],
    inactive: ['Subscription inactive', 'Contact the administrator to restore access'],
    error: ['Unable to load menu', 'The display will retry automatically'],
  }

  return (
    <main className="display-screen relative flex h-dvh w-screen flex-col overflow-hidden text-white">
      <header className="relative z-10 flex shrink-0 items-center justify-between gap-2 border-b border-white/10 bg-[#10231f]/90 px-2.5 py-2.5 sm:gap-4 sm:px-8 sm:py-3.5">
        <div className="flex min-w-0 items-center gap-2 sm:gap-3">
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-sm border border-[#efc47b]/40 bg-[#efc47b]/10 sm:h-10 sm:w-10">
            <span className="h-2.5 w-2.5 rounded-full bg-[#efc47b] shadow-[0_0_14px_rgba(239,196,123,0.55)] sm:h-3 sm:w-3" />
          </span>
          <div className="min-w-0">
            <p className="text-[9px] font-semibold uppercase text-[#efc47b] sm:text-[10px]">Digital menu</p>
            <h1 className="truncate font-display text-sm font-bold text-white sm:text-xl">{state.name || `Restaurant ${code}`}</h1>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-3">
          {state.status === 'ready' && state.scheduledEndAt && Number.isFinite(timeRemaining) && (
            <div className="text-right leading-tight">
              <p className="text-[8px] font-semibold uppercase text-[#b8d5c7] sm:text-[9px]">Closes in</p>
              <p className="font-mono text-[10px] font-bold tabular-nums text-[#efc47b] sm:text-xs">{formatTimeRemaining(timeRemaining)}</p>
            </div>
          )}
          {state.status === 'ready' && (
            <span className={`inline-flex items-center gap-1 rounded-sm border px-1.5 py-1 text-[8px] font-bold uppercase sm:gap-1.5 sm:px-2 sm:text-[9px] ${state.connectionError ? 'border-[#efc47b]/40 bg-[#efc47b]/10 text-[#efc47b]' : 'border-emerald-300/25 bg-emerald-400/10 text-emerald-100'}`}>
              <span className={`h-1.5 w-1.5 rounded-full ${state.connectionError ? 'bg-[#efc47b]' : 'bg-emerald-300'}`} />
              {state.connectionError ? 'Reconnecting' : 'Online'}
            </span>
          )}
          <span className="rounded-sm border border-white/20 px-1.5 py-1 text-[9px] font-semibold text-[#d3e2d9] sm:px-2.5 sm:text-[10px]">{code}</span>
        </div>
      </header>

      <section className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden p-0">
        {state.status === 'ready' ? (
          <img
            key={state.version}
            src={state.imageUrl}
            alt={`Digital menu for restaurant ${code}`}
            className="display-menu-image relative z-0 block h-auto w-auto max-h-full max-w-full rounded-[4px] border-2 border-[#e8ddc4] object-contain shadow-[0_24px_70px_rgba(0,0,0,0.42)] transition-transform duration-300 ease-out hover:scale-[1.03]"
          />
        ) : (
          <div className="text-center">
            {state.status === 'loading' && (
              <div className="mx-auto h-10 w-10 animate-spin rounded-full border-2 border-white/20 border-t-[#efb65f]" />
            )}
            <h2 className="mt-5 text-xl font-semibold text-white">{statusContent[state.status]?.[0]}</h2>
            <p className="mt-2 text-sm text-white/60">{statusContent[state.status]?.[1]}</p>
          </div>
        )}
      </section>

      {state.status === 'ready' && (
        <footer className="relative z-10 grid shrink-0 grid-cols-2 items-center gap-x-2 gap-y-2 border-t border-white/10 bg-[#10231f]/95 px-3 py-2 sm:grid-cols-[1fr_auto_1fr] sm:gap-3 sm:px-8 sm:py-3.5">
          <div className="col-start-1 row-start-1 text-left sm:col-auto sm:row-auto sm:justify-self-start">
            <p className="text-[10px] font-semibold uppercase text-[#b8d5c7]">Menu updated</p>
            <p className="mt-0.5 text-xs text-white/65">{state.updatedAt ? formatUpdatedAt(state.updatedAt) : 'Current menu'}</p>
          </div>
          {state.downloadUrl && (
            <a
              href={state.downloadUrl}
              download={state.downloadFileName || `${code}-menu`}
              className="col-span-2 row-start-2 inline-flex min-h-9 min-w-[9rem] items-center justify-center gap-2 justify-self-center rounded-sm border border-[#efc47b]/70 bg-[#efc47b] px-3 text-xs font-bold text-[#173029] shadow-[0_0_18px_rgba(239,196,123,0.18)] transition-colors hover:bg-[#f4d28f] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white sm:col-span-1 sm:row-auto sm:min-h-10 sm:px-4"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              Download menu
            </a>
          )}
          {state.scheduledEndAt ? (
            <div className="col-start-2 row-start-1 flex items-center justify-center gap-1.5 justify-self-end rounded-sm bg-[#efc47b] px-2 py-1.5 text-[#173029] sm:col-auto sm:row-auto sm:gap-2.5 sm:px-3 sm:py-2 sm:justify-self-end">
              <Clock3 className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" aria-hidden="true" />
              <div>
                <p className="text-[8px] font-bold uppercase sm:text-[9px]">Menu closes</p>
                <p className="whitespace-nowrap text-[10px] font-bold sm:text-xs">{formatUpdatedAt(state.scheduledEndAt)}</p>
              </div>
            </div>
          ) : <div className="hidden sm:block" />}
        </footer>
      )}
    </main>
  )
}
