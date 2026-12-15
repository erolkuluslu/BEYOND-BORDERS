import { Buffer } from 'node:buffer'
import { createHash, timingSafeEqual } from 'node:crypto'
import { memorySchema, submissionSchema, type Memory } from '../shared/schema.ts'
import { validateMedia, photoLimit, videoLimit } from '../shared/media.ts'

export interface Env {
  SITE_ORIGIN: string
  PRIVATE_REPO: string
  SUBMISSION_TOKEN: string
  INVITATION_CODE: string
  // Temporary: "true" accepts submissions without the invitation code.
  OPEN_UPLOADS?: string
  SUBMISSION_LIMIT: { limit(input: { key: string }): Promise<{ success: boolean }> }
}

const digest = (text: string) => createHash('sha256').update(text).digest()
const maxBody = 3 * photoLimit + videoLimit + 100_000 // Allow space for JSON and multipart headers.

async function parseSubmission(request: Request) {
  const form = await request.formData()
  const json = form.get('submission')
  if (typeof json !== 'string' || json.length > 32_000) throw Error()
  const draft = submissionSchema.parse(JSON.parse(json))
  const files = new Map<string, Uint8Array>()
  const media = draft.kind === 'memory' ? (draft.memory.media ?? []) : []
  if (Array.from(form.keys()).length !== 1 + media.length) throw Error()
  for (const { type, src } of media) {
    const file = form.get(src)
    if (!file || typeof file === 'string' || files.has(src)) throw Error()
    if (file.size > (type === 'image' ? photoLimit : videoLimit)) throw Error()
    const bytes = new Uint8Array(await file.arrayBuffer())
    validateMedia(bytes, type)
    files.set(src, bytes)
  }
  if (draft.kind !== 'memory') return draft
  const memory = memorySchema.parse({
    ...draft.memory,
    id: 'memory-' + crypto.randomUUID(),
    createdAt: new Date().toISOString().slice(0, 10),
  })
  return { kind: 'memory' as const, memory, files }
}

// Local checks stop here. Only the deployed Worker can deliver a submission.
export async function validateSubmission(request: Request, code: string, open = false) {
  const invalid = (status: number, error: string) => ({ status, error })
  if (!code) return invalid(503, 'Set the local invitation code before testing.')
  if (!open && !timingSafeEqual(digest(request.headers.get('X-Invitation-Code') || ''), digest(code)))
    return invalid(403, 'Please check the invitation code.')
  const size = Number(request.headers.get('Content-Length'))
  if (!Number.isSafeInteger(size) || size <= 0 || size > maxBody)
    return invalid(413, 'Missing upload size or upload too large. Check your files.')
  if (!request.headers.get('Content-Type')?.toLowerCase().startsWith('multipart/form-data;'))
    return invalid(415, 'Please use the page form.')
  const input = await parseSubmission(request).catch(() => null)
  if (!input) return invalid(400, 'Please check your text and media formats.')
  return { input }
}

function github(env: Env) {
  return async function api<T>(path: string, data?: unknown): Promise<T> {
    const response = await fetch('https://api.github.com/repos/' + env.PRIVATE_REPO + path, {
      method: data ? 'POST' : 'GET',
      // Workers reject redirect: 'error'. With 'manual', a redirect is not ok and fails below.
      redirect: 'manual',
      headers: {
        'User-Agent': 'Beyond-Borders-Inbox',
        'Content-Type': 'application/json',
        Authorization: 'Bearer ' + env.SUBMISSION_TOKEN,
      },
      body: data ? JSON.stringify(data) : undefined,
    })
    if (!response.ok)
      throw Error(
        'GitHub ' +
          response.status +
          ' on ' +
          (path || '/') +
          ': ' +
          (await response.text()).slice(0, 300),
      )
    return response.json() as Promise<T>
  }
}

// A root commit on a unique branch cannot overwrite another submission or
// accidentally include another contributor's files. Discard client filenames.
async function snapshot(api: ReturnType<typeof github>, memory: Memory, files: Map<string, Uint8Array>) {
  type ObjectId = { sha: string }
  const blob = { mode: '100644', type: 'blob' }
  const tree: Array<typeof blob & { path: string; sha?: string; content?: string }> = [
    { ...blob, path: memory.id + '/memory.json', content: JSON.stringify(memory, null, 2) + '\n' },
  ]
  for (const [name, bytes] of files) {
    const { sha } = await api<ObjectId>('/git/blobs', {
      content: Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).toString('base64'),
      encoding: 'base64',
    })
    tree.push({ ...blob, path: memory.id + '/' + name, sha })
  }
  const root = await api<ObjectId>('/git/trees', { tree })
  const { sha } = await api<ObjectId>('/git/commits', {
    tree: root.sha,
    message: 'Publish ' + memory.id,
    parents: [],
  })
  await api('/git/refs', { ref: 'refs/heads/direct/' + memory.id, sha })
  return sha
}

async function submit(env: Env, submission: Awaited<ReturnType<typeof parseSubmission>>) {
  const api = github(env)
  // Fail closed on a configuration mistake or a repository visibility change.
  const repo = await api<{ visibility: string; has_issues: boolean }>('')
  if (repo.visibility !== 'private' || !repo.has_issues) throw Error('Private inbox unavailable')

  if (submission.kind !== 'memory') {
    await api('/issues', {
      title: 'Private ' + submission.kind + ' request for ' + submission.id,
      body:
        'Verify with the contributor before editing the book.\n\n    ' +
        JSON.stringify(submission.message).replaceAll('@', '\\u0040'),
    })
    return
  }
  const { memory, files } = submission
  const sha = await snapshot(api, memory, files)
  const link = 'https://github.com/' + env.PRIVATE_REPO + '/tree/' + sha + '/' + memory.id
  await api('/issues', {
    title: 'Publish ' + memory.id + ' ' + sha,
    body:
      '[View the submitted page](' +
      link +
      '). The invitation code was accepted. Publication runs automatically after validation.',
  })
  return { id: memory.id, createdAt: memory.createdAt }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (!env.SITE_ORIGIN || request.headers.get('Origin') !== env.SITE_ORIGIN)
      return new Response(null, { status: 403 })
    const headers = {
      'Access-Control-Allow-Origin': env.SITE_ORIGIN,
      'Access-Control-Allow-Headers': 'Content-Type, X-Invitation-Code',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Cache-Control': 'no-store',
      Vary: 'Origin',
    }
    const fail = (status: number, error: string) => Response.json({ error }, { status, headers })
    if (new URL(request.url).pathname !== '/submit') return fail(404, 'Unknown address.')
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers })
    if (request.method !== 'POST') return fail(405, 'Use the submission form.')
    if (
      !env.SUBMISSION_TOKEN ||
      !env.INVITATION_CODE ||
      !env.SUBMISSION_LIMIT ||
      !/^[\w-]+\/[\w.-]+$/.test(env.PRIVATE_REPO) ||
      env.PRIVATE_REPO.includes('YOUR-OWNER')
    )
      return fail(503, 'The inbox is not configured yet.')

    try {
      const key = request.headers.get('CF-Connecting-IP') || 'local'
      if (!(await env.SUBMISSION_LIMIT.limit({ key })).success)
        return fail(429, 'Please wait a minute and try again.')
      const result = await validateSubmission(request, env.INVITATION_CODE, env.OPEN_UPLOADS === 'true')
      if ('error' in result) return fail(result.status, result.error)
      const { input } = result
      const publication = await submit(env, input)
      return Response.json({ ok: true, publication }, { status: 201, headers })
    } catch (error) {
      // Visible only in the Cloudflare dashboard or `wrangler tail`.
      console.error('Submission failed:', error instanceof Error ? error.message : error)
      return fail(
        502,
        'We could not confirm delivery. Please check with the organiser before trying again.',
      )
    }
  },
}
