// Exercise the hosted build without sending a page to the real Worker.
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'
import { submissionURL } from '../shared/publishing.ts'

const endpoint = submissionURL(process.env.VITE_SUBMIT_URL)
const open = !!endpoint && process.env.VITE_OPEN_UPLOADS === 'true'
const site = 'https://reader.test/BEYOND-BORDERS/'
const publication = { id: 'memory-00000000-0000-4000-8000-000000000001', createdAt: '2026-12-12' }
const browser = await chromium.launch()
try {
  const page = await browser.newPage({ serviceWorkers: 'block', reducedMotion: 'reduce' })
  const attempts = []
  await page.route('**/*', async (route) => {
    const req = route.request()
    if (req.url().startsWith(site) && req.method() === 'GET') {
      const file = new URL(req.url()).pathname.slice(new URL(site).pathname.length) || 'index.html'
      if (file === 'index.html' || /^assets\/[\w.-]+$/.test(file))
        return route.fulfill({ path: fileURLToPath(new URL('../dist/' + file, import.meta.url)) })
    }
    if (req.url() !== endpoint) return route.abort()
    const headers = {
      'Access-Control-Allow-Origin': new URL(site).origin,
      'Access-Control-Allow-Headers': 'Content-Type, X-Invitation-Code',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
    }
    if (req.method() === 'OPTIONS') return route.fulfill({ headers, status: 204 })
    if (req.method() !== 'POST') return route.abort()
    const code = req.headers()['x-invitation-code']
    attempts.push({ code, body: req.postData() })
    return open || code === 'test-only'
      ? route.fulfill({ headers, status: 201, json: { ok: true, publication } })
      : route.fulfill({ headers, status: 403, json: { error: 'Please check the invitation code.' } })
  })
  await page.goto(site + '#create')
  const story = page.locator('textarea[name="story"]')
  await page.getByLabel('Name or nickname').fill('Browser test')
  await story.fill('Draft retained after retry.')
  const preview = page.getByRole('button', { name: 'Preview my page' })
  await preview.click()
  const invitation = page.getByLabel('Invitation code')
  const publish = page.getByRole('button', { name: 'Publish now' })
  if (open) {
    assert.equal(await invitation.count(), 0)
  } else if (endpoint) {
    await invitation.fill('wrong-code')
    await publish.click()
    await page.getByText('Please check the invitation code.').waitFor()
  } else {
    await page.getByText('Publishing is unavailable', { exact: false }).waitFor()
    assert.equal(await invitation.count(), 0)
    assert.equal(await publish.count(), 0)
  }
  await page.getByText('Back to editing').click()
  assert.equal(await story.inputValue(), 'Draft retained after retry.')
  if (endpoint) {
    await preview.click()
    if (!open) await invitation.fill('test-only')
    await publish.click()
    await page.waitForURL(site + '#book/page/' + publication.id)
    assert.deepEqual(
      attempts.map((a) => a.code),
      open ? [''] : ['wrong-code', 'test-only'],
    )
    assert.match(attempts.at(-1).body, /Draft retained after retry/)
    assert.doesNotMatch(attempts.at(-1).body, /test-only/)
  } else assert.equal(attempts.length, 0)
  console.log(
    open
      ? 'Open publication without a code passed'
      : endpoint
        ? 'Mock publication retry passed'
        : 'Missing upload URL handled before submission',
  )
} finally {
  await browser.close()
}
