import { Navigate, Outlet } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'

export default function ProtectedRoute() {
  const { admin, checking } = useAuth()

  if (checking) return <div className="grid min-h-screen place-items-center bg-slate-100"><div className="h-8 w-8 animate-spin rounded-full border-2 border-slate-300 border-t-teal-600" /></div>
  return admin ? <Outlet /> : <Navigate to="/login" replace />
}
