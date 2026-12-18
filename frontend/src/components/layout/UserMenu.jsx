import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ACCOUNT_LINKS } from '../../config/navigation'
import { logout } from '../../lib/auth'
import { useAuth } from '../../store/authStore'
import { toast } from '../../store/toastStore'
import Avatar from '../auth/Avatar'

export default function UserMenu() {
  const user = useAuth((s) => s.user)
  const [open, setOpen] = useState(false)
  const ref = useRef(null)
  const navigate = useNavigate()

  useEffect(() => {
    if (!open) return
    const close = (e) => { if (!ref.current?.contains(e.target)) setOpen(false) }
    const esc = (e) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', close)
    document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', esc) }
  }, [open])

  if (!user) return <Link to="/login" className="btn-primary hidden !py-2 text-sm sm:inline-flex">Log in</Link>

  const signOut = async () => {
    setOpen(false)
    await logout()
    toast.success('Signed out. See you soon!')
    navigate('/')
  }
  const item = 'block rounded-xl px-3 py-2 text-sm hover:bg-violet-50 dark:hover:bg-white/5'
  return (
    <div className="relative hidden sm:block" ref={ref}>
      <button type="button" aria-haspopup="true" aria-expanded={open} onClick={() => setOpen((v) => !v)} aria-label={`Account menu for ${user.name}`}
        className="flex items-center gap-2 rounded-full p-0.5 pr-3 transition hover:bg-violet-100 dark:hover:bg-white/5">
        <Avatar src={user.avatar} name={user.name} size="sm" />
        <span className="max-w-28 truncate text-sm font-semibold">{user.name}</span>
      </button>
      {open && (
        <div className="absolute right-0 z-50 mt-2 w-56 rounded-2xl border border-violet-200 bg-white p-2 shadow-2xl dark:border-white/10 dark:bg-midnight-800">
          <p className="px-3 pt-1 pb-2 text-xs text-slate-500">Signed in as <span className="font-semibold">@{user.username}</span></p>
          {ACCOUNT_LINKS.map(([to, label]) => <Link key={to} to={to} className={item} onClick={() => setOpen(false)}>{label}</Link>)}
          <Link to={`/u/${user.username}`} className={item} onClick={() => setOpen(false)}>Public profile</Link>
          {user.is_staff && <Link to="/dashboard" className={item} onClick={() => setOpen(false)}>Staff dashboard</Link>}
          <div className="my-1 border-t border-violet-100 dark:border-white/10" />
          <button type="button" onClick={signOut} className={`${item} w-full text-left text-rose-600`}>Log out</button>
        </div>
      )}
    </div>
  )
}
