import NightSky from '../ui/NightSky'

export default function AuthShell({ eyebrow, title, subtitle, children, aside }) {
  return (
    <div className="relative isolate overflow-hidden">
      <NightSky />
      <div aria-hidden="true" className="absolute inset-0 -z-10 bg-[radial-gradient(circle_at_15%_20%,rgba(139,92,246,.25),transparent_45%),radial-gradient(circle_at_85%_80%,rgba(244,114,182,.18),transparent_45%)]" />
      <div className="mx-auto grid max-w-6xl items-center gap-12 px-4 py-14 sm:px-6 lg:grid-cols-[1fr_28rem] lg:py-20">
        <div className="hidden lg:block">
          <p className="text-sm font-semibold tracking-widest text-violet-600 uppercase dark:text-violet-300">{eyebrow}</p>
          <h1 className="font-display mt-3 text-5xl leading-tight font-bold">{title}</h1>
          <p className="mt-4 max-w-md text-lg text-slate-600 dark:text-slate-400">{subtitle}</p>
          {aside}
        </div>
        <div className="card p-6 sm:p-8">
          <h1 className="font-display text-2xl font-bold lg:hidden">{title}</h1>
          {children}
        </div>
      </div>
    </div>
  )
}
