import {
  readdirSync,
  lstatSync,
  readFileSync,
  writeFileSync,
  mkdirSync,
  existsSync,
  unlinkSync,
} from 'node:fs'
import { pbkdf2Sync, randomBytes } from 'node:crypto'
import { parseEnv } from 'node:util'
import { basename, join, resolve } from 'node:path'
import { execFileSync } from 'node:child_process'
import { memorySchema } from '../shared/schema.ts'
import { validateMedia, photoLimit, videoLimit } from '../shared/media.ts'

const root = 'public/memories'
function file(path: string, limit: number) {
  const stat = lstatSync(path)
  if (!stat.isFile() || stat.size > limit) throw Error('Invalid file or size in ' + path)
  return readFileSync(path)
}

export function verify(dir: string) {
  if (!lstatSync(dir).isDirectory()) throw Error('Expected a directory')
  const raw = JSON.parse(file(join(dir, 'memory.json'), 32_000).toString())
  const memory = memorySchema.parse(raw)
  if (memory.id !== basename(dir)) throw Error('Mismatched memory identifier')
  if (readdirSync(dir).length !== 1 + (memory.media?.length ?? 0))
    throw Error('Unexpected files in ' + dir)
  for (const { src, type } of memory.media ?? []) {
    validateMedia(file(join(dir, src), type === 'image' ? photoLimit : videoLimit), type)
  }
  return memory
}

function size(dir: string): number {
  return readdirSync(dir).reduce((sum, name) => {
    const path = join(dir, name)
    const stat = lstatSync(path)
    if (stat.isSymbolicLink()) throw Error('No symlinks in public content')
    return sum + (stat.isDirectory() ? size(path) : stat.size)
  }, 0)
}

export function budget(bytes: number) {
  if (bytes >= 750_000_000) throw Error('Site must stay below 750 MB.')
  console.log(bytes + ' of 750,000,000 bytes')
}

switch (process.argv[2]) {
  case 'verify':
    verify(resolve(process.argv[3]))
    break
  case 'index': {
    mkdirSync(root, { recursive: true })
    const memories = readdirSync(root)
      .sort()
      .map((id) => verify(join(root, id)))
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    writeFileSync('public/memories.json', JSON.stringify(memories, null, 2) + '\n')
    budget(size('public'))
    break
  }
  case 'budget':
    budget(size('dist'))
    break
  case 'archive': {
    // Only the owner's locally exported reader can check the code offline.
    // CI and the hosted Pages build must never receive this verifier.
    if (!process.env.CI && existsSync('.env.local')) {
      const code = parseEnv(readFileSync('.env.local', 'utf8')).INVITATION_CODE
      if (code) {
        const salt = randomBytes(16).toString('hex')
        const digest = pbkdf2Sync(code, salt, 600000, 32, 'sha256').toString('base64')
        const html = readFileSync('dist/index.html', 'utf8').replace(
          /<meta name="offline-book"[^>]*>/g,
          '',
        )
        writeFileSync(
          'dist/index.html',
          html.replace(
            '</head>',
            '<meta name="offline-book" content="' + salt + '.' + digest + '"></head>',
          ),
        )
      }
    }
    const out = resolve('beyond-borders.zip')
    // Always start a fresh zip. Updating in place can retain deleted memories.
    const temp = resolve('beyond-borders.tmp.zip')
    if (existsSync(temp)) unlinkSync(temp)
    execFileSync(
      'zip',
      ['-q', '-r', temp, 'memories', 'memories.json', 'playlists.json', 'assets', 'index.html'],
      { cwd: 'dist' },
    )
    const { renameSync } = await import('node:fs')
    renameSync(temp, out)
    console.log(out)
    break
  }
}
