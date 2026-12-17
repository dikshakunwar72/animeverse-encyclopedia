/** Session actions, and keeping reader preferences in sync with the account. */
import api from './api'
import { useAuth } from '../store/authStore'
import { usePreferences } from '../store/preferencesStore'
import { applyTheme, useThemeStore } from '../store/themeStore'

let applyingServerPrefs = false

export function applyPreferences(p) {
  if (!p) return
  applyingServerPrefs = true
  usePreferences.setState({ showSpoilers: p.show_spoilers, characterLayout: p.character_layout })
  applyTheme(p.theme)
  applyingServerPrefs = false
}

function startSession(user) {
  useAuth.getState().setUser(user)
  applyPreferences(user.preferences)
}

export async function login(username, password) {
  const { data } = await api.post('/auth/token/', { username, password })
  useAuth.getState().setTokens(data)
  const me = await api.get('/me/')
  startSession(me.data)
  return me.data
}

export async function register(form) {
  const { data } = await api.post('/auth/register/', form)
  useAuth.getState().setTokens(data)
  // A new account starts with the reader's current device preferences.
  const { showSpoilers, characterLayout } = usePreferences.getState()
  const prefs = { show_spoilers: showSpoilers, character_layout: characterLayout, theme: useThemeStore.getState().theme }
  const me = await api.patch('/me/', { preferences: prefs }).catch(() => ({ data: data.user }))
  startSession(me.data)
  return me.data
}

export async function logout() {
  const { refresh } = useAuth.getState()
  useAuth.getState().clear()
  if (refresh) await api.post('/auth/logout/', { refresh }).catch(() => {})
}

export async function refreshUser() {
  if (!useAuth.getState().access) return null
  try {
    const { data } = await api.get('/me/')
    startSession(data)
    return data
  } catch (err) {
    if (err.response?.status === 401) useAuth.getState().clear()
    return null
  }
}

export function updateUser(user) {
  useAuth.getState().setUser(user)
}

// Preference changes made while signed in are saved to the account.
function save(patch) {
  if (applyingServerPrefs || !useAuth.getState().user) return
  api.patch('/me/', { preferences: patch }).then(({ data }) => useAuth.getState().setUser(data)).catch(() => {})
}

usePreferences.subscribe((s, prev) => {
  const patch = {}
  if (s.showSpoilers !== prev.showSpoilers) patch.show_spoilers = s.showSpoilers
  if (s.characterLayout !== prev.characterLayout) patch.character_layout = s.characterLayout
  if (Object.keys(patch).length) save(patch)
})

useThemeStore.subscribe((s, prev) => {
  if (s.theme !== prev.theme) save({ theme: s.theme })
})
