import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import FieldInput from '../../components/dashboard/FieldInput'
import { FormError } from '../../components/auth/Field'
import ConfirmDialog from '../../components/ui/ConfirmDialog'
import Pagination from '../../components/ui/Pagination'
import { EmptyState, ErrorState } from '../../components/ui/States'
import { dashInput, dashSelect, pill } from '../../config/dashboard'
import { useApi } from '../../hooks/useApi'
import { useDashboard } from '../../hooks/useDashboard'
import api from '../../lib/api'
import { dateTime } from '../../lib/dates'
import { errorMessage, parseErrors } from '../../lib/errors'
import { toast } from '../../store/toastStore'

/* -------------------------------------------------------------- index */

export function ContentIndexPage() {
  const dash = useDashboard()
  const groups = dash.resources.reduce((acc, r) => ({ ...acc, [r.group]: [...(acc[r.group] || []), r] }), {})
  return (
    <div className="space-y-6">
      <p className="max-w-3xl text-sm text-slate-600 dark:text-slate-400">
        Add and correct catalog records, curated character data, awards and homepage picks. Every change is recorded in
        the activity log. Curated entries must cite a source.
      </p>
      {Object.entries(groups).map(([group, items]) => (
        <section key={group} aria-labelledby={`g-${group}`}>
          <h2 id={`g-${group}`} className="mb-2 text-xs font-semibold tracking-widest text-slate-500 uppercase">{group}</h2>
          <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {items.map((r) => (
              <li key={r.key}>
                <Link to={`/dashboard/content/${r.key}`} className="card flex items-center justify-between p-4 transition hover:border-violet-400">
                  <span className="font-semibold">{r.label}</span>
                  <span className="text-xs text-slate-500">{r.perms.add ? 'View · add · edit' : r.perms.change ? 'View · edit' : 'View only'}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}

/* -------------------------------------------------------------- list */

function cell(row, name, fields) {
  const f = fields[name]
  const v = row[name]
  if (f?.type === 'fk') return row._labels[name] || '—'
  if (f?.type === 'boolean' || typeof v === 'boolean') return v ? 'Yes' : 'No'
  if (f?.type === 'choice') return f.choices.find(([k]) => k === v)?.[1] || (v || '—')
  if (f?.type === 'datetime') return v ? dateTime(v) : '—'
  if (v === null || v === undefined || v === '') return '—'
  return String(v)
}

export function ContentListPage() {
  const { key } = useParams()
  const [params, setParams] = useSearchParams()
  const page = Number(params.get('page') || 1)
  const schema = useApi(`/dashboard/content/${key}/schema/`)
  const query = Object.fromEntries(params.entries())
  const list = useApi(`/dashboard/content/${key}/`, { ...query, page })
  const [q, setQ] = useState(params.get('q') || '')
  const set = (patch) => setParams((p) => { const n = new URLSearchParams(p); Object.entries(patch).forEach(([k, v]) => (v ? n.set(k, v) : n.delete(k))); return n })

  if (schema.error) return <ErrorState message={schema.error} onRetry={schema.reload} />
  if (!schema.data) return <div className="skeleton h-96" aria-busy="true" />
  const s = schema.data
  const fields = Object.fromEntries(s.fields.map((f) => [f.name, f]))
  const columnLabel = (c) => fields[c]?.label || c.replace(/_/g, ' ').replace(/^./, (x) => x.toUpperCase())
  const fkFilters = s.filters.filter((f) => f.resource && params.get(f.name))
  const firstRow = list.data?.results[0]

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Link to="/dashboard/content" className="text-sm font-semibold text-violet-700 hover:underline dark:text-violet-300">← All content</Link>
          <h2 className="font-display mt-1 text-2xl font-bold">{s.label}</h2>
        </div>
        {s.perms.add && <Link to={`/dashboard/content/${key}/new${fkFilters.length ? `?${fkFilters.map((f) => `${f.name}=${params.get(f.name)}`).join('&')}` : ''}`} className="btn-primary !py-2">New {s.singular.toLowerCase()}</Link>}
      </div>
      {s.note && <p className="max-w-3xl rounded-xl bg-violet-50 px-4 py-3 text-sm text-slate-700 dark:bg-white/5 dark:text-slate-300">{s.note}</p>}

      <div className="flex flex-wrap items-end gap-3">
        <form role="search" onSubmit={(e) => { e.preventDefault(); set({ q: q.trim(), page: '' }) }} className="flex gap-2">
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Search ${s.label.toLowerCase()}…`}
            aria-label={`Search ${s.label}`} className={`${dashInput} w-64`} />
          <button type="submit" className="btn-ghost !px-4 !py-2 text-sm">Search</button>
        </form>
        {s.filters.filter((f) => f.choices).map((f) => (
          <label key={f.name} className="text-xs font-semibold">
            {f.label}
            <select value={params.get(f.name) || ''} onChange={(e) => set({ [f.name]: e.target.value, page: '' })} className={`${dashSelect} mt-1 block`}>
              <option value="">Any</option>
              {f.choices.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select>
          </label>
        ))}
        {fkFilters.map((f) => (
          <span key={f.name} className={`${pill} bg-violet-100 py-1 text-violet-800 dark:bg-white/10 dark:text-violet-200`}>
            {f.label}: {firstRow?._labels?.[f.name] || `#${params.get(f.name)}`}
            <button type="button" onClick={() => set({ [f.name]: '', page: '' })} aria-label={`Clear ${f.label} filter`} className="ml-1">✕</button>
          </span>
        ))}
      </div>

      {list.error && <ErrorState message={list.error} onRetry={list.reload} />}
      {!list.data && !list.error && <div className="skeleton h-72" aria-busy="true" />}
      {list.data && (list.data.results.length ? (
        <>
          <p className="text-sm text-slate-600 dark:text-slate-400" aria-live="polite">{list.data.count} {list.data.count === 1 ? 'record' : 'records'}</p>
          <div className="card overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-violet-100 text-left text-xs text-slate-500 dark:border-white/10">
                  {s.columns.map((c) => <th key={c} scope="col" className="px-4 py-3 font-semibold">{columnLabel(c)}</th>)}
                  <th scope="col" className="px-4 py-3 font-semibold"><span className="sr-only">Links</span></th>
                </tr>
              </thead>
              <tbody>
                {list.data.results.map((row) => (
                  <tr key={row.id} className="border-b border-violet-50 last:border-0 hover:bg-violet-50/60 dark:border-white/5 dark:hover:bg-white/5">
                    {s.columns.map((c, i) => (
                      <td key={c} className={`px-4 py-2.5 ${i === 0 ? 'font-medium' : 'text-slate-600 dark:text-slate-300'} max-w-xs truncate`}>
                        {i === 0
                          ? <Link to={`/dashboard/content/${key}/${row.id}`} className="hover:underline">{cell(row, c, fields)}</Link>
                          : cell(row, c, fields)}
                      </td>
                    ))}
                    <td className="px-4 py-2.5 text-right whitespace-nowrap">
                      {row.synced && <span className={`${pill} mr-2 bg-sky-100 text-sky-800 dark:bg-sky-500/15 dark:text-sky-300`} title="Imported from AniList">AniList</span>}
                      {row.public_url && <Link to={row.public_url} className="text-xs font-semibold text-violet-700 hover:underline dark:text-violet-300">View on site</Link>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination page={page} totalPages={list.data.total_pages} onChange={(p) => set({ page: String(p) })} />
        </>
      ) : <EmptyState title="No records found">{params.toString() ? 'Try clearing the search or filters.' : 'Nothing has been added yet.'}</EmptyState>)}
    </div>
  )
}

/* -------------------------------------------------------------- editor */

const RELATED_LISTS = {
  characters: [['cast', 'Appearances'], ['voice-roles', 'Voice roles'], ['relationships', 'Relationships', 'from_character'],
    ['abilities', 'Abilities'], ['facts', 'Trivia & facts'], ['quotes', 'Quotes']],
  anime: [['cast', 'Cast'], ['voice-roles', 'Voice roles']],
  'award-editions': [['award-categories', 'Categories', 'edition']],
  'award-categories': [['award-nominations', 'Nominees', 'category']],
}
const FILTER_FIELD = { characters: 'character', anime: 'anime' }

function initialForm(fields, record, params) {
  const values = {}
  const labels = {}
  for (const f of fields) {
    if (record) {
      values[f.name] = record[f.name]
      if (f.type === 'fk' || f.type === 'm2m') labels[f.name] = record._labels[f.name]
    } else if (f.default !== undefined) values[f.name] = f.default
    else if (f.type === 'boolean') values[f.name] = false
    else if (f.type === 'm2m' || f.type === 'list') values[f.name] = []
    else if (f.type === 'fk' && params.get(f.name)) values[f.name] = Number(params.get(f.name))
    else values[f.name] = f.type === 'choice' && f.required && !f.allow_blank ? f.choices[0]?.[0] ?? '' : f.type === 'string' || f.type === 'text' || f.type === 'url' || f.type === 'slug' || f.type === 'choice' ? '' : null
  }
  return { values, labels }
}

function Editor({ resKey, schema, record, onSaved }) {
  const navigate = useNavigate()
  const dash = useDashboard()
  const [params] = useSearchParams()
  const [{ values, labels }, setForm] = useState(() => initialForm(schema.fields, record, params))
  const [errors, setErrors] = useState({ message: '', fields: {} })
  const [busy, setBusy] = useState(false)
  const [confirm, setConfirm] = useState(null)
  const [refreshing, setRefreshing] = useState(false)
  const isNew = !record
  const canSave = isNew ? schema.perms.add : schema.perms.change

  // Prefilled foreign keys (e.g. "new ability for this character") need their labels.
  useEffect(() => {
    if (!isNew) return
    schema.fields.filter((f) => f.type === 'fk' && params.get(f.name)).forEach((f) => {
      api.get(`/dashboard/content/${f.resource}/${params.get(f.name)}/`)
        .then(({ data }) => setForm((s) => ({ ...s, labels: { ...s.labels, [f.name]: data._title } }))).catch(() => {})
    })
  }, [isNew, schema.fields, params])

  const change = (name, v, l) => setForm((s) => ({ values: { ...s.values, [name]: v }, labels: l === undefined ? s.labels : { ...s.labels, [name]: l } }))

  const save = async (e) => {
    e.preventDefault()
    setBusy(true)
    setErrors({ message: '', fields: {} })
    try {
      // New records: leave out empty values so the database defaults apply.
      const body = isNew ? Object.fromEntries(Object.entries(values).filter(([, v]) => v !== null)) : values
      const { data } = isNew
        ? await api.post(`/dashboard/content/${resKey}/`, body)
        : await api.patch(`/dashboard/content/${resKey}/${record.id}/`, values)
      toast.success(isNew ? `${schema.singular} added.` : 'Changes saved.')
      if (isNew) navigate(`/dashboard/content/${resKey}/${data.id}`, { replace: true })
      else onSaved(data)
    } catch (err) {
      const parsed = parseErrors(err, 'Could not save.')
      setErrors({ ...parsed, message: parsed.message || (Object.keys(parsed.fields).length ? 'Please fix the highlighted fields.' : '') })
    } finally {
      setBusy(false)
    }
  }

  const askDelete = async () => {
    try {
      const { data } = await api.get(`/dashboard/content/${resKey}/${record.id}/`, { params: { impact: 1 } })
      setConfirm({ impact: data._impact || [] })
    } catch (err) {
      toast.error(errorMessage(err, 'Could not check what would be removed.'))
    }
  }
  const remove = async () => {
    setBusy(true)
    try {
      await api.delete(`/dashboard/content/${resKey}/${record.id}/`)
      toast.success(`${schema.singular} deleted.`)
      navigate(`/dashboard/content/${resKey}`, { replace: true })
    } catch (err) {
      toast.error(errorMessage(err, 'Could not delete.'))
      setBusy(false)
    }
  }
  const refresh = async () => {
    setRefreshing(true)
    try {
      const { data } = await api.post(`/dashboard/sync/refresh/${record.slug}/`)
      toast.success(`Refreshed from AniList (${data.items_updated + data.items_created} rating updated).`)
    } catch (err) {
      toast.error(errorMessage(err, 'AniList could not be reached. Try again later.'))
    } finally {
      setRefreshing(false)
    }
  }

  const related = !isNew ? RELATED_LISTS[resKey]?.filter(([k]) => dash.resources.some((r) => r.key === k)) : null

  return (
    <>
    <form onSubmit={save} noValidate className="space-y-5">
      {record?.synced && (
        <p className="rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-sm text-sky-900 dark:border-sky-500/20 dark:bg-sky-500/10 dark:text-sky-200">
          {schema.synced_note}
        </p>
      )}
      {schema.note && <p className="rounded-xl bg-violet-50 px-4 py-3 text-sm text-slate-700 dark:bg-white/5 dark:text-slate-300">{schema.note}</p>}
      <FormError message={errors.message} />
      <fieldset disabled={!canSave} className="card grid gap-5 p-6 sm:grid-cols-2">
        <legend className="sr-only">{schema.singular} details</legend>
        {schema.fields.map((f) => (
          <FieldInput key={f.name} field={f} value={values[f.name]} label={labels[f.name]} error={errors.fields[f.name]}
            onChange={(v, l) => change(f.name, v, l)} />
        ))}
      </fieldset>
      <div className="flex flex-wrap items-center gap-3">
        {canSave && <button type="submit" disabled={busy} className="btn-primary">{busy ? 'Saving…' : isNew ? `Add ${schema.singular.toLowerCase()}` : 'Save changes'}</button>}
        {!canSave && <p className="text-sm text-slate-600 dark:text-slate-400">Your role can view this record but not change it.</p>}
        {!isNew && record.public_url && <Link to={record.public_url} className="btn-ghost">View on site</Link>}
        {!isNew && resKey === 'anime' && record.synced && dash.can.refresh_titles && (
          <button type="button" onClick={refresh} disabled={refreshing} className="btn-ghost">{refreshing ? 'Refreshing…' : 'Refresh rating & schedule from AniList'}</button>
        )}
        {!isNew && schema.perms.delete && (
          <button type="button" onClick={askDelete} disabled={busy} className="ml-auto rounded-full px-4 py-2 text-sm font-semibold text-rose-700 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-500/10">Delete…</button>
        )}
      </div>

      {related?.length > 0 && (
        <section aria-labelledby="related-h" className="card p-5">
          <h3 id="related-h" className="font-semibold">Related records</h3>
          <ul className="mt-2 flex flex-wrap gap-2">
            {related.map(([k, label, param]) => (
              <li key={k}>
                <Link to={`/dashboard/content/${k}?${param || FILTER_FIELD[resKey]}=${record.id}`} className="btn-ghost !px-4 !py-1.5 text-sm">{label}</Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </form>

      <ConfirmDialog open={Boolean(confirm)} title={`Delete “${record?._title}”?`} confirmLabel="Delete permanently" danger busy={busy}
        onCancel={() => setConfirm(null)} onConfirm={remove}>
        <p>This cannot be undone.</p>
        {confirm?.impact.length > 0 && (
          <>
            <p className="mt-2">These linked records are deleted with it:</p>
            <ul className="mt-1 list-disc pl-5">
              {confirm.impact.map((i) => <li key={i.label}>{i.count} {i.label}</li>)}
            </ul>
          </>
        )}
      </ConfirmDialog>
    </>
  )
}

export function ContentEditPage() {
  const { key, id } = useParams()
  const isNew = id === 'new'
  const schema = useApi(`/dashboard/content/${key}/schema/`)
  const record = useApi(isNew ? null : `/dashboard/content/${key}/${id}/`)
  const [saved, setSaved] = useState(null)
  const current = saved?.id === Number(id) ? saved : record.data

  if (schema.error || record.error) return <ErrorState message={schema.error || record.error} onRetry={() => { schema.reload(); record.reload() }} />
  if (!schema.data || (!isNew && !current)) return <div className="skeleton h-96" aria-busy="true" />
  return (
    <div className="space-y-4">
      <div>
        <Link to={`/dashboard/content/${key}`} className="text-sm font-semibold text-violet-700 hover:underline dark:text-violet-300">← {schema.data.label}</Link>
        <h2 className="font-display mt-1 text-2xl font-bold">{isNew ? `New ${schema.data.singular.toLowerCase()}` : current._title}</h2>
      </div>
      <Editor key={`${key}-${id}-${current?.id ?? 'new'}-${saved ? 's' : ''}`} resKey={key} schema={schema.data} record={isNew ? null : current} onSaved={setSaved} />
    </div>
  )
}
