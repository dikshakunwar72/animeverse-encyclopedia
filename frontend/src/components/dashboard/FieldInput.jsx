import { useId } from 'react'
import { dashInput } from '../../config/dashboard'
import { isoToLocalInput, localInputToIso } from '../../lib/dates'
import RelatedPicker from './RelatedPicker'

/** One form control generated from a field in the dashboard schema. */
export default function FieldInput({ field, value, label, error, onChange }) {
  const id = useId()
  const helpId = `${id}-help`
  const errId = `${id}-err`
  const describedBy = [field.help && helpId, error && errId].filter(Boolean).join(' ') || undefined
  const common = { id, 'aria-invalid': Boolean(error), 'aria-describedby': describedBy, 'aria-required': field.required || undefined }
  const wide = ['text', 'list', 'm2m'].includes(field.type) || field.image

  let control
  switch (field.type) {
    case 'boolean':
      control = (
        <label htmlFor={id} className="mt-1 flex items-center gap-2 text-sm">
          <input {...common} type="checkbox" checked={Boolean(value)} onChange={(e) => onChange(e.target.checked)} className="h-4 w-4 accent-violet-600" />
          Yes
        </label>
      )
      break
    case 'choice':
      control = (
        <select {...common} value={value ?? ''} onChange={(e) => onChange(e.target.value)} className={`${dashInput} mt-1`}>
          {(!field.required || field.allow_blank || value === '' || value == null) && <option value="">—</option>}
          {field.choices.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select>
      )
      break
    case 'text':
      control = <textarea {...common} rows={field.name.includes('description') || field.name === 'synopsis' ? 8 : 4} value={value ?? ''} maxLength={field.max_length}
        onChange={(e) => onChange(e.target.value)} className={`${dashInput} mt-1`} />
      break
    case 'list':
      control = <textarea {...common} rows={3} value={(value || []).join('\n')} placeholder="One per line"
        onChange={(e) => onChange(e.target.value.split('\n').map((s) => s.trim()).filter(Boolean))} className={`${dashInput} mt-1`} />
      break
    case 'integer':
    case 'decimal':
      control = <input {...common} type="number" step={field.type === 'integer' ? 1 : 'any'} min={field.min ?? undefined} max={field.max ?? undefined}
        value={value ?? ''} onChange={(e) => onChange(e.target.value === '' ? null : Number(e.target.value))} className={`${dashInput} mt-1`} />
      break
    case 'date':
      control = <input {...common} type="date" value={value ?? ''} onChange={(e) => onChange(e.target.value || null)} className={`${dashInput} mt-1`} />
      break
    case 'datetime':
      control = <input {...common} type="datetime-local" value={isoToLocalInput(value)} onChange={(e) => onChange(localInputToIso(e.target.value))} className={`${dashInput} mt-1`} />
      break
    case 'fk':
    case 'm2m':
      control = <RelatedPicker id={id} resource={field.resource} multiple={field.type === 'm2m'} value={value} labels={label}
        invalid={Boolean(error)} describedBy={describedBy} onChange={(v, l) => onChange(v, l)} />
      break
    default:
      control = <input {...common} type={field.type === 'url' ? 'url' : 'text'} value={value ?? ''} maxLength={field.max_length}
        onChange={(e) => onChange(e.target.value)} className={`${dashInput} mt-1`} />
  }

  return (
    <div className={wide ? 'sm:col-span-2' : ''}>
      {field.type !== 'boolean'
        ? <p className="text-sm font-semibold"><label htmlFor={id}>{field.label}</label>{field.required && <span className="text-rose-600" aria-hidden="true"> *</span>}</p>
        : <p className="text-sm font-semibold">{field.label}</p>}
      {control}
      {field.image && value && <img src={value} alt={`Preview of ${field.label.toLowerCase()}`} className="mt-2 max-h-40 rounded-lg border border-violet-200 object-contain dark:border-white/10" />}
      {field.type === 'datetime' && <p className="mt-1 text-xs text-slate-500">In your local time.</p>}
      {field.help && <p id={helpId} className="mt-1 text-xs text-slate-500">{field.help}</p>}
      {error && <p id={errId} className="mt-1 text-xs font-medium text-rose-600 dark:text-rose-400">{error}</p>}
    </div>
  )
}
