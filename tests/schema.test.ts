import assert from 'node:assert/strict'
import test from 'node:test'
import { memorySchema, submissionSchema, formatDates, programmeDates } from '../shared/schema.ts'
import { budget } from '../scripts/collection.ts'

const draft = { author: { name: 'Reader' }, story: 'A test message' }
const page = { ...draft, id: 'memory-001', createdAt: '2026-12-12' }
test('accepts a simple message and excludes private or unsafe fields', () => {
  assert.deepEqual(memorySchema.parse(page), page)
  for (const extra of [
    { consent: true },
    { author: { name: 'A', email: 'private' } },
    { story: '<script>' },
    { story: ' ' },
    { createdAt: '2026-02-29' },
    { id: '../test' },
    { story: 'x'.repeat(2001) },
  ]) {
    assert.equal(memorySchema.safeParse({ ...page, ...extra }).success, false)
  }
  assert.equal(submissionSchema.safeParse({ kind: 'memory', memory: page }).success, false)
  assert.ok(submissionSchema.safeParse({ kind: 'memory', memory: draft }).success)
})
test('accepts an optional date range and formats it for the page', () => {
  assert.deepEqual(memorySchema.parse({ ...page, dates: programmeDates }).dates, programmeDates)
  for (const dates of [
    { from: '2026-12-09', to: '2026-11-30' },
    { from: '2026-02-30', to: '2026-03-01' },
    { from: '2026-11-30' },
    { from: '2026-11-30', to: '2026-12-09', note: 'x' },
  ])
    assert.equal(memorySchema.safeParse({ ...page, dates }).success, false)
  assert.equal(formatDates(programmeDates), '30 November – 9 December 2026')
  assert.equal(formatDates({ from: '2026-12-01', to: '2026-12-09' }), '1 – 9 December 2026')
  assert.equal(
    formatDates({ from: '2026-12-30', to: '2027-01-02' }),
    '30 December 2026 – 2 January 2027',
  )
  assert.equal(formatDates({ from: '2026-12-05', to: '2026-12-05' }), '5 December 2026')
})
test('allows one named Spotify track and removes sharing parameters', () => {
  const spotifyUrl = 'https://open.spotify.com/track/' + 'A'.repeat(22)
  const song = { title: 'Test title', artist: 'Test artist', spotifyUrl: spotifyUrl + '?si=abc' }
  assert.equal(memorySchema.parse({ ...page, song }).song?.spotifyUrl, spotifyUrl)
  for (const url of [
    'javascript:alert(1)',
    spotifyUrl.replace('track', 'playlist'),
    spotifyUrl.replace('.com', '.com.example'),
  ]) {
    assert.throws(() => memorySchema.parse({ ...page, song: { ...song, spotifyUrl: url } }))
  }
})
test('media paths enforce the per-page counts', () => {
  const media = [1, 2, 3].map((i) => ({ type: 'image', src: 'photo-0' + i + '.webp' }))
  const video = { type: 'video', src: 'video.mp4' }
  memorySchema.parse({ ...page, media: [...media, video] })
  for (const files of [
    [video, video],
    [media[0], media[0]],
    [...media, { type: 'image', src: 'photo-04.webp' }],
    [{ type: 'image', src: 'photo-01Xwebp' }],
    [{ type: 'video', src: '../video.mp4' }],
  ]) {
    assert.throws(() => memorySchema.parse({ ...page, media: files }))
  }
})
test('the site must stay below 750 MB', () => {
  budget(749999999)
  assert.throws(() => budget(750000000))
})

import { spotifyLinks } from '../shared/playlists.ts'
test('playlist invitations must be current and associated with Spotify', () => {
  const id = 'A'.repeat(22)
  const url = 'https://open.spotify.com/playlist/' + id
  const item = { url, title: 'Test', description: 'Playlist test', invite: url + '?pt=sample' }
  assert.equal(spotifyLinks(item).invite, item.invite)
  assert.equal(spotifyLinks({ ...item, expires: '2000-01-01' }).invite, undefined)
  assert.equal(
    spotifyLinks({ ...item, invite: item.invite.replace(id, 'B'.repeat(22)) }).invite,
    undefined,
  )
  assert.equal(
    spotifyLinks({ ...item, invite: 'https://spotify.link.example.org/hi' }).invite,
    undefined,
  )
  assert.equal(spotifyLinks({ ...item, url: 'REPLACE_PLAYLIST_URL' }).id, undefined)
})
