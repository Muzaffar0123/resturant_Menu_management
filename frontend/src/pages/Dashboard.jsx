import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowUpRight, Building2, CircleCheck, CircleX, ImageIcon, MonitorPlay, Plus, Trash2, UtensilsCrossed } from 'lucide-react'
import { api } from '../api/client'
import { Alert, Button, Card, GlowCard, Modal, Skeleton } from '../components/ui'
import { useAuth } from '../context/AuthContext'

// Render the live restaurant operations overview.
export default function Dashboard() {
  const [stats, setStats] = useState(null)
  const [recentMenuUpdates, setRecentMenuUpdates] = useState([])
  const [recentActivity, setRecentActivity] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [clearActivityOpen, setClearActivityOpen] = useState(false)
  const [clearingActivity, setClearingActivity] = useState(false)
  const navigate = useNavigate()
  const { admin } = useAuth()

  // Load the existing dashboard metrics and restaurant activity feeds.
  const load = async () => {
    setLoading(true)
    setError('')
    try {
      const [{ data }, activityResponse] = await Promise.all([
        api.get('/dashboard/stats'),
        api.get('/restaurants/activity'),
      ])
      setStats(data)
      setRecentMenuUpdates(Array.isArray(data.recentMenuUpdates) ? data.recentMenuUpdates : [])
      setRecentActivity(Array.isArray(activityResponse.data) ? activityResponse.data : [])
    } catch (requestError) {
      setError(requestError.response?.data?.error || 'Unable to load dashboard data.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { load() }, [])

  // Clear activity log entries while preserving restaurants and menu records.
  const clearRecentActivity = async () => {
    setClearingActivity(true)
    setError('')
    try {
      await api.delete('/restaurants/activity')
      setRecentActivity([])
      setClearActivityOpen(false)
    } catch (requestError) {
      setError(requestError.response?.data?.error || 'Unable to clear recent activity.')
    } finally {
      setClearingActivity(false)
    }
  }

  const cards = [
    { label: 'Restaurants', value: stats?.total ?? 0, icon: Building2, tone: 'dashboard-icon-purple', note: 'Across your workspace' },
    { label: 'Active subscriptions', value: stats?.activeSubscriptions ?? stats?.active ?? 0, icon: CircleCheck, tone: 'dashboard-icon-green', note: 'Currently serving' },
    { label: 'Inactive subscriptions', value: stats?.inactiveSubscriptions ?? stats?.inactive ?? 0, icon: CircleX, tone: 'dashboard-icon-amber', note: 'Require attention' },
    { label: 'Menu uploads', value: stats?.totalMenus ?? 0, icon: ImageIcon, tone: 'dashboard-icon-blue', note: 'All menu versions' },
    { label: 'Live menus', value: stats?.restaurantsWithActiveMenu ?? stats?.withMenus ?? 0, icon: UtensilsCrossed, tone: 'dashboard-icon-cyan', note: 'Published to displays' },
  ]
  const activeCount = stats?.activeSubscriptions ?? stats?.active ?? 0
  const inactiveCount = stats?.inactiveSubscriptions ?? stats?.inactive ?? 0
  const subscriptionTotal = activeCount + inactiveCount
  const activePercentage = subscriptionTotal ? Math.round((activeCount / subscriptionTotal) * 100) : 0
  const firstName = admin?.displayName?.trim().split(/\s+/)[0] || 'Administrator'

  return (
    <div className="mx-auto max-w-[1480px]">
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div><p className="page-eyebrow">Operations overview</p><h1 className="page-title glow-title">Welcome back, {firstName}</h1></div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={() => navigate('/menu-management')}><MonitorPlay className="h-4 w-4" />Menu workspace</Button>
          <Button onClick={() => navigate('/restaurants')}><Plus className="h-4 w-4" />Add restaurant</Button>
        </div>
      </div>
      {error && <div className="mb-5"><Alert>{error}</Alert></div>}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        {cards.map(({ label, value, icon: Icon, tone, note }, index) => {
          const accents = ['#a78bfa', '#34d399', '#fbbf24', '#38bdf8', '#f472b6']
          const delays = ['0s', '-1s', '-2s', '-3s', '-4s']
          return (
            <GlowCard key={label} accent={accents[index]} delay={delays[index]} index={index} className="dashboard-stat p-4 sm:p-5"><div className="flex items-start justify-between gap-3"><div className="min-w-0"><p className="truncate text-xs font-semibold text-slate-500">{label}</p>{loading ? <Skeleton className="mt-3 h-8 w-16" /> : <p className="mt-2 font-display text-[28px] font-extrabold leading-none text-slate-900">{value}</p>}<p className="mt-2 truncate text-[11px] text-slate-500">{note}</p></div><div className={`dashboard-stat-icon glow-icon ${tone}`}><Icon className="h-[18px] w-[18px]" /></div></div></GlowCard>
          )
        })}
      </div>

      <div className="mt-5 grid gap-5 xl:grid-cols-[minmax(0,1.55fr)_minmax(300px,.8fr)]">
      <Card className="dashboard-panel overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4"><div><h2 className="text-sm font-bold text-slate-900">Recent menu updates</h2><p className="mt-1 text-xs text-slate-500">Latest published menu activity</p></div><button onClick={() => navigate('/menu-management')} className="inline-flex items-center gap-1 text-xs font-bold text-violet-500 hover:text-blue-500">View menu workspace<ArrowUpRight className="h-3.5 w-3.5" /></button></div>
        {loading ? <div className="space-y-3 p-5">{[1,2,3].map((item) => <Skeleton key={item} className="h-12 w-full" />)}</div> : recentMenuUpdates.length ? (
          <div className="divide-y divide-slate-100">
            {recentMenuUpdates.map((restaurant) => (
              <button key={`${restaurant.code}-${restaurant.uploaded_at}`} onClick={() => navigate(`/restaurants/${restaurant.code}`)} className="flex w-full items-center gap-3 px-5 py-4 text-left transition hover:bg-slate-50">
                <div className="dashboard-row-icon"><ImageIcon className="h-4 w-4" /></div><div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold text-slate-900">{restaurant.name}</p><p className="mt-0.5 text-xs text-slate-500">{restaurant.code}</p></div><p className="hidden text-xs text-slate-500 sm:block">{restaurant.uploaded_at ? new Date(restaurant.uploaded_at).toLocaleString() : 'Not available'}</p><ArrowUpRight className="h-4 w-4 shrink-0 text-slate-400" />
              </button>
            ))}
          </div>
        ) : <div className="p-10 text-center"><Building2 className="mx-auto h-8 w-8 text-slate-300" /><p className="mt-3 text-sm font-medium text-slate-700">No menu updates yet</p><p className="mt-1 text-sm text-slate-500">Recent menu uploads will appear here.</p></div>}
      </Card>

      <GlowCard accent="#34d399" delay="-1s" index={5} className="dashboard-panel p-5">
        <div className="flex items-start justify-between"><div><h2 className="text-sm font-bold text-slate-900">Subscription mix</h2><p className="mt-1 text-xs text-slate-500">Current restaurant status</p></div><div className="dashboard-chart-icon"><CircleCheck className="h-4 w-4" /></div></div>
        {loading ? <Skeleton className="mt-6 h-32 w-full" /> : subscriptionTotal ? <>
          <div className="mt-5 flex flex-col items-center">
            <div className="subscription-ring glow-ring" style={{ '--ring-progress': `${activePercentage}%` }}><div><p className="text-3xl font-extrabold text-slate-900">{activePercentage}%</p><p className="mt-1 text-[11px] font-semibold text-slate-500">active</p></div></div>
          </div>
          <div className="mt-5 grid grid-cols-2 gap-3"><div className="dashboard-legend-item"><span className="dashboard-legend-dot is-active glow-dot" /><div><p className="text-xs text-slate-500">Active</p><p className="mt-0.5 text-sm font-bold text-slate-900">{activeCount}</p></div></div><div className="dashboard-legend-item"><span className="dashboard-legend-dot is-inactive glow-dot" /><div><p className="text-xs text-slate-500">Inactive</p><p className="mt-0.5 text-sm font-bold text-slate-900">{inactiveCount}</p></div></div></div>
        </> : <div className="glow-card mt-5 rounded-lg border border-dashed border-slate-300 p-5 text-center text-xs text-slate-500">Subscription data will appear when restaurants are added.</div>}
      </GlowCard>
      </div>

      <Card className="dashboard-panel mt-5 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4"><div><h2 className="text-sm font-bold text-slate-900">Recent activity</h2><p className="mt-1 text-xs text-slate-500">Restaurant and subscription changes</p></div>{recentActivity.length > 0 && <button type="button" onClick={() => setClearActivityOpen(true)} className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold text-rose-600 transition hover:bg-rose-50"><Trash2 className="h-3.5 w-3.5" />Clear activity</button>}</div>
        {loading ? <div className="space-y-3 p-5">{[1,2,3].map((item) => <Skeleton key={item} className="h-12 w-full" />)}</div> : recentActivity.length ? (
          <div className="divide-y divide-slate-100">
            {recentActivity.slice(0, 5).map((activity) => (
              <div key={activity.id} className="flex items-center gap-3 px-5 py-3.5">
                <div className="dashboard-row-icon is-activity"><CircleCheck className="h-4 w-4" /></div><div className="min-w-0 flex-1"><p className="text-sm font-semibold capitalize text-slate-900">{activity.action.replaceAll('_', ' ')}</p><p className="mt-0.5 truncate text-xs text-slate-500">{activity.name || activity.code || 'System'}{activity.admin_email ? ` · ${activity.admin_email}` : ''}</p></div>
                <p className="shrink-0 text-[11px] text-slate-500">{activity.created_at ? new Date(activity.created_at).toLocaleString() : 'Not available'}</p>
              </div>
            ))}
          </div>
        ) : <div className="p-10 text-center"><p className="text-sm font-medium text-slate-700">No recent activity</p><p className="mt-1 text-sm text-slate-500">Restaurant and subscription changes will appear here.</p></div>}
      </Card>
      <Modal open={clearActivityOpen} title="Clear recent activity?" description="This removes the recent activity list. Restaurants and menu data will not be changed." onClose={() => setClearActivityOpen(false)} footer={<><Button variant="secondary" onClick={() => setClearActivityOpen(false)}>Cancel</Button><Button variant="danger" loading={clearingActivity} onClick={clearRecentActivity}><Trash2 className="h-4 w-4" />Clear activity</Button></>}><p className="text-sm text-slate-600">Clear all recent activity entries?</p></Modal>
    </div>
  )
}
