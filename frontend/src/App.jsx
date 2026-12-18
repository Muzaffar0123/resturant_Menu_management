import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider } from './context/AuthContext'
import Layout from './components/Layout'
import ProtectedRoute from './components/ProtectedRoute'
import LoginPage from './components/LoginPage'
import Dashboard from './pages/Dashboard'
import MenuManagement from './pages/MenuManagement'
import Restaurants from './pages/Restaurants'
import RestaurantDetail from './pages/RestaurantDetail'
import Display from './pages/Display'
import Profile from './pages/Profile'
import About from './pages/About'
import { ThemeProvider } from './context/ThemeContext'
import GlowBackground from './components/GlowBackground'

export default function App() {
  return (
    <div className="relative isolate">
    <GlowBackground />
    <ThemeProvider>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/display/:code" element={<Display />} />
            <Route element={<ProtectedRoute />}>
              <Route element={<Layout />}>
                <Route path="/dashboard" element={<Dashboard />} />
                <Route path="/restaurants" element={<Restaurants />} />
                <Route path="/menu-management" element={<MenuManagement />} />
            <Route path="/analytics" element={<Navigate to="/dashboard" replace />} />
                <Route path="/restaurants/:code" element={<RestaurantDetail />} />
                <Route path="/profile" element={<Profile />} />
                <Route path="/about" element={<About />} />
              </Route>
            </Route>
            <Route path="*" element={<Navigate to="/dashboard" replace />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </ThemeProvider>
    </div>
  )
}
