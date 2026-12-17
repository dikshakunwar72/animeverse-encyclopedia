/** Turn a DRF error response into { field: message } plus a general message. */
export function parseErrors(err, fallback = 'Something went wrong. Please try again.') {
  const status = err?.response?.status
  const data = err?.response?.data
  if (!err?.response) return { message: 'Could not reach the ANIMEVERSE API.', fields: {} }
  if (status === 429) return { message: 'Too many attempts. Please wait a minute and try again.', fields: {} }
  const fields = {}
  let message = ''
  if (data && typeof data === 'object' && !Array.isArray(data)) {
    for (const [key, value] of Object.entries(data)) {
      const text = Array.isArray(value) ? value.join(' ') : typeof value === 'string' ? value : ''
      if (key === 'detail' || key === 'non_field_errors') message = text
      else if (text) fields[key] = text
    }
  } else if (Array.isArray(data)) {
    message = data.join(' ')
  }
  return { message: message || (Object.keys(fields).length ? '' : fallback), fields }
}

export const errorMessage = (err, fallback) => {
  const { message, fields } = parseErrors(err, fallback)
  return message || Object.values(fields)[0] || fallback
}
