import { createContext, useContext, useEffect, useState } from 'react'
import { api } from '../api/client'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [admin, setAdmin] = useState(null)
  const [checking, setChecking] = useState(true)

  useEffect(() => {
    let active = true
    api.get('/auth/me')
      .then(({ data }) => {
        if (active) setAdmin(data)
      })
      .catch(() => {
        if (active) setAdmin(null)
      })
      .finally(() => {
        if (active) setChecking(false)
      })
    return () => {
      active = false
    }
  }, [])

  const login = async (email, password) => {
    const { data } = await api.post('/auth/login', { email, password })
    setAdmin(data)
  }

  const refreshAdmin = async () => {
    const { data } = await api.get('/auth/me')
    setAdmin(data)
  }

  const logout = async () => {
    await api.post('/auth/logout')
    setAdmin(null)
  }

  return <AuthContext.Provider value={{ admin, checking, login, logout, refreshAdmin }}>{children}</AuthContext.Provider>
}

export function useAuth() {
  return useContext(AuthContext)
}
