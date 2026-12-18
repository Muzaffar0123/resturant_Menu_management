import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowUpRight, Building2, Clock3, ImageIcon, MonitorPlay, Search, UtensilsCrossed } from 'lucide-react'
import { api } from '../api/client'
import { Alert, Badge, Button, Card, Skeleton } from '../components/ui'

// Render the menu status overview and entry points to each restaurant's menu tools.
export default function MenuManagement() {
  const [restaurants, setRestaurants] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState('all')
  const navigate = useNavigate()

  useEffect(() => {
    let active = true
    let requestPending = false
    const refresh = async () => {
      if (requestPending) return
      requestPending = true
      try {
        const { data } = await api.get('/restaurants')
        if (!active) return
        setRestaurants(Array.isArray(data) ? data : data.restaurants || [])
        setError('')
      } catch (requestError) {
        if (active) setError(requestError.response?.data?.error || 'Unable to load menu status.')
      } finally {
        requestPending = false
        if (active) setLoading(false)
      }
    }
    const intervalSeconds = Number.parseInt(import.meta.env.VITE_POLL_INTERVAL || '7', 10)
    const intervalMs = (Number.isFinite(intervalSeconds) && intervalSeconds > 0 ? intervalSeconds : 7) * 1000
    refresh()
    const intervalId = window.setInterval(refresh, intervalMs)
    return () => {
      active = false
      window.clearInterval(intervalId)
    }
  }, [])

  const visibleRestaurants = useMemo(() => {
    const normalizedSearch = search.trim().toLowerCase()
    return restaurants.filter((restaurant) => {
      const code = restaurant.code || restaurant.restaurant_code || ''
      const name = restaurant.name || restaurant.restaurant_name || ''
      const hasMenu = Boolean(restaurant.menu_id || restaurant.object_key || restaurant.image_url)
      const matchesSearch = `${name} ${code}`.toLowerCase().includes(normalizedSearch)
      const matchesFilter = filter === 'all'
        || (filter === 'published' && hasMenu)
        || (filter === 'missing' && !hasMenu)
      return matchesSearch && matchesFilter
    })
  }, [restaurants, search, filter])

  const publishedCount = restaurants.filter((restaurant) => (
    restaurant.menu_id || restaurant.object_key || restaurant.image_url
  )).length
  const missingCount = restaurants.length - publishedCount

  // Format the latest menu timestamp using the viewer's locale.
  function formatUpdatedAt(value) {
    if (!value) return 'No menu update yet'
    const date = new Date(value)
    return Number.isNaN(date.getTime()) ? 'Date unavailable' : date.toLocaleString()
  }

  return (
    <div className="mx-auto max-w-7xl">
      <div className="mb-6">
        <p className="page-eyebrow">Restaurant content</p>
        <h1 className="page-title">Menu management</h1>
      </div>

      {error && <div className="mb-5"><Alert>{error}</Alert></div>}

      <div className="mb-6 grid gap-3 sm:grid-cols-3">
        <Card className="p-5">
          <div className="flex items-center justify-between">
            <div><p className="text-sm font-medium text-slate-500">Restaurants</p><p className="mt-2 text-3xl font-semibold text-slate-900">{loading ? '–' : restaurants.length}</p></div>
            <div className="grid h-11 w-11 place-items-center rounded-lg bg-sky-50 text-sky-700"><Building2 className="h-5 w-5" /></div>
          </div>
        </Card>
        <Card className="p-5">
          <div className="flex items-center justify-between">
            <div><p className="text-sm font-medium text-slate-500">Menus published</p><p className="mt-2 text-3xl font-semibold text-slate-900">{loading ? '–' : publishedCount}</p></div>
            <div className="grid h-11 w-11 place-items-center rounded-lg bg-emerald-50 text-emerald-700"><ImageIcon className="h-5 w-5" /></div>
          </div>
        </Card>
        <Card className="p-5">
          <div className="flex items-center justify-between">
            <div><p className="text-sm font-medium text-slate-500">Menus needed</p><p className="mt-2 text-3xl font-semibold text-slate-900">{loading ? '–' : missingCount}</p></div>
            <div className="grid h-11 w-11 place-items-center rounded-lg bg-amber-50 text-amber-700"><Clock3 className="h-5 w-5" /></div>
          </div>
        </Card>
      </div>

      <Card className="overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-slate-200 p-4 sm:flex-row sm:items-center">
          <label className="relative flex-1">
            <span className="sr-only">Search restaurants</span>
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search restaurant or code"
              className="ui-input h-10 w-full pl-9 pr-3 text-sm"
            />
          </label>
          <label>
            <span className="sr-only">Filter menus</span>
            <select
              value={filter}
              onChange={(event) => setFilter(event.target.value)}
              className="ui-input h-10 w-full px-3 text-sm sm:w-auto"
            >
              <option value="all">All restaurants</option>
              <option value="published">Menu published</option>
              <option value="missing">Menu needed</option>
            </select>
          </label>
        </div>

        {loading ? (
          <div className="space-y-3 p-5">{[1, 2, 3].map((item) => <Skeleton key={item} className="h-16 w-full" />)}</div>
        ) : visibleRestaurants.length ? (
          <div className="grid gap-3 p-4 sm:grid-cols-2 2xl:grid-cols-3">
            {visibleRestaurants.map((restaurant) => {
              const code = restaurant.code || restaurant.restaurant_code
              const name = restaurant.name || restaurant.restaurant_name || code
              const hasMenu = Boolean(restaurant.menu_id || restaurant.object_key || restaurant.image_url)
              const isActive = (restaurant.subscription_status || 'active') === 'active'
              return (
                <article key={code} className="menu-restaurant-card glow-card">
                  <div className="menu-card-preview">
                    <div className="menu-card-mark"><UtensilsCrossed className="h-5 w-5" /></div>
                    <span className="menu-card-code">{code}</span>
                    <Badge tone={hasMenu ? 'green' : 'gray'}>{hasMenu ? 'Published' : 'Needs menu'}</Badge>
                  </div>
                  <div className="p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0"><h2 className="truncate text-sm font-bold text-slate-900">{name}</h2><p className="mt-1 flex items-center gap-1.5 text-xs text-slate-500"><span className={`h-1.5 w-1.5 rounded-full ${isActive ? 'bg-emerald-500' : 'bg-rose-500'}`} />Subscription {restaurant.subscription_status || 'unknown'}</p></div>
                      <ArrowUpRight className="h-4 w-4 shrink-0 text-slate-400" />
                    </div>
                    <div className="mt-4 flex items-center gap-2 border-t border-slate-200 pt-3 text-[11px] text-slate-500"><Clock3 className="h-3.5 w-3.5" />{formatUpdatedAt(restaurant.uploaded_at || restaurant.last_menu_update)}</div>
                    <div className="mt-4 flex gap-2">
                      <Button variant="secondary" className="min-w-0 flex-1 px-2.5" onClick={() => window.open(`/display/${code}`, '_blank', 'noopener,noreferrer')}><MonitorPlay className="h-4 w-4" />Display</Button>
                      <Button className="min-w-0 flex-1 px-2.5" onClick={() => navigate(`/restaurants/${code}`)}><ImageIcon className="h-4 w-4" />{hasMenu ? 'Manage' : 'Add menu'}</Button>
                    </div>
                  </div>
                </article>
              )
            })}
          </div>
        ) : (
          <div className="p-12 text-center">
            <Building2 className="mx-auto h-8 w-8 text-slate-300" />
            <p className="mt-3 text-sm font-semibold text-slate-700">No matching restaurants</p>
            <p className="mt-1 text-sm text-slate-500">Change the search or menu filter.</p>
          </div>
        )}
      </Card>
    </div>
  )
}