import { useCallback, useEffect, useState } from 'react'
import axios from 'axios'
import api from '../lib/api'

/**
 * Fetch `path` with optional query `params`. Re-fetches when either changes.
 * Pass a null path to skip the request. Returns { data, error, loading, reload }.
 */
export function useApi(path, params) {
  const query = params ? new URLSearchParams(
    Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== ''),
  ).toString() : ''
  const [nonce, setNonce] = useState(0)
  const key = path ? `${path}${query ? `?${query}` : ''}#${nonce}` : null
  const [result, setResult] = useState({ key: null })

  useEffect(() => {
    if (!key) return undefined
    const controller = new AbortController()
    api.get(key.split('#')[0], { signal: controller.signal })
      .then(({ data }) => setResult({ key, data }))
      .catch((err) => {
        if (axios.isCancel(err)) return
        const status = err.response?.status
        setResult({
          key, status,
          error: status === 404 ? 'Not found.' : err.response?.data?.detail || 'Could not reach the ANIMEVERSE API.',
        })
      })
    return () => controller.abort()
  }, [key])

  const reload = useCallback(() => setNonce((n) => n + 1), [])
  const current = result.key === key
  return {
    data: current ? result.data : undefined,
    error: current ? result.error : undefined,
    status: current ? result.status : undefined,
    loading: Boolean(key) && !current,
    reload,
  }
}
