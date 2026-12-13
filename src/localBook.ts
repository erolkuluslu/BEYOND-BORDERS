import { memorySchema, type Memory } from '../shared/schema.ts'
import { validateMedia } from '../shared/media.ts'

// A downloaded copy is isolated from the live collection. Its verifier is a
// convenience lock only. The Worker always authenticates online writes itself.
const proof = document.querySelector<HTMLMetaElement>('meta[name="offline-book"]')?.content
export const downloaded = location.protocol === 'file:' && !!proof
export const localBook = downloaded || (import.meta.env.DEV && !import.meta.env.VITE_SUBMIT_URL)
const prefix = 'beyond-borders.v1.'
const localIds = new Set<string>()
const urls = new Map<string, string>()
export const isLocal = (id: string) => localIds.has(id)
export function mediaURL(id: string, name: string) {
  return urls.get(id + '/' + name) || './memories/' + id + '/' + name
}

export async function checkOfflineCode(code: string) {
  if (!downloaded || !proof || !crypto.subtle)
    throw Error('Open this copy in a browser with Web Crypto support.')
  const [salt, expected] = proof.split('.')
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(code), 'PBKDF2', false, [
    'deriveBits',
  ])
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode(salt), iterations: 600000 },
    key,
    256,
  )
  if (btoa(String.fromCharCode(...new Uint8Array(bits))) !== expected)
    throw Error('Please check the invitation code.')
}

async function folder() {
  try {
    const root = await navigator.storage.getDirectory()
    return await root.getDirectoryHandle('beyond-borders', { create: true })
  } catch {
    return undefined
  }
}

function inline(file: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(file)
  })
}

export function previewFiles(id: string, files: Record<string, File>) {
  for (const [name, file] of Object.entries(files)) urls.set(id + '/' + name, URL.createObjectURL(file))
}

export async function saveLocal(memory: Memory, files: Record<string, File>) {
  const media = memory.media ?? []
  for (const item of media) validateMedia(new Uint8Array(await files[item.src].arrayBuffer()), item.type)
  const dir = media.length ? await folder() : undefined
  const embedded: Record<string, string> = {}
  const written: string[] = []
  try {
    for (const { src } of media) {
      if (!dir) {
        embedded[src] = await inline(files[src])
        continue
      }
      const name = memory.id + '-' + src
      const handle = await dir.getFileHandle(name, { create: true })
      written.push(name)
      const stream = await handle.createWritable()
      await stream.write(files[src])
      await stream.close()
    }
    // Write the manifest last. Separate keys avoid losing edits made in another tab.
    localStorage.setItem(prefix + memory.id, JSON.stringify({ memory, embedded }))
  } catch {
    await Promise.allSettled(written.map((name) => dir!.removeEntry(name)))
    throw Error('Could not save in this browser. Check storage permissions or try a smaller attachment.')
  }
  localIds.add(memory.id)
  previewFiles(memory.id, files)
}

export async function restoreLocal(memories: Memory[]) {
  if (!localBook) return
  const keys = Object.keys(localStorage).filter((key) => key.startsWith(prefix))
  if (!keys.length) return
  const dir = await folder()
  let failed = false
  for (const key of keys) {
    try {
      const row = JSON.parse(localStorage.getItem(key)!)
      const m = memorySchema.parse(row.memory)
      if (key !== prefix + m.id || memories.some((other) => other.id === m.id)) continue
      localIds.add(m.id)
      memories.push(m)
      for (const { src, type } of m.media ?? []) {
        const embedded = row.embedded?.[src]
        const mime = type === 'image' ? 'image/webp' : 'video/mp4'
        if (typeof embedded === 'string' && embedded.startsWith('data:' + mime + ';base64,'))
          urls.set(m.id + '/' + src, embedded)
        else {
          const file = await (await dir!.getFileHandle(m.id + '-' + src)).getFile()
          urls.set(m.id + '/' + src, URL.createObjectURL(file))
        }
      }
    } catch {
      failed = true
    }
  }
  memories.sort((a, b) => a.createdAt.localeCompare(b.createdAt))
  if (failed) throw Error('Some local pages could not be restored.')
}

export async function removeLocal(memory: Memory) {
  if (!isLocal(memory.id)) return
  const dir = await folder()
  if (dir)
    for (const { src } of memory.media ?? []) {
      try {
        await dir.removeEntry(memory.id + '-' + src)
      } catch (e) {
        if (!(e instanceof DOMException && e.name === 'NotFoundError')) throw e
      }
    }
  localStorage.removeItem(prefix + memory.id)
}
