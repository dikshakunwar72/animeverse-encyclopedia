// Original decorative artwork drawn in SVG: a crescent moon, drifting stars,
// and layered mountain silhouettes. No third-party artwork is used.
const stars = Array.from({ length: 40 }, (_, i) => ({
  x: (i * 137.5) % 100,
  y: (i * 61.8) % 70,
  r: (i % 3) * 0.35 + 0.4,
  d: (i % 7) * 0.4,
}))

export default function NightSky({ className = '' }) {
  return (
    <div aria-hidden="true" className={`pointer-events-none absolute inset-0 overflow-hidden ${className}`}>
      <div className="absolute inset-0 bg-gradient-to-b from-violet-200/60 via-fuchsia-100/40 to-transparent dark:from-indigo-950 dark:via-violet-950/70 dark:to-midnight-950" />
      <div className="absolute -top-24 left-1/2 h-[28rem] w-[28rem] -translate-x-1/2 rounded-full bg-fuchsia-500/20 blur-3xl dark:bg-violet-600/25" />
      <svg className="absolute inset-0 h-full w-full" preserveAspectRatio="none" viewBox="0 0 100 100">
        {stars.map((s, i) => (
          <circle key={i} cx={s.x} cy={s.y} r={s.r * 0.25} className="animate-twinkle fill-violet-400 dark:fill-white" style={{ animationDelay: `${s.d}s` }} />
        ))}
      </svg>
      <svg className="absolute top-14 right-[8%] h-28 w-28 animate-float sm:h-36 sm:w-36" viewBox="0 0 100 100">
        <defs>
          <radialGradient id="moonGlow"><stop offset="0.6" stopColor="#f9a8d4" stopOpacity=".55" /><stop offset="1" stopColor="#f9a8d4" stopOpacity="0" /></radialGradient>
          <mask id="crescent"><rect width="100" height="100" fill="white" /><circle cx="62" cy="40" r="28" fill="black" /></mask>
        </defs>
        <circle cx="50" cy="50" r="48" fill="url(#moonGlow)" />
        <circle cx="50" cy="50" r="30" fill="#fdf2f8" mask="url(#crescent)" />
      </svg>
      <svg className="absolute bottom-0 h-40 w-full sm:h-56" preserveAspectRatio="none" viewBox="0 0 1440 200">
        <path d="M0 140 L180 70 L320 130 L520 40 L700 120 L880 60 L1080 130 L1260 80 L1440 120 V200 H0Z" className="fill-violet-300/40 dark:fill-violet-900/40" />
        <path d="M0 170 L220 110 L420 160 L640 100 L860 165 L1060 115 L1260 160 L1440 130 V200 H0Z" className="fill-cream-50 dark:fill-midnight-950" />
      </svg>
    </div>
  )
}
