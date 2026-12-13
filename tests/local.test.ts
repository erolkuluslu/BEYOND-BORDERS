import { test } from 'node:test'
import assert from 'node:assert/strict'
import { pbkdf2Sync } from 'node:crypto'
import type { Memory } from '../shared/schema.ts'

test('offline copy checks the code and restores and removes a page with its own image', async (t) => {
  const salt = 'local-test'
  const code = 'test-only'
  const proof = salt + '.' + pbkdf2Sync(code, salt, 600000, 32, 'sha256').toString('base64')
  const storage: Record<string, string> = {}
  const files = new Map<string, File>()
  const dir = {
    async getDirectoryHandle() {
      return this
    },
    async getFileHandle(name: string) {
      return {
        getFile: async () => files.get(name),
        createWritable: async () => ({
          write: async (file: File) => files.set(name, file),
          close: async () => {},
        }),
      }
    },
    removeEntry: async (name: string) => files.delete(name),
  }
  for (const [key, value] of Object.entries({
    document: { querySelector: () => ({ content: proof }) },
    location: { protocol: 'file:' },
    navigator: { storage: { getDirectory: async () => dir } },
    localStorage: Object.setPrototypeOf(storage, {
      setItem: (key: string, json: string) => {
        storage[key] = json
      },
      getItem: (key: string) => storage[key],
      removeItem: (key: string) => {
        delete storage[key]
      },
    }),
  })) {
    const before = Object.getOwnPropertyDescriptor(globalThis, key)
    Object.defineProperty(globalThis, key, { configurable: true, value })
    t.after(() => {
      if (before) Object.defineProperty(globalThis, key, before)
      else Reflect.deleteProperty(globalThis, key)
    })
  }
  const book = await import('../src/localBook.ts')
  await assert.rejects(book.checkOfflineCode('bad'), /invitation code/)
  await book.checkOfflineCode(code)
  const src = 'photo-01.webp'
  const memory: Memory = {
    id: 'memory-' + crypto.randomUUID(),
    createdAt: '2026-12-13',
    author: { name: 'Local test' },
    story: 'Temporary',
    portrait: src,
    media: [{ type: 'image', src }],
  }
  const photo = new File(
    [
      Buffer.from(
        'UklGRloAAABXRUJQVlA4IE4AAADwAwCdASpAAEAAPpFIoEwlpCMiIggAsBIJaQDTyoAAEDuTwRbaZ3EAAP7u09//gN18W0y//3OB/3OB/3OB/G1DJheOmvIZc3w+KZAAAAA=',
        'base64',
      ),
    ],
    src,
    { type: 'image/webp' },
  )
  await book.saveLocal(memory, { [src]: photo })
  assert.equal(files.size, 1)
  assert.ok(!JSON.stringify(storage).includes(code))
  const restored: Memory[] = []
  await book.restoreLocal(restored)
  assert.deepEqual(restored, [memory])
  const saved = await fetch(book.mediaURL(memory.id, src))
  assert.deepEqual(await saved.arrayBuffer(), await photo.arrayBuffer())
  await book.removeLocal(memory)
  assert.equal(files.size, 0)
  assert.equal(Object.keys(storage).length, 0)
})
