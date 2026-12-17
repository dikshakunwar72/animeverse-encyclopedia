/** Only allow same-site relative paths as a post-login destination. */
export function safeNext(value) {
  return value && value.startsWith('/') && !value.startsWith('//') ? value : '/me'
}
