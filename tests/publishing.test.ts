import test from 'node:test'
import assert from 'node:assert/strict'
import { submissionURL } from '../shared/publishing.ts'
import { checkPublishing } from '../scripts/check-publishing.ts'
import worker, { type Env } from '../worker/index.ts'

const origin = 'https://owner.github.io'
const site = origin + '/BEYOND-BORDERS/#create'
const url = 'https://inbox.owner.workers.dev'
const env: Env = {
  SITE_ORIGIN: origin,
  PRIVATE_REPO: 'owner/private-book',
  INVITATION_CODE: 'test-code',
  SUBMISSION_TOKEN: 'test-token',
  SUBMISSION_LIMIT: { limit: async () => ({ success: true }) },
}

test('the frontend and deploy check accept a Worker base or a full submit URL', () => {
  for (const value of [url, url + '/', url + '/submit', url + '/submit/', '  ' + url + '  ']) {
    assert.equal(submissionURL(value), url + '/submit')
  }
  for (const value of [
    undefined,
    '',
    'http://localhost:8787/submit',
    'http://example.org',
    'https://user:code@example.org',
    'https://YOUR-WORKER.workers.dev/submit',
    url + '/admin',
    url + '?token=example',
    url + '#test',
  ]) {
    assert.equal(submissionURL(value), '')
  }
  assert.equal(submissionURL('http://localhost:8787', true), 'http://localhost:8787/submit')
})
test('a live setup check verifies the Worker without sending a participant code or writing to GitHub', async (t) => {
  const github = t.mock.method(globalThis, 'fetch', async () => {
    throw Error('unexpected network request')
  })
  const methods: string[] = []
  const probe: typeof fetch = async (input, init) => {
    const req = new Request(input, init)
    methods.push(req.method)
    assert.equal(req.headers.get('Origin'), origin)
    assert.equal(req.headers.has('X-Invitation-Code'), false)
    assert.equal(req.body, null)
    return worker.fetch(req, env)
  }
  assert.equal(await checkPublishing(url, site, probe), url + '/submit')
  assert.deepEqual(methods, ['OPTIONS', 'POST'])
  assert.equal(github.mock.callCount(), 0)
})
test('deployment prevents missing URL, wrong site origin, missing secrets and invalid routes', async () => {
  const mock =
    (config: Env): typeof fetch =>
    async (input, init) =>
      worker.fetch(new Request(input, init), config)
  await assert.rejects(checkPublishing('', site, mock(env)), /VITE_SUBMIT_URL/)
  await assert.rejects(checkPublishing(url, 'https://different.example', mock(env)), /SITE_ORIGIN/)
  await assert.rejects(
    checkPublishing(url, site, mock({ ...env, SUBMISSION_TOKEN: '' })),
    /SUBMISSION_TOKEN/,
  )
  await assert.rejects(
    checkPublishing(url, site, mock({ ...env, PRIVATE_REPO: 'YOUR-OWNER/beyond-borders-submissions' })),
    /PRIVATE_REPO/,
  )
  await assert.rejects(
    checkPublishing(
      url,
      site,
      async () => new Response('OK', { headers: { 'access-control-allow-origin': origin } }),
    ),
    /does not allow/,
  )
})
