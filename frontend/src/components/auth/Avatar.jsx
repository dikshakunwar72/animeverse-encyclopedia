const SIZES = { sm: 'h-8 w-8 text-sm', md: 'h-12 w-12 text-lg', lg: 'h-24 w-24 text-3xl', xl: 'h-32 w-32 text-4xl' }

export default function Avatar({ src, name = '?', size = 'md', className = '' }) {
  const cls = `${SIZES[size]} shrink-0 rounded-full object-cover ring-2 ring-white/70 dark:ring-white/10 ${className}`
  if (src) return <img src={src} alt="" className={cls} />
  return (
    <span aria-hidden="true" className={`${cls} font-display grid place-items-center bg-gradient-to-br from-violet-500 to-sakura-400 font-bold text-white`}>
      {name.trim().charAt(0).toUpperCase() || '?'}
    </span>
  )
}
