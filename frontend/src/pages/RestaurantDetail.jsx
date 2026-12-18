import { useCallback, useEffect, useRef, useState } from 'react'
import { useParams } from 'react-router-dom'
import {
  ArrowUpFromLine,
  Check,
  Clock3,
  Copy,
  ImageIcon,
  MonitorPlay,
  Trash2,
} from 'lucide-react'
import { api } from '../api/client'
import { Alert, Badge, Button, Card, Modal, Skeleton, Toast } from '../components/ui'

function getMenuList(data) {
  if (Array.isArray(data)) return data
  if (Array.isArray(data?.menus)) return data.menus
  throw new Error('Menu history API returned an invalid response.')
}

function getActiveMenu(restaurant, history) {
  return restaurant?.menu
    || restaurant?.activeMenu
    || restaurant?.active_menu
    || history.find((menu) => menu.is_active || menu.status === 'active')
    || (restaurant?.image_url ? restaurant : null)
}

function getMenuImage(menu) {
  return menu?.imageUrl || menu?.image_url || menu?.url || null
}

function getMenuUpdatedAt(restaurant, menu) {
  return menu?.uploadedAt
    || menu?.uploaded_at
    || restaurant?.lastMenuUpdate
    || restaurant?.last_menu_update
    || restaurant?.last_update
    || null
}

function toLocalDateTimeValue(value) {
  const date = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  const offset = date.getTimezoneOffset() * 60000
  return new Date(date.getTime() - offset).toISOString().slice(0, 16)
}

function formatUpdatedAt(value) {
  if (!value) return 'Not available'
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? 'Not available'
    : date.toLocaleString(undefined, {
        dateStyle: 'medium',
        timeStyle: 'short',
      })
}

    function formatClockTime(value) {
      if (!value) return 'Not available'
      const date = new Date(value)
      return Number.isNaN(date.getTime())
        ? 'Not available'
        : date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
    }

export default function RestaurantDetail() {
  const { code } = useParams()
  const [restaurant, setRestaurant] = useState(null)
  const [history, setHistory] = useState([])
  const [clearHistoryOpen, setClearHistoryOpen] = useState(false)
  const [clearingHistory, setClearingHistory] = useState(false)
  const [deleteMenuTarget, setDeleteMenuTarget] = useState(null)
  const [menuActionLoading, setMenuActionLoading] = useState(false)
  const [loading, setLoading] = useState(true)
  const [uploading, setUploading] = useState(false)
  const [progress, setProgress] = useState(0)
  const [selectedFile, setSelectedFile] = useState(null)
  const [previewUrl, setPreviewUrl] = useState('')
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [copied, setCopied] = useState(false)
  const [imageFailed, setImageFailed] = useState(false)
  const [replaceOpen, setReplaceOpen] = useState(false)
  const [scheduleEnd, setScheduleEnd] = useState(() => toLocalDateTimeValue(new Date(Date.now() + 24 * 60 * 60 * 1000)))
  const [scheduleMinimum, setScheduleMinimum] = useState(() => toLocalDateTimeValue(new Date()))
  const maxUploadMb = Number.parseInt(import.meta.env.VITE_MAX_UPLOAD_MB || '5', 10) || 5
  const maxUploadBytes = maxUploadMb * 1024 * 1024
  const inputRef = useRef(null)
  const displayUrl = `${window.location.origin}/display/${code}`
  const activeMenu = getActiveMenu(restaurant, history)
  const menuUrl = getMenuImage(activeMenu)
  const restaurantCode = restaurant?.restaurant_code || restaurant?.code || code
  const subscriptionStatus = restaurant?.subscription_status || restaurant?.subscriptionStatus
  const isActive = subscriptionStatus?.toLowerCase() === 'active'
  const previousMenus = history.filter((menu) => menu.status !== 'active' && !menu.is_active)
  const visibleHistory = history.slice(0, 3)

  const load = useCallback(async ({ showLoading = false } = {}) => {
    if (showLoading) setLoading(true)
    setError('')
    try {
      const [detail, menus] = await Promise.all([
        api.get(`/restaurants/${code}`),
        api.get(`/restaurants/${code}/menu/history`),
      ])
      const activeResponse = await api.get(`/restaurants/${code}/menu`).catch((requestError) => {
        if ([403, 404].includes(requestError.response?.status)) return { data: null }
        throw requestError
      })
      if (!detail.data || typeof detail.data !== 'object' || Array.isArray(detail.data)) {
        throw new Error('Restaurant API returned an invalid response.')
      }
      const active = activeResponse.data
      setRestaurant({
        ...detail.data,
        menu: active,
        activeMenu: active,
        active_menu: active,
        image_url: active?.imageUrl || null,
        imageUrl: active?.imageUrl || null,
      })
      setHistory(getMenuList(menus.data))
      setImageFailed(false)
      return true
    } catch (requestError) {
      setError(requestError.response?.data?.error || requestError.message || 'Unable to load restaurant details.')
      return false
    } finally {
      if (showLoading) setLoading(false)
    }
  }, [code])

  useEffect(() => {
    load({ showLoading: true })
  }, [load])

  useEffect(() => {
    const apiBase = new URL(api.defaults.baseURL, window.location.href)
    const streamPath = `${apiBase.pathname.replace(/\/$/, '')}/display/${encodeURIComponent(code)}/stream`
    const eventSource = new EventSource(new URL(streamPath, apiBase.origin))
    eventSource.addEventListener('menu_updated', () => load())
    return () => eventSource.close()
  }, [code, load])

  const activeMenuExpiry = activeMenu?.scheduledEndAt || activeMenu?.scheduled_end_at

  useEffect(() => {
    if (!activeMenuExpiry) return undefined
    const expiresAt = new Date(activeMenuExpiry).getTime()
    if (!Number.isFinite(expiresAt)) return undefined

    let timeoutId
    const refreshAtExpiry = () => {
      const remaining = expiresAt - Date.now()
      const maxTimeout = 2_147_000_000
      timeoutId = window.setTimeout(() => {
        if (Date.now() < expiresAt) refreshAtExpiry()
        else load()
      }, Math.min(Math.max(remaining + 100, 0), maxTimeout))
    }
    refreshAtExpiry()
    return () => window.clearTimeout(timeoutId)
  }, [activeMenuExpiry, load])

  const copyUrl = async () => {
    try {
      await navigator.clipboard.writeText(displayUrl)
      setCopied(true)
      setSuccess('Display URL copied to clipboard.')
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      setError('Could not copy the display URL. Copy it directly from the address field.')
    }
  }

  const upload = async (file, replacing = false) => {
    if (!file) return
    setScheduleMinimum(toLocalDateTimeValue(new Date()))
    if (!scheduleEnd) {
      setError('Choose an expiry date and time for the menu.')
      return
    }
    const end = new Date(scheduleEnd)
    if (Number.isNaN(end.getTime()) || end <= new Date()) {
      setError('Expiry date and time must be in the future.')
      return
    }
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setError('Choose a JPG, PNG, or WebP image.')
      return
    }
    if (file.size > maxUploadBytes) {
      setError(`The image must be ${maxUploadMb} MB or smaller.`)
      return
    }

    const formData = new FormData()
    formData.append('image', file)
    if (scheduleEnd) formData.append('scheduled_end_at', new Date(scheduleEnd).toISOString())
    setError('')
    setSuccess('')
    setUploading(true)
    setProgress(0)
    try {
      const request = replacing
        ? api.put(`/restaurants/${code}/menu`, formData, {
            headers: { 'Content-Type': 'multipart/form-data' },
            onUploadProgress: (event) => {
              setProgress(Math.round((event.loaded * 100) / (event.total || 1)))
            },
          })
        : api.post(`/restaurants/${code}/menu`, formData, {
            headers: { 'Content-Type': 'multipart/form-data' },
            onUploadProgress: (event) => {
              setProgress(Math.round((event.loaded * 100) / (event.total || 1)))
            },
          })
      await request
      setReplaceOpen(false)
      const refreshed = await load()
      if (refreshed) {
        setSuccess(replacing
          ? 'Menu replaced. The live preview now shows the new active menu.'
          : 'Menu uploaded. The live preview now shows the active menu.')
        setSelectedFile(null)
        setPreviewUrl((current) => {
          if (current) URL.revokeObjectURL(current)
          return ''
        })
      }
    } catch (requestError) {
      setError(requestError.response?.data?.error || 'Unable to upload menu.')
    } finally {
      setUploading(false)
    }
  }

  const deleteActiveMenu = async () => {
    if (!deleteMenuTarget) return
    setMenuActionLoading(true)
    setError('')
    setSuccess('')
    try {
      await api.delete(`/restaurants/${code}/menus/${deleteMenuTarget.id}`)
      setDeleteMenuTarget(null)
      await load()
      setSuccess('Menu deleted successfully.')
    } catch (requestError) {
      setError(requestError.response?.data?.error || 'Unable to delete menu.')
    } finally {
      setMenuActionLoading(false)
    }
  }

  // Remove only inactive menu records while keeping the published menu intact.
  const clearMenuHistory = async () => {
    setClearingHistory(true)
    setError('')
    setSuccess('')
    let deletedCount = 0
    let failedCount = 0
    try {
      for (const menu of previousMenus) {
        try {
          await api.delete(`/restaurants/${code}/menus/${menu.id}`)
          deletedCount += 1
        } catch {
          failedCount += 1
        }
      }
      await load()
      setClearHistoryOpen(false)
      if (failedCount) {
        setError(`${deletedCount} previous menu${deletedCount === 1 ? '' : 's'} cleared; ${failedCount} could not be removed.`)
      } else {
        setSuccess(`${deletedCount} previous menu${deletedCount === 1 ? '' : 's'} cleared. The active menu is unchanged.`)
      }
    } finally {
      setClearingHistory(false)
    }
  }

  return (
    <div className="mx-auto max-w-7xl">
      <Modal
        open={replaceOpen}
        title="Replace active menu?"
        description="This will deactivate the current menu and make the selected image active."
        onClose={() => setReplaceOpen(false)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setReplaceOpen(false)}>Cancel</Button>
            <Button loading={uploading} onClick={() => upload(selectedFile, true)}>Replace menu</Button>
          </>
        }
      >
        {previewUrl && <img src={previewUrl} alt="New active menu preview" className="max-h-80 w-full rounded-lg bg-slate-950 object-contain" />}
      </Modal>
      <Modal
        open={clearHistoryOpen}
        title="Clear previous menu history?"
        description="Previous menu records will be permanently deleted. The active menu and public display will remain unchanged."
        onClose={() => setClearHistoryOpen(false)}
        footer={
          <>
            <Button variant="secondary" disabled={clearingHistory} onClick={() => setClearHistoryOpen(false)}>Cancel</Button>
            <Button variant="danger" loading={clearingHistory} onClick={clearMenuHistory}>Clear previous menus</Button>
          </>
        }
      >
        <p className="text-sm text-slate-600">{previousMenus.length} previous menu{previousMenus.length === 1 ? '' : 's'} will be removed for {restaurant?.name || restaurantCode}.</p>
      </Modal>
      <Modal
        open={!!deleteMenuTarget}
        title="Delete menu?"
        description="This permanently removes the active menu image and record."
        onClose={() => setDeleteMenuTarget(null)}
        footer={<><Button variant="secondary" onClick={() => setDeleteMenuTarget(null)}>Cancel</Button><Button variant="danger" loading={menuActionLoading} onClick={deleteActiveMenu}>Delete menu</Button></>}
      >
        <p className="text-sm text-slate-600">Delete the active menu?</p>
      </Modal>
      {error && <div className="mb-5"><Alert>{error}</Alert></div>}
      <Toast message={success} onDismiss={setSuccess} />

      {loading ? (
        <div className="space-y-5">
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-[460px] w-full" />
        </div>
      ) : !restaurant ? (
        <Card className="p-10 text-center">
          <p className="font-semibold text-slate-800">Restaurant not found</p>
        </Card>
      ) : (
        <>
          <Card className="mb-6 p-5 sm:p-6">
            <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-sm font-medium text-teal-700">{restaurantCode}</p>
                <h1 className="mt-1 text-2xl font-semibold text-slate-900">{restaurant.name}</h1>
                <div className="mt-3">
                  <Badge tone={isActive ? 'green' : subscriptionStatus ? 'red' : 'gray'}>
                    {subscriptionStatus || 'Status unavailable'}
                  </Badge>
                </div>
              </div>
            </div>
          </Card>

          <div className="grid gap-6 xl:grid-cols-[minmax(0,1.45fr)_minmax(280px,.55fr)]">
            <Card className="overflow-hidden">
              <div className="flex flex-col gap-3 border-b border-slate-200 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-base font-semibold text-slate-900">Live display preview</h2>
                    <Badge tone="blue">LIVE PREVIEW</Badge>
                  </div>
                  <p className="mt-1 text-sm text-slate-500">
                    {restaurantCode}
                    <span className="mx-2 text-slate-300">·</span>
                    <span className={isActive ? 'text-emerald-700' : 'text-slate-500'}>
                      {subscriptionStatus || 'Subscription status unavailable'}
                    </span>
                  </p>
                </div>
                <div className="flex items-center gap-1.5 text-xs text-slate-500">
                  <Clock3 className="h-3.5 w-3.5" />
                  <span>Last menu update: {formatUpdatedAt(getMenuUpdatedAt(restaurant, activeMenu))}</span>
                </div>
              </div>

              <div className="p-4 sm:p-5">
                <div className="relative grid min-h-64 aspect-video place-items-center overflow-hidden rounded-xl border border-slate-800 bg-black sm:min-h-80">
                  {menuUrl && !imageFailed ? (
                    <img
                      key={menuUrl}
                      src={menuUrl}
                      alt={`Active digital menu for ${restaurant.name}`}
                      className="h-full max-h-[560px] w-full object-contain transition-opacity duration-300"
                      onLoad={() => setImageFailed(false)}
                      onError={() => setImageFailed(true)}
                    />
                  ) : (
                    <div className="px-5 text-center text-slate-400">
                      <ImageIcon className="mx-auto h-9 w-9" />
                      <p className="mt-3 text-sm font-medium text-slate-200">
                        {imageFailed ? 'Menu preview unavailable' : 'No active menu'}
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        {imageFailed
                          ? 'The menu image could not be loaded from its stored URL.'
                          : 'Upload a menu to see the restaurant display here.'}
                      </p>
                    </div>
                  )}
                  {uploading && (
                    <div className="absolute inset-x-0 bottom-0 bg-black/75 px-4 py-3">
                      <div className="mb-2 flex justify-between text-xs font-medium text-white/80">
                        <span>Uploading menu</span>
                        <span>{progress}%</span>
                      </div>
                      <div
                        className="h-1.5 overflow-hidden rounded-full bg-white/20"
                        role="progressbar"
                        aria-label="Menu upload progress"
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-valuenow={progress}
                      >
                        <div className="h-full bg-teal-400 transition-all" style={{ width: `${progress}%` }} />
                      </div>
                    </div>
                  )}
                </div>
                <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                  <p className="text-xs text-slate-500">
                    Preview reflects the active menu returned by the restaurant API.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <Button variant="secondary" onClick={copyUrl}>
                      {copied ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
                      {copied ? 'Copied' : 'Copy Display URL'}
                    </Button>
                    <Button as="a" href={displayUrl} target="_blank" rel="noreferrer">
                      <MonitorPlay className="h-4 w-4" />
                      Open Fullscreen Display
                    </Button>
                    {activeMenu?.id && <Button variant="danger" onClick={() => setDeleteMenuTarget(activeMenu)}><Trash2 className="h-4 w-4" />Delete menu</Button>}
                  </div>
                </div>
              </div>
            </Card>

            <div className="space-y-6">
              <Card className="p-5">
                <h2 className="text-base font-semibold text-slate-900">Upload menu</h2>
                <p className="mt-1 text-sm text-slate-500">JPG, PNG or WebP, up to {maxUploadMb} MB.</p>
                <input
                  ref={inputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={(event) => {
                    const file = event.target.files?.[0]
                    if (!file) return
                    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
                      setError('Choose a JPG, PNG, or WebP image.')
                      return
                    }
                    if (file.size > maxUploadBytes) {
                      setError(`The image must be ${maxUploadMb} MB or smaller.`)
                      return
                    }
                    setPreviewUrl((current) => {
                      if (current) URL.revokeObjectURL(current)
                      return URL.createObjectURL(file)
                    })
                    setSelectedFile(file)
                    setError('')
                    event.target.value = ''
                  }}
                />
                <button
                  type="button"
                  disabled={uploading}
                  onClick={() => inputRef.current?.click()}
                  onDragOver={(event) => event.preventDefault()}
                  onDrop={(event) => {
                    event.preventDefault()
                    const file = event.dataTransfer.files?.[0]
                    if (!file) return
                    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
                      setError('Choose a JPG, PNG, or WebP image.')
                      return
                    }
                    if (file.size > maxUploadBytes) {
                      setError(`The image must be ${maxUploadMb} MB or smaller.`)
                      return
                    }
                    setPreviewUrl((current) => {
                      if (current) URL.revokeObjectURL(current)
                      return URL.createObjectURL(file)
                    })
                    setSelectedFile(file)
                    setError('')
                  }}
                  className="mt-4 flex min-h-36 w-full flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 px-4 text-center hover:border-teal-400 hover:bg-teal-50/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 disabled:opacity-60"
                >
                  <ArrowUpFromLine className="h-6 w-6 text-slate-400" />
                  <span className="mt-3 text-sm font-semibold text-slate-700">
                    {menuUrl ? 'Replace menu' : 'Upload First Menu'}
                  </span>
                  <span className="mt-1 text-xs text-slate-500">Drop an image or browse</span>
                </button>
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  <div><span className="mb-1.5 block text-xs font-semibold text-slate-600">Start time</span><p className="ui-input flex w-full items-center justify-center bg-slate-50 text-center text-base font-semibold text-slate-800">{formatClockTime(scheduleMinimum)}</p></div>
                  <label className="block"><span className="mb-1.5 block text-xs font-semibold text-slate-600">Expiry date and time</span><input type="datetime-local" required min={scheduleMinimum} value={scheduleEnd} onChange={(event) => setScheduleEnd(event.target.value)} className="ui-input w-full text-xs" /></label>
                </div>
                {previewUrl && (
                  <div className="mt-3 overflow-hidden rounded-lg border border-slate-200">
                    <img src={previewUrl} alt="Selected menu preview" className="h-40 w-full object-contain bg-slate-950" />
                    <Button className="m-3 w-[calc(100%-1.5rem)]" loading={uploading} onClick={() => menuUrl ? setReplaceOpen(true) : upload(selectedFile)}>Upload selected menu</Button>
                  </div>
                )}
              </Card>

              <Card className="overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
                  <div><h2 className="text-base font-semibold text-slate-900">Menu history</h2><p className="mt-1 text-xs text-slate-500">{visibleHistory.length} most recent menu version{visibleHistory.length === 1 ? '' : 's'}</p></div>
                  {previousMenus.length > 0 && <Button variant="ghost" className="min-h-9 px-2.5 text-rose-600 hover:bg-rose-50" onClick={() => setClearHistoryOpen(true)}><Trash2 className="h-4 w-4" />Clear history</Button>}
                </div>
                {history.length ? (
                  <>
                    <div className="divide-y divide-slate-100">
                    {visibleHistory.map((item) => (
                      <div key={item.id || item.object_key} className="px-5 py-4">
                        <div className="flex items-start gap-3">
                          <div className="h-14 w-14 shrink-0 overflow-hidden rounded-lg border border-slate-200 bg-slate-100">
                            {getMenuImage(item) && (
                              <img src={getMenuImage(item)} alt="" className="h-full w-full object-cover" />
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-medium text-slate-700">
                              {item.status === 'active' || item.is_active ? 'Active menu' : 'Previous menu'}
                            </p>
                            <p className="text-xs text-slate-500">
                              {formatUpdatedAt(item.uploadedAt || item.uploaded_at)}
                            </p>
                            {getMenuImage(item) && (
                              <a href={getMenuImage(item)} target="_blank" rel="noreferrer" className="mt-1 inline-block text-xs font-semibold text-teal-700 hover:text-teal-800">View image</a>
                            )}
                            {(item.scheduledStartAt || item.scheduled_start_at || item.scheduledEndAt || item.scheduled_end_at) && <p className="mt-1 text-[11px] text-slate-500">Schedule: {formatUpdatedAt(item.scheduledStartAt || item.scheduled_start_at)} – {formatUpdatedAt(item.scheduledEndAt || item.scheduled_end_at)}</p>}
                            {item.isFrozen || item.frozen_at ? <Badge tone="red" className="mt-2">Frozen</Badge> : item.scheduledEndAt || item.scheduled_end_at ? <Badge tone="blue" className="mt-2">Scheduled</Badge> : null}
                          </div>
                        </div>
                      </div>
                    ))}
                    </div>
                  </>
                ) : (
                  <p className="p-5 text-sm text-slate-500">No menu history available.</p>
                )}
              </Card>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
