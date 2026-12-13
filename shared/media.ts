// The same bounded checks run before upload, in the Worker and before publication.
// These inspect the container and declared frame sizes/timings, not the decoded pixels.
export const photoLimit = 500_000
export const videoLimit = 10_000_000
export const maxSeconds = 60
export const photoEdge = 1920
export const videoWidth = 1280
export const videoHeight = 720

function check(
  valid: unknown,
  message = 'Invalid MP4. Export a standard H.264 MP4 and try again.',
): asserts valid {
  if (!valid) throw new Error(message)
}

function fourCC(view: DataView, offset: number) {
  return String.fromCharCode(
    view.getUint8(offset),
    view.getUint8(offset + 1),
    view.getUint8(offset + 2),
    view.getUint8(offset + 3),
  )
}

function webp(v: DataView) {
  const invalid = 'Use a still WebP photo without embedded metadata.'
  // Our opaque canvas produces one VP8 or VP8L chunk. Disallow extensions,
  // EXIF, XMP, animation, and appended data even from non-browser clients.
  check(
    v.byteLength >= 31 &&
      fourCC(v, 0) === 'RIFF' &&
      fourCC(v, 8) === 'WEBP' &&
      v.getUint32(4, true) + 8 === v.byteLength,
    invalid,
  )
  const size = v.getUint32(16, true)
  check(20 + size + (size % 2) === v.byteLength, invalid)
  let width, height
  if (fourCC(v, 12) === 'VP8 ') {
    const frame = v.getUint32(20, true) & 0xffffff
    check(
      (frame & 17) === 16 &&
        frame >>> 5 < size - 10 &&
        v.getUint8(23) === 0x9d &&
        v.getUint16(24) === 0x012a,
      invalid,
    )
    width = v.getUint16(26, true) & 0x3fff
    height = v.getUint16(28, true) & 0x3fff
  } else {
    check(fourCC(v, 12) === 'VP8L' && v.getUint8(20) === 0x2f, invalid)
    const header = v.getUint32(21, true)
    check(!(header >>> 29), invalid)
    width = 1 + (header & 0x3fff)
    height = 1 + ((header >>> 14) & 0x3fff)
  }
  check(width && height && Math.max(width, height) <= photoEdge, 'Photos may be up to 1920 px per side.')
}

type Box = { name: string; data: DataView }
const u32 = (v: DataView, offset = 0) => v.getUint32(offset)
function u64(v: DataView, offset: number) {
  const n = Number(v.getBigUint64(offset))
  check(Number.isSafeInteger(n))
  return n
}

function one(boxes: Box[], name: string) {
  const found = boxes.filter((box) => box.name === name)
  check(found.length === 1)
  return found[0].data
}

function version(v: DataView) {
  const n = v.getUint8(0)
  check(n <= 1)
  return n
}

function duration(units: number, scale: number) {
  check(scale > 0 && units <= scale * maxSeconds, 'Trim your clip to 60 seconds or less.')
}

function timing(v: DataView) {
  const long = version(v)
  const scale = u32(v, long ? 20 : 12)
  const length = long ? u64(v, 24) : u32(v, 16)
  duration(length, scale)
  return { scale, length }
}

function resolution(w: number, h: number) {
  check(
    Math.min(w, h) > 0 && Math.max(w, h) <= videoWidth && Math.min(w, h) <= videoHeight,
    'Export your clip at 720p or smaller.',
  )
}

function mp4(file: DataView) {
  // Always parse inside a bounded view of the parent box. Cap work independently
  // of the byte budget to handle pathological counts on the Worker.
  let remainingBoxes = 4096
  let remainingSamples = 32_000
  function children(parent: DataView, offset = 0) {
    const boxes: Box[] = []
    while (offset < parent.byteLength) {
      check(--remainingBoxes >= 0)
      const n = u32(parent, offset)
      const name = fourCC(parent, offset + 4)
      const header = n === 1 ? 16 : 8
      const length = n === 1 ? u64(parent, offset + 8) : n || parent.byteLength - offset
      check(length >= header && length <= parent.byteLength - offset)
      const data = new DataView(parent.buffer, parent.byteOffset + offset + header, length - header)
      boxes.push({ name, data })
      offset += length
    }
    return boxes
  }

  const root = children(file)
  check(root[0]?.name === 'ftyp' && one(root, 'ftyp').byteLength >= 8)
  check(root.some((box) => box.name === 'mdat' && box.data.byteLength > 4))
  const movie = children(one(root, 'moov'))
  const header = timing(one(movie, 'mvhd'))
  const fragmented = root.some((box) => box.name === 'moof')
  check(header.length || fragmented)
  const tracks = new Map<number, { scale: number; end: number; defaultDuration: number }>()
  let videos = 0
  for (const track of movie.filter((box) => box.name === 'trak')) {
    check(tracks.size < 2)
    const parts = children(track.data)
    const tkhd = one(parts, 'tkhd')
    const long = version(tkhd)
    const id = u32(tkhd, long ? 20 : 12)
    check(id && !tracks.has(id))
    duration(long ? u64(tkhd, 28) : u32(tkhd, 20), header.scale)
    const media = children(one(parts, 'mdia'))
    const { scale, length } = timing(one(media, 'mdhd'))
    check(length || fragmented)
    const handler = fourCC(one(media, 'hdlr'), 8)
    const table = children(one(children(one(media, 'minf')), 'stbl'))
    const stsd = one(table, 'stsd')
    const entries = children(stsd, 8)
    check(u32(stsd, 4) === 1 && entries.length === 1)
    if (handler === 'vide') {
      videos++
      resolution(u32(tkhd, long ? 88 : 76) / 65536, u32(tkhd, long ? 92 : 80) / 65536)
      const sample = one(entries, 'avc1')
      resolution(sample.getUint16(24), sample.getUint16(26))
      check(one(children(sample, 78), 'avcC').byteLength >= 7)
    } else {
      check(handler === 'soun' && entries[0].name === 'mp4a')
    }

    // Independently bound nonfragmented sample durations, including clips
    // whose movie header has been shortened by an edit.
    const stts = one(table, 'stts')
    const count = u32(stts, 4)
    check(count <= remainingSamples && stts.byteLength === 8 + count * 8)
    let end = 0
    for (let i = 8; i < stts.byteLength; i += 8) {
      const samples = u32(stts, i)
      remainingSamples -= samples
      check(remainingSamples >= 0 && samples > 0 && u32(stts, i + 4))
      end += samples * u32(stts, i + 4)
    }
    duration(end, scale)
    tracks.set(id, { scale, end, defaultDuration: 0 })
  }
  check(videos === 1)
  if (fragmented) {
    // MediaRecorder commonly writes zero header durations. Read the actual
    // fragment decode times and per-sample or default durations instead.
    for (const box of children(one(movie, 'mvex'))) {
      if (box.name !== 'trex') continue
      const track = tracks.get(u32(box.data, 4))
      check(track)
      track.defaultDuration = u32(box.data, 12)
    }
    for (const fragment of root.filter((box) => box.name === 'moof')) {
      for (const part of children(fragment.data).filter((box) => box.name === 'traf')) {
        const blocks = children(part.data)
        const tfhd = one(blocks, 'tfhd')
        const flags = u32(tfhd)
        const track = tracks.get(u32(tfhd, 4))
        check(track)
        const def =
          flags & 8 ? u32(tfhd, 8 + (flags & 1 ? 8 : 0) + (flags & 2 ? 4 : 0)) : track.defaultDuration
        const base = one(blocks, 'tfdt')
        let end = version(base) ? u64(base, 4) : u32(base, 4)
        let total = 0
        for (const { data } of blocks.filter((box) => box.name === 'trun')) {
          const mask = u32(data)
          const count = u32(data, 4)
          remainingSamples -= count
          check(remainingSamples >= 0)
          let offset = 8 + (mask & 1 ? 4 : 0) + (mask & 4 ? 4 : 0)
          const stride = 4 * [256, 512, 1024, 2048].filter((bit) => bit & mask).length
          check(offset + stride * count === data.byteLength)
          for (let i = 0; i < count; i++, offset += stride) {
            const delta = mask & 256 ? u32(data, offset) : def
            total += delta
            end += delta
          }
        }
        check(total > 0)
        track.end = Math.max(end, track.end + total)
        duration(track.end, track.scale)
      }
    }
  }
  for (const track of tracks.values()) check(track.end > 0)
}

export function validateMedia(bytes: Uint8Array, type: 'image' | 'video'): void {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  try {
    if (type === 'image') {
      check(view.byteLength <= photoLimit, 'Each photo must be 500 KB or smaller.')
      webp(view)
    } else {
      check(type === 'video' && view.byteLength <= videoLimit, 'Your video must be 10 MB or smaller.')
      mp4(view)
    }
  } catch (error) {
    if (error instanceof RangeError) throw new Error('This file is incomplete or damaged.')
    throw error
  }
}
