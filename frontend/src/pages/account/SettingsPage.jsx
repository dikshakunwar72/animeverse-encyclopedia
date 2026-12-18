import { useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import Avatar from '../../components/auth/Avatar'
import Field, { FormError } from '../../components/auth/Field'
import AccountHeader from '../../components/library/AccountHeader'
import ConfirmDialog from '../../components/ui/ConfirmDialog'
import { ErrorState } from '../../components/ui/States'
import { useApi } from '../../hooks/useApi'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'
import api from '../../lib/api'
import { applyPreferences, updateUser } from '../../lib/auth'
import { errorMessage, parseErrors } from '../../lib/errors'
import { useAuth } from '../../store/authStore'
import { toast } from '../../store/toastStore'

function Section({ id, title, description, children }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="card scroll-mt-24 p-6">
      <h2 id={`${id}-title`} className="font-display text-lg font-bold">{title}</h2>
      {description && <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{description}</p>}
      <div className="mt-5">{children}</div>
    </section>
  )
}

function AvatarEditor({ user }) {
  const input = useRef(null)
  const [busy, setBusy] = useState(false)
  const upload = async (file) => {
    if (!file) return
    if (file.size > 2 * 1024 * 1024) return toast.error('The image must be 2 MB or smaller.')
    const body = new FormData()
    body.append('avatar', file)
    setBusy(true)
    try {
      const { data } = await api.post('/me/avatar/', body)
      updateUser(data)
      toast.success('Profile picture updated')
    } catch (err) {
      toast.error(errorMessage(err, 'Could not upload the image.'))
    } finally {
      setBusy(false)
      input.current.value = ''
    }
  }
  const remove = async () => {
    setBusy(true)
    try {
      const { data } = await api.delete('/me/avatar/')
      updateUser(data)
      toast.success('Profile picture removed')
    } catch (err) {
      toast.error(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="flex flex-wrap items-center gap-5">
      <Avatar src={user.avatar} name={user.name} size="lg" className={busy ? 'animate-pulse' : ''} />
      <div className="space-y-2">
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn-primary !py-2 text-sm" disabled={busy} onClick={() => input.current.click()}>
            {user.avatar ? 'Change picture' : 'Upload picture'}
          </button>
          {user.avatar && <button type="button" className="btn-ghost !py-2 text-sm" disabled={busy} onClick={remove}>Remove</button>}
        </div>
        <p className="text-xs text-slate-500">JPEG, PNG, WebP or GIF, up to 2 MB. It is cropped to a square and location data is removed.</p>
        <input ref={input} type="file" accept="image/jpeg,image/png,image/webp,image/gif" className="sr-only" tabIndex={-1} aria-hidden="true"
          onChange={(e) => upload(e.target.files[0])} />
      </div>
    </div>
  )
}

function ProfileForm({ user }) {
  const [form, setForm] = useState({ display_name: user.display_name, bio: user.bio, email: user.email })
  const [errors, setErrors] = useState({ fields: {} })
  const [busy, setBusy] = useState(false)
  const submit = async (e) => {
    e.preventDefault()
    setBusy(true)
    try {
      const { data } = await api.patch('/me/', form)
      updateUser(data)
      setErrors({ fields: {} })
      toast.success('Profile saved')
    } catch (err) {
      setErrors(parseErrors(err))
    } finally {
      setBusy(false)
    }
  }
  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <FormError message={errors.message} />
      <Field label="Display name" value={form.display_name} maxLength={50} error={errors.fields.display_name}
        hint={`Shown instead of @${user.username}. Leave empty to use your username.`} onChange={(e) => setForm({ ...form, display_name: e.target.value })} />
      <Field label="Bio" textarea maxLength={500} value={form.bio} error={errors.fields.bio} hint={`${form.bio.length}/500`}
        onChange={(e) => setForm({ ...form, bio: e.target.value })} />
      <Field label="Email" type="email" autoComplete="email" value={form.email} error={errors.fields.email} hint="Used to log in. Never shown to other people."
        onChange={(e) => setForm({ ...form, email: e.target.value })} />
      <button type="submit" className="btn-primary !py-2" disabled={busy}>{busy ? 'Saving…' : 'Save profile'}</button>
    </form>
  )
}

const TOGGLES = [
  ['show_spoilers', 'Reveal spoilers by default', 'Spoiler passages in character profiles open automatically. You can still toggle them per page.'],
  ['profile_public', 'Public profile', 'Others can see your profile page, favourites and public collections. Your watchlist entries and notes are never shown.'],
  ['record_history', 'Remember recently viewed pages', 'Keeps your last 30 anime and characters on the dashboard. Turning this off stops recording; clear existing history from the dashboard.'],
]

function Switch({ label, help, checked, onChange }) {
  return (
    <label className="flex cursor-pointer items-start justify-between gap-6 py-4 first:pt-0">
      <span><span className="font-semibold">{label}</span><span className="mt-0.5 block text-sm text-slate-500">{help}</span></span>
      <input type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} className="peer sr-only" />
      <span aria-hidden="true" className="relative mt-1 h-6 w-11 shrink-0 rounded-full bg-slate-300 transition peer-checked:bg-violet-600 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-violet-500 after:absolute after:top-0.5 after:left-0.5 after:h-5 after:w-5 after:rounded-full after:bg-white after:shadow after:transition peer-checked:after:translate-x-5 dark:bg-white/15" />
    </label>
  )
}

const NOTIFICATION_TOGGLES = [
  ['anime_updates', 'Anime updates', 'When anime on your watchlist or favourites start airing, finish, pause or are cancelled (from AniList).'],
  ['new_episodes', 'New episodes', 'When an episode of something you are watching or have favourited airs, following AniList’s schedule.'],
  ['review_activity', 'Review activity', 'When members find your reviews helpful. Moderation notices are always sent.'],
  ['collection_reviews', 'Reviews in your public collections', 'When someone reviews an anime that is in one of your public collections.'],
  ['awards', 'Community awards', 'When award voting opens and when results are published.'],
]

function NotificationPrefs() {
  const { data, error, reload } = useApi('/me/notifications/settings/')
  const [local, setLocal] = useState({})
  if (error) return <ErrorState message={error} onRetry={reload} />
  if (!data) return <div className="skeleton h-40 rounded-2xl" />
  const prefs = { ...data, ...local }
  const save = async (key, value) => {
    setLocal((l) => ({ ...l, [key]: value }))
    try {
      const { data: d } = await api.patch('/me/notifications/settings/', { [key]: value })
      setLocal(d)
      toast.success('Notification setting saved')
    } catch (err) {
      setLocal((l) => ({ ...l, [key]: !value }))
      toast.error(errorMessage(err))
    }
  }
  return (
    <div className="divide-y divide-violet-100 dark:divide-white/5">
      {NOTIFICATION_TOGGLES.map(([key, label, help]) => (
        <Switch key={key} label={label} help={help} checked={prefs[key]} onChange={(v) => save(key, v)} />
      ))}
    </div>
  )
}

function Preferences({ user }) {
  const prefs = user.preferences
  const save = async (patch) => {
    try {
      const { data } = await api.patch('/me/', { preferences: patch })
      updateUser(data)
      applyPreferences(data.preferences)
      toast.success('Preference saved')
    } catch (err) {
      toast.error(errorMessage(err))
    }
  }
  const select = 'rounded-xl border border-violet-200 bg-white px-3 py-2 text-sm dark:border-white/10 dark:bg-midnight-800'
  return (
    <div className="divide-y divide-violet-100 dark:divide-white/5">
      {TOGGLES.map(([key, label, help]) => (
        <Switch key={key} label={label} help={help} checked={prefs[key]} onChange={(v) => save({ [key]: v })} />
      ))}
      <div className="flex flex-wrap items-center justify-between gap-4 py-4">
        <label htmlFor="pref-theme" className="font-semibold">Theme</label>
        <select id="pref-theme" className={select} value={prefs.theme} onChange={(e) => save({ theme: e.target.value })}>
          <option value="dark">Night (dark)</option><option value="light">Day (light)</option>
        </select>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-4 pt-4">
        <label htmlFor="pref-layout" className="font-semibold">Character encyclopedia layout</label>
        <select id="pref-layout" className={select} value={prefs.character_layout} onChange={(e) => save({ character_layout: e.target.value })}>
          <option value="gallery">Gallery</option><option value="list">List</option>
        </select>
      </div>
    </div>
  )
}

function PasswordForm() {
  const [form, setForm] = useState({ current_password: '', new_password: '', confirm: '' })
  const [errors, setErrors] = useState({ fields: {} })
  const [busy, setBusy] = useState(false)
  const submit = async (e) => {
    e.preventDefault()
    if (form.new_password.length < 8) return setErrors({ fields: { new_password: 'Use at least 8 characters.' } })
    if (form.new_password !== form.confirm) return setErrors({ fields: { confirm: 'The passwords do not match.' } })
    setBusy(true)
    try {
      const { data } = await api.post('/me/password/', { current_password: form.current_password, new_password: form.new_password })
      useAuth.getState().setTokens(data)
      setForm({ current_password: '', new_password: '', confirm: '' })
      setErrors({ fields: {} })
      toast.success('Password changed. Other devices have been signed out.')
    } catch (err) {
      setErrors(parseErrors(err))
    } finally {
      setBusy(false)
    }
  }
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value })
  return (
    <form onSubmit={submit} noValidate className="max-w-md space-y-4">
      <FormError message={errors.message} />
      <Field label="Current password" type="password" autoComplete="current-password" value={form.current_password} onChange={set('current_password')} error={errors.fields.current_password} />
      <Field label="New password" type="password" autoComplete="new-password" value={form.new_password} onChange={set('new_password')} error={errors.fields.new_password} />
      <Field label="Confirm new password" type="password" autoComplete="new-password" value={form.confirm} onChange={set('confirm')} error={errors.fields.confirm} />
      <button type="submit" className="btn-primary !py-2" disabled={busy || !form.current_password}>{busy ? 'Changing…' : 'Change password'}</button>
    </form>
  )
}

function DeleteAccount() {
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const confirm = async () => {
    setBusy(true)
    try {
      await api.delete('/me/', { data: { password } })
      useAuth.getState().clear()
      toast.success('Your account has been deleted.')
      navigate('/', { replace: true })
    } catch (err) {
      const { message, fields } = parseErrors(err)
      setError(fields.password || message)
      setBusy(false)
    }
  }
  return (
    <>
      <p className="text-sm text-slate-600 dark:text-slate-400">
        Permanently deletes your account, profile picture, favourites, watchlist, collections and history. This cannot be undone.
      </p>
      <button type="button" onClick={() => setOpen(true)} className="mt-4 rounded-full border border-rose-300 px-5 py-2 text-sm font-semibold text-rose-600 hover:bg-rose-50 dark:border-rose-500/40 dark:hover:bg-rose-500/10">
        Delete my account
      </button>
      <ConfirmDialog open={open} title="Delete your account?" confirmLabel="Delete forever" danger busy={busy}
        onConfirm={confirm} onCancel={() => { setOpen(false); setPassword(''); setError('') }}>
        <p>Everything you have saved will be removed. Enter your password to confirm.</p>
        <Field className="mt-4" label="Password" type="password" autoComplete="current-password" value={password} error={error} onChange={(e) => setPassword(e.target.value)} />
      </ConfirmDialog>
    </>
  )
}

export default function SettingsPage() {
  useDocumentTitle('Settings')
  const user = useAuth((s) => s.user)
  return (
    <div>
      <AccountHeader title="Settings" subtitle={`Signed in as @${user.username}`} />
      <div className="mx-auto max-w-3xl space-y-6 px-4 py-8 sm:px-6">
        <Section id="profile" title="Profile" description="How you appear to others on ANIMEVERSE.">
          <AvatarEditor user={user} />
          <div className="mt-6"><ProfileForm user={user} /></div>
        </Section>
        <Section id="preferences" title="Preferences" description="Saved to your account and applied on every device you sign in on.">
          <Preferences user={user} />
        </Section>
        <Section id="notifications" title="Notifications" description="Shown under the bell in the header. AnimeVerse does not send email.">
          <NotificationPrefs />
        </Section>
        <Section id="password" title="Password" description="Changing it signs you out everywhere else.">
          <PasswordForm />
        </Section>
        <Section id="danger" title="Delete account">
          <DeleteAccount />
        </Section>
      </div>
    </div>
  )
}
