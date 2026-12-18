import { COMPARE_MAX, useCompare } from '../../store/compareStore'
import { toast } from '../../store/toastStore'

export default function CompareButton({ character, className = '' }) {
  const picked = useCompare((s) => s.items.some((c) => c.slug === character.slug))
  const count = useCompare((s) => s.items.length)
  const { add, remove } = useCompare()
  const full = !picked && count >= COMPARE_MAX
  return (
    <button type="button" aria-pressed={picked} disabled={full} title={full ? `You can compare up to ${COMPARE_MAX} characters` : undefined}
      onClick={() => { if (picked) remove(character.slug); else { add(character); toast.success(`${character.name} added to comparison.`) } }}
      className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 text-sm font-semibold transition disabled:opacity-50 ${picked ? 'border-transparent bg-violet-600 text-white' : 'border-violet-300 bg-white/70 text-violet-700 hover:bg-violet-100 dark:border-white/15 dark:bg-white/5 dark:text-violet-100 dark:hover:bg-white/10'} ${className}`}>
      <span aria-hidden="true">⇄</span>{picked ? 'In comparison' : 'Compare'}
    </button>
  )
}
