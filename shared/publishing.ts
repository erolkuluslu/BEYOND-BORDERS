// Only the public Worker address belongs in the Vite bundle.
export function submissionURL(raw: string | undefined, dev = false) {
  if (!raw?.trim()) return ''
  try {
    const url = new URL(raw.trim())
    const local = dev && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
    if (url.protocol !== 'https:' && !(local && url.protocol === 'http:')) return ''
    if (url.username || url.password || url.search || url.hash) return ''
    if (!['/', '/submit', '/submit/'].includes(url.pathname)) return ''
    if (url.hostname.includes('your-worker') || url.hostname === 'example.com') return ''
    return url.origin + '/submit'
  } catch {
    return ''
  }
}
