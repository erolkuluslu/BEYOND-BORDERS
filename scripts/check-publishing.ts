import { pathToFileURL } from 'node:url'
import { submissionURL } from '../shared/publishing.ts'

// No invitation code, story or media is sent. An empty code must be refused
// before the Worker can write anything. This also distinguishes a 503 setup
// error from an OPTIONS response, which alone cannot verify the bindings.
export async function checkPublishing(raw: string | undefined, site: string, request = fetch) {
  const endpoint = submissionURL(raw)
  if (!endpoint)
    throw Error('Set VITE_SUBMIT_URL to the HTTPS Worker URL ending in /submit, then rebuild the site.')
  const origin = new URL(site).origin
  if (!origin.startsWith('https://')) throw Error('The live website must use HTTPS.')
  const probe = async (method: 'OPTIONS' | 'POST') => {
    const response = await request(endpoint, {
      method,
      redirect: 'error',
      signal: AbortSignal.timeout(15000),
      headers:
        method === 'OPTIONS'
          ? {
              Origin: origin,
              'Access-Control-Request-Method': 'POST',
              'Access-Control-Request-Headers': 'x-invitation-code',
            }
          : { Origin: origin },
    })
    if (response.headers.get('access-control-allow-origin') !== origin)
      throw Error(
        'Check the Worker URL and set SITE_ORIGIN to ' + origin + ' without a path or trailing slash.',
      )
    return response
  }
  const options = await probe('OPTIONS')
  const permits = (header: string, value: string) =>
    options.headers
      .get(header)
      ?.toLowerCase()
      .split(',')
      .map((s) => s.trim())
      .includes(value)
  if (
    !options.ok ||
    !permits('access-control-allow-methods', 'post') ||
    !permits('access-control-allow-headers', 'x-invitation-code')
  )
    throw Error('The Worker does not allow browser submissions from this site.')
  const response = await probe('POST')
  if (response.status === 503)
    throw Error(
      'Configure PRIVATE_REPO, SUBMISSION_TOKEN, INVITATION_CODE and SUBMISSION_LIMIT on the Worker.',
    )
  if (response.status === 429) throw Error('The Worker is rate limited. Try again in one minute.')
  // A code-protected Worker refuses the empty probe by code, an open one by size. Neither writes.
  const { error } = (await response.json().catch(() => ({}))) as { error?: string }
  if (
    !(response.status === 403 && error === 'Please check the invitation code.') &&
    !(response.status === 413 && error?.startsWith('Missing upload size'))
  )
    throw Error('The address did not respond like the Beyond Borders Worker.')
  return endpoint
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const url = await checkPublishing(process.env.VITE_SUBMIT_URL, process.argv[2])
    console.log(url)
  } catch (error) {
    console.error((error as Error).message)
    process.exitCode = 1
  }
}
