import axios from 'axios'

/**
 * Shared Axios instance for every call to the ANIMEVERSE backend.
 * The JWT access token (added in Phase 5) is attached automatically.
 */
const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api',
  timeout: 15000,
})

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('av-access-token')
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

export default api
