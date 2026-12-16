import { useEffect, useState } from 'react'
import api from '../../lib/api'

/** Live check that the frontend can reach the Django API and its database. */
export default function ApiStatus() {
  const [state, setState] = useState({ loading: true })

  const fetchHealth = () =>
    api.get('/health/')
      .then(({ data }) => setState({ data }))
      .catch((err) => setState({ error: err.message }))

  useEffect(() => {
    fetchHealth()
  }, [])

  const check = () => {
    setState({ loading: true })
    fetchHealth()
  }

  if (state.loading) {
    return <div className="card flex items-center gap-3 p-4"><div className="skeleton h-3 w-3 rounded-full" /><div className="skeleton h-4 w-48" /></div>
  }

  const ok = state.data?.status === 'ok'
  return (
    <div className="card flex flex-wrap items-center gap-3 p-4 text-sm" role="status">
      <span className={`h-3 w-3 rounded-full ${ok ? 'bg-emerald-400 shadow-[0_0_12px] shadow-emerald-400' : 'bg-rose-500'}`} />
      {ok ? (
        <span>API online · database <strong className="font-semibold">{state.data.database.engine}</strong> connected</span>
      ) : (
        <span>API unreachable{state.error ? ` (${state.error})` : ''}. Is the Django server running on port 8000?</span>
      )}
      <button type="button" onClick={check} className="ml-auto text-violet-600 hover:underline dark:text-violet-300">Recheck</button>
    </div>
  )
}
