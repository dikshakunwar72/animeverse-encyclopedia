import { useState } from 'react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import AuthShell from '../../components/auth/AuthShell'
import Field, { FormError } from '../../components/auth/Field'
import { safeNext } from '../../lib/safeNext'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'
import { register } from '../../lib/auth'
import { parseErrors } from '../../lib/errors'
import { useAuth } from '../../store/authStore'
import { toast } from '../../store/toastStore'

const PERKS = [
  ['♡', 'Favourite anime and characters'],
  ['▶', 'Track watching, completed, planned and dropped'],
  ['✚', 'Build public or private collections'],
  ['◷', 'Pick up from your recently viewed pages'],
]

function validate(f) {
  const e = {}
  if (!/^[A-Za-z0-9_]{3,30}$/.test(f.username)) e.username = 'Use 3–30 letters, numbers or underscores.'
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email)) e.email = 'Enter a valid email address.'
  if (f.password.length < 8) e.password = 'Use at least 8 characters.'
  else if (/^\d+$/.test(f.password)) e.password = 'A password cannot be only numbers.'
  if (f.confirm !== f.password) e.confirm = 'The passwords do not match.'
  return e
}

export default function RegisterPage() {
  useDocumentTitle('Create account')
  const [params] = useSearchParams()
  const next = safeNext(params.get('next'))
  const navigate = useNavigate()
  const signedIn = useAuth((s) => Boolean(s.user))
  const [form, setForm] = useState({ username: '', email: '', display_name: '', password: '', confirm: '' })
  const [errors, setErrors] = useState({ fields: {} })
  const [busy, setBusy] = useState(false)

  if (signedIn && !busy) return <Navigate to={next} replace />

  const submit = async (e) => {
    e.preventDefault()
    const fields = validate(form)
    if (Object.keys(fields).length) return setErrors({ fields })
    setBusy(true)
    try {
      const { confirm: _confirm, ...payload } = form
      const user = await register(payload)
      toast.success(`Welcome to ANIMEVERSE, ${user.name}!`)
      navigate(next, { replace: true })
    } catch (err) {
      setErrors(parseErrors(err, 'Could not create the account.'))
      setBusy(false)
    }
  }

  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value })
  return (
    <AuthShell eyebrow="Join ANIMEVERSE" title="Make the verse your own"
      subtitle="A free account keeps everything you love in one place."
      aside={
        <ul className="mt-8 space-y-3">
          {PERKS.map(([icon, text]) => (
            <li key={text} className="flex items-center gap-3 text-slate-700 dark:text-slate-300">
              <span aria-hidden="true" className="grid h-9 w-9 place-items-center rounded-xl bg-violet-600/10 text-violet-600 dark:bg-white/10 dark:text-violet-200">{icon}</span>{text}
            </li>
          ))}
        </ul>
      }>
      <form onSubmit={submit} noValidate className="mt-2 space-y-4 lg:mt-0">
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Already have an account? <Link to={`/login${params.get('next') ? `?next=${encodeURIComponent(next)}` : ''}`} className="font-semibold text-violet-600 hover:underline dark:text-violet-300">Log in</Link>
        </p>
        <FormError message={errors.message} />
        <Field label="Username" autoComplete="username" value={form.username} onChange={set('username')} error={errors.fields.username}
          hint="Shown in your profile link. Letters, numbers and underscores." maxLength={30} autoFocus />
        <Field label="Email" type="email" autoComplete="email" value={form.email} onChange={set('email')} error={errors.fields.email}
          hint="Used to log in. Never shown publicly." />
        <Field label="Display name (optional)" value={form.display_name} onChange={set('display_name')} error={errors.fields.display_name} maxLength={50} />
        <Field label="Password" type="password" autoComplete="new-password" value={form.password} onChange={set('password')} error={errors.fields.password}
          hint="At least 8 characters. Avoid common passwords." />
        <Field label="Confirm password" type="password" autoComplete="new-password" value={form.confirm} onChange={set('confirm')} error={errors.fields.confirm} />
        <button type="submit" className="btn-primary w-full" disabled={busy}>{busy ? 'Creating account…' : 'Create account'}</button>
      </form>
    </AuthShell>
  )
}
