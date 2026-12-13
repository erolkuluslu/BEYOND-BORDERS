import test from 'node:test'
import assert from 'node:assert/strict'
import { validateMedia } from '../shared/media.ts'

// Synthetic 64×64 red WebP and one-second, one-frame 4×4 H.264 MP4.
// Generated with cwebp and ffmpeg's color source, respectively.
const photo = Buffer.from(
  'UklGRloAAABXRUJQVlA4IE4AAADwAwCdASpAAEAAPpFIoEwlpCMiIggAsBIJaQDTyoAAEDuTwRbaZ3EAAP7u09//gN18W0y//3OB/3OB/3OB/G1DJheOmvIZc3w+KZAAAAA=',
  'base64',
)
const clip = Buffer.from(
  'AAAAIGZ0eXBpc29tAAACAGlzb21pc28yYXZjMW1wNDEAAAAIZnJlZQAAAB9tZGF0AAAAE2WIhDoRigACMXHAAEPKOAAIBeAAAAMPbW9vdgAAAGxtdmhkAAAAAAAAAAAAAAAAAAAD6AAAA+gAAQAAAQAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgAAAjl0cmFrAAAAXHRraGQAAAADAAAAAAAAAAAAAAABAAAAAAAAA+gAAAAAAAAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAABAAAAAAAQAAAAEAAAAAAAkZWR0cwAAABxlbHN0AAAAAAAAAAEAAAPoAAAAAAABAAAAAAGxbWRpYQAAACBtZGhkAAAAAAAAAAAAAAAAAABAAAAAQABVxAAAAAAALWhkbHIAAAAAAAAAAHZpZGUAAAAAAAAAAAAAAABWaWRlb0hhbmRsZXIAAAABXG1pbmYAAAAUdm1oZAAAAAEAAAAAAAAAAAAAACRkaW5mAAAAHGRyZWYAAAAAAAAAAQAAAAx1cmwgAAAAAQAAARxzdGJsAAAAuHN0c2QAAAAAAAAAAQAAAKhhdmMxAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAAAAAQABABIAAAASAAAAAAAAAABFUxhdmM2Mi4yOC4xMDIgbGlieDI2NAAAAAAAAAAAAAAAGP//AAAALmF2Y0MBQsAK/+EAF2dCwArafnnwEQAAAwABAAADAAIPEiagAQAEaM4PyAAAABBwYXNwAAAAAQAAAAEAAAAUYnRydAAAAAAAAAC4AAAAAAAAABhzdHRzAAAAAAAAAAEAAAABAABAAAAAABxzdHNjAAAAAAAAAAEAAAABAAAAAQAAAAEAAAAUc3RzegAAAAAAAAAXAAAAAQAAABRzdGNvAAAAAAAAAAEAAAAwAAAAYnVkdGEAAABabWV0YQAAAAAAAAAhaGRscgAAAAAAAAAAbWRpcmFwcGwAAAAAAAAAAAAAAAAtaWxzdAAAACWpdG9vAAAAHWRhdGEAAAABAAAAAExhdmY2Mi4xMi4xMDI=',
  'base64',
)

test('accepts still WebP and H.264 MP4 payloads independent of file names', () => {
  validateMedia(photo, 'image')
  validateMedia(clip, 'video')
  assert.throws(() => validateMedia(clip, 'image'))
  assert.throws(() => validateMedia(photo, 'video'))
})

test('applies decimal size limits, even before inspecting the container', () => {
  assert.throws(() => validateMedia(new Uint8Array(500001), 'image'), /500 KB/)
  assert.throws(() => validateMedia(new Uint8Array(10000001), 'video'), /10 MB/)
})

test('rejects appended EXIF, oversized WebP and truncated input', () => {
  const tagged = Buffer.concat([photo, Buffer.from('EXIF0000')])
  tagged.writeUInt32LE(tagged.length - 8, 4)
  assert.throws(() => validateMedia(tagged, 'image'))
  const wide = Buffer.from(photo)
  wide.writeUInt16LE(1921, 26)
  assert.throws(() => validateMedia(wide, 'image'), /1920/)
  for (let n = 0; n < photo.length; n++)
    assert.throws(() => validateMedia(photo.subarray(0, n), 'image'))
})

test('checks movie, track, media and time-to-sample durations separately', () => {
  for (const [box, offset, scale] of [
    ['mvhd', 16, 1000],
    ['tkhd', 20, 1000],
    ['mdhd', 16, 16384],
    ['stts', 12, 16384],
  ] as const) {
    const changed = Buffer.from(clip)
    const start = changed.indexOf(box) + 4
    changed.writeUInt32BE(scale * 60, start + offset)
    validateMedia(changed, 'video')
    changed.writeUInt32BE(scale * 60 + 1, start + offset)
    assert.throws(() => validateMedia(changed, 'video'), /60 seconds/)
  }
})

test('rejects incomplete or damaged MP4 structures and excessive encoded dimensions', () => {
  for (let n = 0; n < clip.length; n++) assert.throws(() => validateMedia(clip.subarray(0, n), 'video'))
  const corrupt = Buffer.from(clip)
  corrupt.writeUInt32BE(0xffffffff, corrupt.indexOf('stts') + 8)
  assert.throws(() => validateMedia(corrupt, 'video'))
  const wide = Buffer.from(clip)
  wide.writeUInt16BE(1281, wide.lastIndexOf('avc1') + 4 + 24)
  assert.throws(() => validateMedia(wide, 'video'), /720p/)
})

// Same clip remuxed with empty_moov + frag_keyframe, as browsers can record.
const fragment = Buffer.from(
  'AAAAHGZ0eXBpc281AAACAGlzbzVpc282bXA0MQAAAvttb292AAAAbG12aGQAAAAAAAAAAAAAAAAAAAPoAAAAAAABAAABAAAAAAAAAAAAAAAAAQAAAAAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACAAAB/XRyYWsAAABcdGtoZAAAAAMAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQAAAAAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAEAAAAAABAAAAAQAAAAAAZltZGlhAAAAIG1kaGQAAAAAAAAAAAAAAAAAAEAAAAAAAFXEAAAAAAAtaGRscgAAAAAAAAAAdmlkZQAAAAAAAAAAAAAAAFZpZGVvSGFuZGxlcgAAAAFEbWluZgAAABR2bWhkAAAAAQAAAAAAAAAAAAAAJGRpbmYAAAAcZHJlZgAAAAAAAAABAAAADHVybCAAAAABAAABBHN0YmwAAAC4c3RzZAAAAAAAAAABAAAAqGF2YzEAAAAAAAAAAQAAAAAAAAAAAAAAAAAAAAAABAAEAEgAAABIAAAAAAAAAAEVTGF2YzYyLjI4LjEwMiBsaWJ4MjY0AAAAAAAAAAAAAAAY//8AAAAuYXZjQwFCwAr/4QAXZ0LACtp+efARAAADAAEAAAMAAg8SJqABAARozg/IAAAAEHBhc3AAAAABAAAAAQAAABRidHJ0AAAAAAAAALgAAAC4AAAAEHN0dHMAAAAAAAAAAAAAABBzdHNjAAAAAAAAAAAAAAAUc3RzegAAAAAAAAAAAAAAAAAAABBzdGNvAAAAAAAAAAAAAAAobXZleAAAACB0cmV4AAAAAAAAAAEAAAABAAAAAAAAAAAAAAAAAAAAYnVkdGEAAABabWV0YQAAAAAAAAAhaGRscgAAAAAAAAAAbWRpcmFwcGwAAAAAAAAAAAAAAAAtaWxzdAAAACWpdG9vAAAAHWRhdGEAAAABAAAAAExhdmY2Mi4xMi4xMDIAAABobW9vZgAAABBtZmhkAAAAAAAAAAEAAABQdHJhZgAAABx0ZmhkAAIAOAAAAAEAAEAAAAAAFwEBAAAAAAAUdGZkdAEAAAAAAAAAAAAAAAAAABh0cnVuAAAABQAAAAEAAABwAgAAAAAAAB9tZGF0AAAAE2WIhDoRigACMXHAAEPKOAAIBeAAAABDbWZyYQAAACt0ZnJhAQAAAAAAAAEAAAAAAAAAAQAAAAAAAAAAAAAAAAAAAxcBAQEAAAAQbWZybwAAAAAAAABD',
  'base64',
)

test('validates actual fragment timestamps when headers carry zero duration', () => {
  validateMedia(fragment, 'video')
  const delayed = Buffer.from(fragment)
  delayed.writeBigUInt64BE(60n * 16384n, delayed.indexOf('tfdt') + 8)
  assert.throws(() => validateMedia(delayed, 'video'), /60 seconds/)
  const slow = Buffer.from(fragment)
  slow.writeUInt32BE(61 * 16384, slow.indexOf('tfhd') + 12)
  assert.throws(() => validateMedia(slow, 'video'), /60 seconds/)
})

import { pixelOnlyWebP } from '../src/features/create-page/media.ts'

test('strips extra chunks added by browser WebP encoders while keeping pixels', () => {
  const header = Buffer.from('VP8X\x0a\x00\x00\x00' + '\x00'.repeat(10) + 'ICCP\x03\x00\x00\x00rgb\x00')
  const wrapped = Buffer.concat([photo.subarray(0, 12), header, photo.subarray(12)])
  wrapped.writeUInt32LE(wrapped.length - 8, 4)
  assert.throws(() => validateMedia(wrapped, 'image'))
  const pixels = pixelOnlyWebP(Uint8Array.from(wrapped).buffer)
  assert.deepEqual(Buffer.from(pixels), photo)
  validateMedia(pixels, 'image')
})
