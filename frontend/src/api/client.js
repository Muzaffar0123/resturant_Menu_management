import axios from 'axios'

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api',
  withCredentials: true,
})

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const publicDisplay = window.location.pathname.startsWith('/display/')
    if (error.response?.status === 401 && window.location.pathname !== '/login' && !publicDisplay) {
      window.history.replaceState({}, '', '/login')
      window.dispatchEvent(new PopStateEvent('popstate'))
    }
    return Promise.reject(error)
  },
)
