import axios from 'axios'
import { useAuth } from '../store/authStore'

const baseURL = import.meta.env.VITE_API_URL || '/api'

/** Shared Axios instance for every call to the ANIMEVERSE backend. */
const api = axios.create({ baseURL, timeout: 15000 })

api.interceptors.request.use((config) => {
  const { access } = useAuth.getState()
  if (access && !config.headers.Authorization) config.headers.Authorization = `Bearer ${access}`
  return config
})

// One refresh at a time, shared by every request that hit an expired token.
let refreshing = null

function refreshAccess() {
  const { refresh } = useAuth.getState()
  refreshing ||= axios.post(`${baseURL}/auth/token/refresh/`, { refresh })
    .then(({ data }) => {
      useAuth.getState().setTokens(data)
      return data.access
    })
    .finally(() => { refreshing = null })
  return refreshing
}

api.interceptors.response.use(undefined, async (error) => {
  const original = error.config
  const isAuthCall = original?.url?.startsWith('/auth/')
  if (error.response?.status !== 401 || !original || original._retry || isAuthCall || !useAuth.getState().refresh) {
    throw error
  }
  original._retry = true
  try {
    const access = await refreshAccess()
    original.headers.Authorization = `Bearer ${access}`
  } catch {
    // The session is over. Sign out locally and retry without credentials,
    // so public pages keep working; private ones show the sign-in prompt.
    useAuth.getState().clear()
    delete original.headers.Authorization
  }
  return api(original)
})

export default api
