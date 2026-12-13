import {
  maxSeconds,
  photoEdge,
  photoLimit,
  validateMedia,
  videoHeight,
  videoLimit,
  videoWidth,
} from '../../../shared/media.ts'

type Progress = (percent: number) => void
const exportTip =
  'This device couldn’t prepare the video. Export a 720p H.264 MP4 with AAC audio, up to 60 seconds and 10 MB, then try again.'

// Some canvas encoders add a VP8X envelope and color profile even for opaque
// photos. Keep just the new pixel chunk so every upload is a simple WebP.
export function pixelOnlyWebP(buffer: ArrayBuffer) {
  const view = new DataView(buffer)
  for (let i = 12; i + 8 <= buffer.byteLength; ) {
    const tag = view.getUint32(i)
    const size = view.getUint32(i + 4, true)
    const end = i + 8 + size + (size % 2)
    if (end > view.byteLength) break
    if (tag === 0x56503820 || tag === 0x5650384c) {
      const clean = new Uint8Array(12 + end - i)
      clean.set(new Uint8Array(buffer, 0, 12))
      clean.set(new Uint8Array(buffer, i, end - i), 12)
      new DataView(clean.buffer).setUint32(4, clean.length - 8, true)
      return clean
    }
    i = end
  }
  throw Error('This browser could not save a still photo. Try a different browser.')
}

async function photo(file: File, progress: Progress) {
  if (!/^image\/(jpeg|png|webp|avif|heic|heif)$/i.test(file.type)) {
    throw new Error('Choose a still photo, such as a JPEG, PNG or WebP.')
  }
  const image = new Image()
  const url = URL.createObjectURL(file)
  try {
    image.src = url
    await image.decode().catch(() => {
      throw new Error('This photo couldn’t be read. Try a JPEG or PNG.')
    })
    const canvas = document.createElement('canvas')
    const ctx = canvas.getContext('2d', { alpha: false })
    if (!ctx) throw new Error('Try another browser to prepare photos.')
    const edge = Math.max(image.naturalWidth, image.naturalHeight)
    let scale = Math.min(1, photoEdge / edge)
    // Only re-encoded pixels leave the device, never the source file or EXIF.
    for (const [index, quality] of [0.86, 0.75, 0.7, 0.66, 0.62, 0.6].entries()) {
      progress(10 + index * 14)
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale))
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale))
      ctx.fillStyle = '#fff8eb'
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height)
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, 'image/webp', quality),
      )
      if (blob?.type !== 'image/webp')
        throw new Error('This browser can’t save WebP photos. Try another browser.')
      if (blob.size <= photoLimit)
        return new File([pixelOnlyWebP(await blob.arrayBuffer())], 'photo.webp', { type: blob.type })
      scale *= Math.min(0.9, Math.sqrt(photoLimit / blob.size))
    }
    throw new Error('Try a smaller photo so it can fit within 500 KB.')
  } finally {
    URL.revokeObjectURL(url)
  }
}

async function encode(video: HTMLVideoElement, progress: Progress) {
  if (
    !('MediaRecorder' in window) ||
    !('captureStream' in video) ||
    typeof video.captureStream !== 'function'
  ) {
    throw new Error(exportTip)
  }
  const w = video.videoWidth,
    h = video.videoHeight
  const scale = Math.min(1, videoWidth / Math.max(w, h), videoHeight / Math.min(w, h))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(2, 2 * Math.floor((w * scale) / 2))
  canvas.height = Math.max(2, 2 * Math.floor((h * scale) / 2))
  const ctx = canvas.getContext('2d', { alpha: false })
  if (!ctx) throw new Error(exportTip)
  const output = canvas.captureStream(25)
  let source: MediaStream | undefined
  const listeners = new AbortController()
  let recorder: MediaRecorder | undefined
  let animation = 0,
    timer = 0
  try {
    const stream: MediaStream = video.captureStream()
    source = stream
    const [audio] = stream.getAudioTracks()
    if (audio) output.addTrack(audio)
    const mimeType = ['avc1.42E01F', 'avc1.4D401F', 'avc1']
      .map((codec) => 'video/mp4;codecs=' + codec + (audio ? ',mp4a.40.2' : ''))
      .find((mime) => MediaRecorder.isTypeSupported(mime))
    if (!mimeType) throw new Error(exportTip)
    const recording = new MediaRecorder(output, {
      mimeType,
      videoBitsPerSecond: 1_050_000,
      audioBitsPerSecond: 96_000,
    })
    recorder = recording
    const chunks: Blob[] = []
    let last = 0
    const frame = () => {
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height)
      const percent = Math.min(99, Math.floor((video.currentTime * 100) / video.duration))
      if (percent > last) {
        last = percent
        progress(percent)
      }
      animation = requestAnimationFrame(frame)
    }
    await new Promise<void>((resolve, reject) => {
      timer = window.setTimeout(reject, (maxSeconds + 10) * 1000)
      recording.ondataavailable = (event) => chunks.push(event.data)
      recording.onerror = reject
      recording.onstop = () => (video.ended ? resolve() : reject())
      video.onerror = reject
      video.onended = () => {
        if (recording.state !== 'inactive') recording.stop()
      }
      document.addEventListener(
        'visibilitychange',
        () => {
          if (document.hidden) reject()
        },
        { signal: listeners.signal },
      )
      recording.start()
      frame()
      video.play().catch(reject)
    })
    return new File(chunks, 'video.mp4', { type: 'video/mp4' })
  } finally {
    listeners.abort()
    window.clearTimeout(timer)
    cancelAnimationFrame(animation)
    if (recorder && recorder.state !== 'inactive') recorder.stop()
    for (const track of [...(source?.getTracks() ?? []), ...output.getTracks()]) track.stop()
  }
}

async function clip(file: File, progress: Progress) {
  const video = document.createElement('video')
  video.muted = true
  video.playsInline = true
  const url = URL.createObjectURL(file)
  try {
    await new Promise<void>((resolve, reject) => {
      const timer = window.setTimeout(() => reject(new Error(exportTip)), 15_000)
      video.onloadeddata = () => {
        window.clearTimeout(timer)
        resolve()
      }
      video.onerror = () => {
        window.clearTimeout(timer)
        reject(new Error(exportTip))
      }
      video.src = url
      video.load()
    })
    if (!video.videoWidth || !Number.isFinite(video.duration) || !video.duration)
      throw new Error(exportTip)
    if (video.duration > maxSeconds) throw new Error('Trim your clip to 60 seconds or less.')
    if (file.size <= videoLimit) {
      try {
        validateMedia(new Uint8Array(await file.arrayBuffer()), 'video')
        return new File([file], 'video.mp4', { type: 'video/mp4' })
      } catch {
        // Try converting other playable formats, unsupported tracks or excess resolution.
      }
    }
    return await encode(video, progress).catch(() => {
      throw new Error(exportTip)
    })
  } finally {
    video.pause()
    video.removeAttribute('src')
    video.load()
    URL.revokeObjectURL(url)
  }
}

export async function prepareMedia(
  file: File,
  type: 'image' | 'video',
  onProgress: Progress,
): Promise<File> {
  onProgress(0)
  const result = await (type === 'image' ? photo(file, onProgress) : clip(file, onProgress))
  try {
    validateMedia(new Uint8Array(await result.arrayBuffer()), type)
  } catch (error) {
    if (type === 'video') throw new Error(exportTip)
    throw error
  }
  onProgress(100)
  return result
}
