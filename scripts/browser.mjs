// Run against the generated static site, including the local StPageFlip bundle.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
const browser = await chromium.launch()
const url = new URL('../dist/index.html', import.meta.url).href
async function checkContributionMode(page) {
  if (await page.locator('meta[name="offline-book"]').count()) {
    await page.getByLabel('Invitation code').waitFor()
  } else {
    await page.getByText('This archive is read-only.', { exact: false }).first().waitFor()
    assert.equal(await page.getByRole('button', { name: 'Publish now' }).count(), 0)
  }
}
try {
  for (const width of [1440, 390]) {
    const mobile = width === 390
    const page = await browser.newPage({ viewport: { width, height: 820 }, hasTouch: mobile })
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    await page.route('https://**/*', (r) => r.abort())
    await page.goto(url)
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
    await page.getByRole('button', { name: 'Enlarge our Düsseldorf group photo' }).click()
    const photo = page.getByRole('dialog', { name: 'Our group in Düsseldorf' })
    await photo.locator('img').evaluate((image) => image.decode())
    await photo.getByRole('button', { name: 'Close photograph' }).click()
    await page.getByRole('main').getByRole('link', { name: 'Our Memory Book', exact: true }).click()
    await page.locator('.stf__block').waitFor({ timeout: 5000 })
    const next = page.getByRole('button', { name: 'Next page' })
    if (mobile) {
      const session = await page.context().newCDPSession(page)
      for (const [type, x] of [
        ['touchStart', 303],
        ['touchMove', 162],
        ['touchEnd', 0],
      ]) {
        await session.send('Input.dispatchTouchEvent', { type, touchPoints: x ? [{ x, y: 330 }] : [] })
      }
    } else await next.click()
    await page.waitForFunction(() =>
      document.querySelector('.controls span').textContent.startsWith('' + (innerWidth < 761 ? 2 : 3)),
    )
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.locator('.binding .plain').waitFor()
    await page.getByRole('combobox').selectOption({ index: 0 })
    await page.getByRole('button', { name: 'Next page' }).click()
    assert.equal(await page.locator('.plain .leaf:not([inert])').count(), mobile ? 1 : 2)
    if (!mobile) await page.getByRole('button', { name: 'Previous page' }).click()
    await page.getByRole('button', { name: 'Enlarge our Düsseldorf group photo' }).click()
    await photo.locator('img').evaluate((image) => image.decode())
    await photo.getByRole('button', { name: 'Close photograph' }).click()
    await page.goto(url + '#create')
    await page.getByLabel('Name or nickname').fill('Layout test')
    await page.getByLabel('Your memory', { exact: true }).fill('Preview test.')
    await page.getByRole('button', { name: 'Preview my page' }).click()
    await page.locator('aside').getByText('Preview test.').waitFor()
    assert.equal(await page.getByRole('checkbox').count(), 0)
    await checkContributionMode(page)
    await page.getByText('Back to editing').click()
    assert.equal(await page.getByLabel('Name or nickname').inputValue(), 'Layout test')
    await page.goto(url + '#book/friends')
    await page.getByRole('region', { name: 'City map' }).waitFor()
    await page.getByRole('link', { name: 'Planned visits' }).click()
    await page.getByRole('link', { name: 'Plan a visit' }).first().click()
    await page.getByLabel('Destination', { exact: true }).fill('istanbul')
    await page.getByRole('button', { name: 'İstanbul, Türkiye', exact: true }).click()
    await page.locator('aside').getByText('İstanbul, Türkiye').waitFor()
    await checkContributionMode(page)
    await page.goto(url + '#soundtrack')
    await page.getByRole('heading', { name: 'Across Borders' }).waitFor()
    assert.equal(await page.getByRole('article').count(), 3)
    assert.deepEqual(errors, [])
    console.log('Passed at ' + width + 'px')
    await page.close()
  }
} finally {
  await browser.close()
}
