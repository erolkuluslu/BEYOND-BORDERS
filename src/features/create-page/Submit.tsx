import { useState, useRef } from 'react'
import { X } from 'lucide-react'
import {
  checkOfflineCode,
  downloaded,
  isLocal,
  localBook,
  previewFiles,
  removeLocal,
  saveLocal,
} from '../../localBook'
import { submissionURL } from '../../../shared/publishing'
import { memories } from '../../data'
import { memorySchema, submissionSchema } from '../../../shared/schema'

const configured = import.meta.env.VITE_SUBMIT_URL
const checkServer = import.meta.env.DEV && !configured
const endpoint = checkServer ? '/check-draft' : submissionURL(configured, import.meta.env.DEV)
const connected = location.protocol !== 'file:' && !!endpoint
export const canSubmit = connected || localBook
// Temporary: set the Actions variable VITE_OPEN_UPLOADS to true to hide the invitation code.
export const openUploads = connected && !localBook && import.meta.env.VITE_OPEN_UPLOADS === 'true'
const unavailable =
  location.protocol === 'file:'
    ? 'This archive is read-only. Use the live website to contribute.'
    : 'Publishing is unavailable until the organiser connects the upload service. You can still preview your page.'
export const submitLabel = localBook ? 'Add to my copy' : 'Publish now'
export const visibility = !canSubmit
  ? unavailable
  : localBook
    ? 'Saved only in this browser on this device.'
    : 'Published automatically on the website and GitHub. Only share what you have permission to publish.'

export async function send(
  input: unknown,
  code: string,
  progress: (value: number) => void,
  files: Record<string, File> = {},
) {
  const result = submissionSchema.safeParse(input)
  if (!result.success) throw Error('Check the text and media.')
  if (!connected && !localBook) throw Error(unavailable)
  if (localBook && result.data.kind !== 'memory') throw Error(unavailable)
  if (downloaded) await checkOfflineCode(code.trim())
  const receipt = downloaded
    ? undefined
    : await new Promise<{ id: string; createdAt: string } | undefined>((resolve, reject) => {
        const body = new FormData()
        body.set('submission', JSON.stringify(result.data))
        for (const [name, file] of Object.entries(files)) body.set(name, file, name)
        const xhr = new XMLHttpRequest()
        xhr.open('POST', endpoint)
        xhr.timeout = 150000
        xhr.setRequestHeader('X-Invitation-Code', code.trim())
        xhr.responseType = 'json'
        xhr.upload.onprogress = (e) => {
          if (e.lengthComputable) progress(Math.round((e.loaded * 100) / e.total))
        }
        const unknown = checkServer
          ? 'Could not check the draft. Is the local preview running?'
          : 'Delivery couldn’t be confirmed. Please check with the organiser before trying again.'
        xhr.onload = () => {
          if (checkServer && xhr.status === 200 && xhr.response?.checked === true) resolve(undefined)
          else if (
            !checkServer &&
            xhr.status === 201 &&
            xhr.response?.ok === true &&
            (result.data.kind !== 'memory' || xhr.response?.publication)
          )
            resolve(xhr.response.publication)
          else reject(Error(xhr.response?.error || unknown))
        }
        xhr.ontimeout = xhr.onerror = () => reject(Error(unknown))
        xhr.send(body)
      })
  if (result.data.kind === 'memory') {
    const memory = memorySchema.parse({
      ...result.data.memory,
      ...(localBook
        ? {
            id: 'memory-' + crypto.randomUUID(),
            createdAt: new Date().toISOString().slice(0, 10),
          }
        : receipt),
    })
    if (localBook) await saveLocal(memory, files)
    else previewFiles(memory.id, files)
    memories.push(memory)
    window.dispatchEvent(new Event('entry-added'))
    return memory
  }
}

// A copy opened as a file cannot publish. Send people to the same screen on the live website.
const live = /^https:\/\/[^\s<>"]+$/.test(import.meta.env.VITE_LIVE_URL ?? '')
  ? (import.meta.env.VITE_LIVE_URL as string)
  : ''
export function LiveLink() {
  if (canSubmit || location.protocol !== 'file:' || !live) return null
  return (
    <a className="button" href={live.replace(/#.*$/, '') + location.hash}>
      Open the live website to publish
    </a>
  )
}

export function Code() {
  if (openUploads) return null
  return (
    <label>
      Invitation code
      <input
        type="password"
        autoComplete="off"
        name="invitation"
        maxLength={128}
        required
        pattern="[!-~]+"
        placeholder="From the organiser"
      />
    </label>
  )
}

export function RequestChange({ id }: { id: string }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [success, setSuccess] = useState(false)
  if (isLocal(id))
    return (
      <>
        <button
          className="textlink mt-6 text-sm"
          disabled={busy}
          onClick={async () => {
            if (!window.confirm('Remove this entry and its attachments from this browser?')) return
            setBusy(true)
            try {
              await removeLocal(memories.find((m) => m.id === id)!)
              if (location.hash === '#book/page/' + id) history.replaceState(null, '', '#book')
              location.reload()
            } catch {
              setMessage('Could not remove this entry. Check storage permissions.')
              setBusy(false)
            }
          }}
        >
          Remove from my copy
        </button>
        {message && <p role="alert">{message}</p>}
      </>
    )
  if (!connected || localBook) return null
  return (
    <>
      <button className="textlink mt-6 text-sm" onClick={() => dialog.current?.showModal()}>
        Request a correction or removal
      </button>
      <dialog ref={dialog} aria-label="Request a change">
        <button aria-label="Close" onClick={() => dialog.current?.close()}>
          <X />
        </button>
        <form
          className="form change"
          onInput={() => setMessage('')}
          onSubmit={async (e) => {
            e.preventDefault()
            const data = new FormData(e.currentTarget)
            setBusy(true)
            setMessage('')
            try {
              await send(
                { kind: data.get('kind'), id, message: data.get('message') },
                String(data.get('invitation') ?? ''),
                () => {},
              )
              setSuccess(true)
            } catch (error) {
              setMessage((error as Error).message)
            } finally {
              setBusy(false)
            }
          }}
        >
          <h2>Request a change</h2>
          {success ? (
            <p role="status">Your request is with the organiser.</p>
          ) : (
            <>
              <p>
                Only the organiser will see this request. Leave out personal contact details. Past copies
                may remain in Git history, caches and downloads.
              </p>
              <label>
                What do you need?
                <select name="kind">
                  <option value="correction">Correct my page</option>
                  <option value="removal">Remove my page</option>
                </select>
              </label>
              <label>
                Note for the organiser
                <textarea required maxLength={1000} name="message" />
              </label>
              <Code />
              <button disabled={busy} className="button">
                {busy ? 'Working…' : 'Send private request'}
              </button>
              <p role="status">{message}</p>
            </>
          )}
        </form>
      </dialog>
    </>
  )
}
