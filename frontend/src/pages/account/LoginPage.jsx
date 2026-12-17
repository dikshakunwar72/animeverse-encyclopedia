import { useState } from 'react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import AuthShell from '../../components/auth/AuthShell'
import Field, { FormError } from '../../components/auth/Field'
import { safeNext } from '../../lib/safeNext'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'
import { login } from '../../lib/auth'
import { parseErrors } from '../../lib/errors'
import { useAuth } from '../../store/authStore'
import { toast } from '../../store/toastStore'

export default function LoginPage() {
  useDocumentTitle('Log in')
  const [params] = useSearchParams()
  const next = safeNext(params.get('next'))
  const navigate = useNavigate()
  const signedIn = useAuth((s) => Boolean(s.user))
  const [form, setForm] = useState({ username: '', password: '' })
  const [errors, setErrors] = useState({ fields: {} })
  const [busy, setBusy] = useState(false)

  if (signedIn && !busy) return <Navigate to={next} replace />

  const submit = async (e) => {
    e.preventDefault()
    const fields = {}
    if (!form.username.trim()) fields.username = 'Enter your username or email.'
    if (!form.password) fields.password = 'Enter your password.'
    if (Object.keys(fields).length) return setErrors({ fields })
    setBusy(true)
    try {
      const user = await login(form.username.trim(), form.password)
      toast.success(`Welcome back, ${user.name}!`)
      navigate(next, { replace: true })
    } catch (err) {
      setErrors(parseErrors(err, 'Could not log in.'))
      setBusy(false)
    }
  }

  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value })
  return (
    <AuthShell eyebrow="Welcome back" title="Step back into the verse"
      subtitle="Pick up your watchlist where you left it, and find your favourite characters and collections waiting.">
      <form onSubmit={submit} noValidate className="mt-2 space-y-5 lg:mt-0">
        <p className="text-sm text-slate-600 dark:text-slate-400">
          New here? <Link to={`/register${params.get('next') ? `?next=${encodeURIComponent(next)}` : ''}`} className="font-semibold text-violet-600 hover:underline dark:text-violet-300">Create an account</Link>
        </p>
        <FormError message={errors.message} />
        <Field label="Username or email" autoComplete="username" value={form.username} onChange={set('username')} error={errors.fields.username} autoFocus />
        <Field label="Password" type="password" autoComplete="current-password" value={form.password} onChange={set('password')} error={errors.fields.password} />
        <button type="submit" className="btn-primary w-full" disabled={busy}>{busy ? 'Logging in…' : 'Log in'}</button>
      </form>
    </AuthShell>
  )
}
