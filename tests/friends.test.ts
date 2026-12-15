import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { citySchema, memorySchema, submissionSchema } from '../shared/schema.ts'
import { cityKey, placesFor, fold, placeLine } from '../src/features/friends/places.ts'
const author = { name: 'Test' }
const city = { name: 'İstanbul', country: 'Türkiye', lat: 41.01, lon: 28.98 }
const record = { author, id: 'memory-001', createdAt: '2026-12-12' }
const destination = { name: 'Rome', country: 'Italy', lat: 41.9, lon: 12.5 }
test('offline places have valid names, country and coarse coordinates', () => {
  const cities = citySchema
    .array()
    .parse(JSON.parse(readFileSync('src/features/friends/cities.json', 'utf8')))
  assert.ok(cities.length > 400)
  assert.ok(cities.some((c) => cityKey(c) === cityKey(city)))
  assert.equal(fold('Düsseldorf'), 'dusseldorf')
  assert.equal(fold('İstanbul'), 'istanbul')
})
test('allows standalone city, portrait or visit without a story or consent flag', () => {
  const image = { src: 'photo-01.webp', type: 'image' }
  for (const fields of [
    { city },
    { hometown: city },
    { city: destination, hometown: city },
    { portrait: image.src, media: [image] },
    { trip: { destination, month: '2027-01' } },
    { story: 'Test message', city, portrait: image.src, media: [image] },
  ]) {
    submissionSchema.parse({ kind: 'memory', memory: { author, ...fields } })
    memorySchema.parse({ ...record, ...fields })
  }
})
test('rejects precise locations, invalid months, missing portraits and unused attachments', () => {
  for (const data of [
    {},
    { portrait: 'photo-01.webp' },
    { city: { ...city, lat: 99 } },
    { city: { ...city, lon: 21.123456 } },
    { city: { ...city, street: 'Private' } },
    { trip: { destination, month: '2026-13' } },
    { trip: { destination, note: '<script>' } },
    { city, media: [{ type: 'video', src: 'video.mp4' }] },
  ]) {
    assert.throws(() => memorySchema.parse({ ...record, ...data }))
  }
})
test('groups visits by destination and keeps flexible plans in month searches', () => {
  const list = ['2026-11', '2026-12', '2027-03', undefined].map((month, i) => ({
    ...record,
    id: 'memory-00' + i,
    author: { name: 'Reader ' + i },
    trip: { destination, month },
  }))
  const records = [...list, { ...record, city }]
  const places = placesFor(records, true, 'Rome', '', '2026-12')
  assert.equal(places.length, 1)
  assert.equal(places[0].people.length, 3)
  assert.equal(placesFor(records, true, '', '2027-03', '2026-12')[0].people.length, 2)
  assert.equal(placesFor(records, true, 'reader 1', '', '2026-12')[0].people.length, 1)
  assert.equal(placesFor(records, false, 'istanbul', '', '2026-12')[0].people.length, 1)
  assert.equal(placesFor(records, false, 'rome', '', '2026-12').length, 0)
})
test('describes where someone lives and where they are from', () => {
  assert.equal(
    placeLine({ author, city: destination, hometown: city }),
    'Rome, Italy · from İstanbul, Türkiye',
  )
  assert.equal(placeLine({ author, city, hometown: city }), 'İstanbul, Türkiye')
  assert.equal(placeLine({ author, hometown: city }), 'From İstanbul, Türkiye')
  assert.equal(placeLine({ author: { name: 'A', country: 'Italy' } }), 'Italy')
  assert.equal(placeLine({ author }), '')
})
