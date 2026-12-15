import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, cpSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import worker, { type Env, validateSubmission } from '../worker/index.ts'
import { memorySchema } from '../shared/schema.ts'
import { verify } from '../scripts/collection.ts'

const env: Env = {
  SITE_ORIGIN: 'https://owner.github.io',
  PRIVATE_REPO: 'owner/test-inbox',
  SUBMISSION_TOKEN: 'test-secret',
  INVITATION_CODE: 'test-invite',
  SUBMISSION_LIMIT: { limit: async () => ({ success: true }) },
}
const page = { author: { name: 'Test' }, story: 'Synthetic test.', media: [] }
const draft = { kind: 'memory', memory: page }
const sha = 'a'.repeat(40)
const photoName = 'photo-01.webp'
const photo = { type: 'image', src: photoName }
const withPhoto = { ...draft, memory: { ...page, media: [photo] } }

async function request(data: unknown, file?: Blob) {
  const body = new FormData()
  body.set('submission', JSON.stringify(data))
  if (file) body.set(photoName, file, 'original-should-never-be-stored.png')
  const req = new Request('https://worker.test/submit', {
    method: 'POST',
    body,
    headers: { Origin: env.SITE_ORIGIN, 'X-Invitation-Code': env.INVITATION_CODE },
  })
  req.headers.set('Content-Length', String((await req.clone().arrayBuffer()).byteLength))
  return req
}

function mockInbox(isPrivate = true) {
  const calls: { path: string; body: string }[] = []
  async function github(url: string, init: RequestInit) {
    const prefix = 'https://api.github.com/repos/' + env.PRIVATE_REPO
    assert.ok(url.startsWith(prefix))
    assert.equal(new Headers(init.headers).get('Authorization'), 'Bearer ' + env.SUBMISSION_TOKEN)
    const path = url.slice(prefix.length)
    calls.push({ path, body: String(init.body) })
    return Response.json(
      path ? { sha } : { visibility: isPrivate ? 'private' : 'public', has_issues: true },
    )
  }
  return { calls, github }
}

test('a local draft check validates the code and content without contacting GitHub', async (t) => {
  const inbox = mockInbox()
  t.mock.method(globalThis, 'fetch', inbox.github)
  const check = async (data: unknown, code = env.INVITATION_CODE) =>
    validateSubmission(await request(data), code)
  assert.deepEqual(await check(draft, 'wrong'), {
    status: 403,
    error: 'Please check the invitation code.',
  })
  assert.ok('error' in (await check(draft, '')))
  // Temporary open mode skips only the code; content checks still apply.
  const open = async (data: unknown) => {
    const req = await request(data)
    req.headers.set('X-Invitation-Code', 'wrong')
    return validateSubmission(req, env.INVITATION_CODE, true)
  }
  assert.ok('input' in (await open(draft)))
  assert.ok('error' in (await open(withPhoto)))
  assert.ok('error' in (await check(withPhoto)))
  const result = await check(draft)
  assert.ok('input' in result && result.input.kind === 'memory')
  assert.equal(result.input.memory.story, page.story)
  assert.equal(inbox.calls.length, 0)
})

test('rejects invalid requests before contacting GitHub', async (t) => {
  const inbox = mockInbox()
  t.mock.method(globalThis, 'fetch', inbox.github)
  const send = async (req: Request, expected: number, config = env) =>
    assert.equal((await worker.fetch(req, config)).status, expected)
  const badOrigin = await request(draft)
  badOrigin.headers.set('Origin', 'https://other.example')
  await send(badOrigin, 403)
  await send(await request(draft), 403, { ...env, INVITATION_CODE: 'different' })
  await send(await request(draft), 429, {
    ...env,
    SUBMISSION_LIMIT: { limit: async () => ({ success: false }) },
  })
  const huge = await request(draft)
  huge.headers.set('Content-Length', '11600001')
  await send(huge, 413)
  await send(await request({ ...draft, consent: false }), 400)
  await send(await request({ ...draft, memory: { ...page, story: '<b>HTML</b>' } }), 400)
  await send(await request({ ...draft, memory: { ...page, approval: true } }), 400)
  await send(await request(withPhoto), 400)
  await send(await request(withPhoto, new Blob(['fake image'], { type: 'image/webp' })), 400)
  await send(await request(draft, new Blob(['unexpected'])), 400)
  await send(await request({ ...draft, memory: { ...page, media: [{ ...photo, src: '../a' }] } }), 400)
  assert.equal(inbox.calls.length, 0)
})

test('allows same-site preflight and never reports success if the publication issue failed', async (t) => {
  const preflight = new Request('https://worker.test/submit', {
    method: 'OPTIONS',
    headers: { Origin: env.SITE_ORIGIN },
  })
  const allowed = await worker.fetch(preflight, env)
  assert.equal(allowed.status, 204)
  assert.match(allowed.headers.get('Access-Control-Allow-Headers') ?? '', /X-Invitation-Code/)
  const inbox = mockInbox()
  t.mock.method(globalThis, 'fetch', (url: string, init: RequestInit) =>
    url.endsWith('/issues') ? new Response('test-secret', { status: 403 }) : inbox.github(url, init),
  )
  const result = await worker.fetch(await request(draft), env)
  assert.equal(result.status, 502)
  assert.equal(inbox.calls.at(-1)?.path, '/git/refs')
  assert.doesNotMatch(await result.text(), /test-secret/)
})

test('refuses to write into a public inbox and redacts service details', async (t) => {
  const inbox = mockInbox(false)
  t.mock.method(globalThis, 'fetch', inbox.github)
  const result = await worker.fetch(await request(draft), env)
  assert.equal(result.status, 502)
  assert.doesNotMatch(await result.text(), /test-secret|test-inbox/)
  assert.deepEqual(
    inbox.calls.map((call) => call.path),
    [''],
  )
})

test('stores a private snapshot and requests automatic publication of that exact commit', async (t) => {
  const inbox = mockInbox()
  t.mock.method(globalThis, 'fetch', inbox.github)
  const image =
    'UklGRloAAABXRUJQVlA4IE4AAADwAwCdASpAAEAAPpFIoEwlpCMiIggAsBIJaQDTyoAAEDuTwRbaZ3EAAP7u09//gN18W0y//3OB/3OB/3OB/G1DJheOmvIZc3w+KZAAAAA='
  const result = await worker.fetch(
    await request(withPhoto, new Blob([Buffer.from(image, 'base64')])),
    env,
  )
  assert.equal(result.status, 201)
  assert.equal(result.headers.get('Access-Control-Allow-Origin'), env.SITE_ORIGIN)
  const receipt = await result.json()
  assert.deepEqual(
    inbox.calls.map((call) => call.path),
    ['', '/git/blobs', '/git/trees', '/git/commits', '/git/refs', '/issues'],
  )
  const [, blob, tree, commit, ref, issue] = inbox.calls
  assert.deepEqual(JSON.parse(blob.body), { content: image, encoding: 'base64' })
  const [record, asset] = JSON.parse(tree.body).tree
  const memory = memorySchema.parse(JSON.parse(record.content))
  assert.deepEqual(receipt, { ok: true, publication: { id: memory.id, createdAt: memory.createdAt } })
  assert.equal(memory.story, page.story)
  assert.equal(record.path, memory.id + '/memory.json')
  assert.equal(asset.path, memory.id + '/' + photoName)
  assert.deepEqual(JSON.parse(commit.body).parents, [])
  assert.deepEqual(JSON.parse(ref.body), { ref: 'refs/heads/direct/' + memory.id, sha })
  assert.equal(JSON.parse(issue.body).title, 'Publish ' + memory.id + ' ' + sha)
  assert.doesNotMatch(tree.body, /consent|test-invite|test-secret|original-should/)

  // Replay private checkout and the approved copy in a disposable site.
  const cwd = mkdtempSync(join(tmpdir(), 'book-test-'))
  t.after(() => rmSync(cwd, { recursive: true, force: true }))
  const candidate = join(cwd, 'snapshot', memory.id)
  mkdirSync(candidate, { recursive: true })
  writeFileSync(join(candidate, 'memory.json'), record.content)
  writeFileSync(join(candidate, photoName), Buffer.from(JSON.parse(blob.body).content, 'base64'))
  const index = () => {
    execFileSync(process.execPath, [resolve('scripts/collection.ts'), 'index'], { cwd, stdio: 'pipe' })
    return JSON.parse(readFileSync(join(cwd, 'public/memories.json'), 'utf8'))
  }
  assert.deepEqual(index(), [])
  assert.deepEqual(verify(candidate), memory)
  cpSync(candidate, join(cwd, 'public/memories', memory.id), { recursive: true })
  assert.deepEqual(index(), [memory])
  writeFileSync(join(candidate, 'private.txt'), 'Do not publish')
  assert.throws(() => verify(candidate))
})

test('requests for changes never create publishable branches', async (t) => {
  const inbox = mockInbox()
  t.mock.method(globalThis, 'fetch', inbox.github)
  for (const kind of ['correction', 'removal']) {
    const req = await request({
      kind,
      id: 'memory-' + crypto.randomUUID(),
      message: 'Please remove the photo.',
    })
    assert.equal((await worker.fetch(req, env)).status, 201)
  }
  assert.deepEqual(
    inbox.calls.map((call) => call.path),
    ['', '/issues', '', '/issues'],
  )
})
test('friend cards and visits require a code and use the same automatic publication path', async (t) => {
  const inbox = mockInbox()
  t.mock.method(globalThis, 'fetch', inbox.github)
  const city = { name: 'Düsseldorf', country: 'Germany', lat: 51.23, lon: 6.78 }
  for (const fields of [{ city }, { trip: { destination: city } }]) {
    const payload = { kind: 'memory', memory: { author: page.author, ...fields } }
    const noCode = await request(payload)
    noCode.headers.delete('X-Invitation-Code')
    const count = inbox.calls.length
    assert.equal((await worker.fetch(noCode, env)).status, 403)
    assert.equal(inbox.calls.length, count)
    const result = await worker.fetch(await request(payload), env)
    assert.equal(result.status, 201)
    assert.equal(inbox.calls.at(-1)?.path, '/issues')
    assert.doesNotMatch(inbox.calls.at(-1)!.body, /sender confirmed|Düsseldorf|test-invite/)
    const tree = JSON.parse(inbox.calls[count + 1].body).tree
    assert.equal(tree.length, 1)
    const record = memorySchema.parse(JSON.parse(tree[0].content))
    assert.deepEqual(record.city ?? record.trip?.destination, city)
    assert.equal(record.story, undefined)
  }
})
