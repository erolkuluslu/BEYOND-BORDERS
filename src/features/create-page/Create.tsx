import { useState, useEffect, useRef, type FormEvent } from 'react'
import { Camera, Video, X, Music2, Send } from 'lucide-react'
import { type Memory, submissionSchema, track, programmeDates } from '../../../shared/schema'
import { Page } from '../memory-book/Page'
import { prepareMedia } from './media'
import { send, Code, LiveLink, canSubmit, visibility, submitLabel } from './Submit'
import { CityField } from '../friends/CityField'
import type { City } from '../../../shared/schema'
import './create.css'

type Upload = { type: 'image' | 'video'; src: string; url: string; file: File; caption: string }
const empty = { name: '', country: '', title: '', story: '', song: '', artist: '', link: '' }
type Field = keyof typeof empty
export default function Create() {
  const [city, setCity] = useState<City>()
  const [hometown, setHometown] = useState<City>()
  const [portrait, setPortrait] = useState<string>()
  const [data, setData] = useState(empty)
  const [dates, setDates] = useState(programmeDates)
  const [uploads, update] = useState<Upload[]>([])
  const [preview, setPreview] = useState(false)
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState('')
  const [progress, setProgress] = useState(0)
  const urls = useRef(new Set<string>())
  const review = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const active = urls.current
    return () => {
      for (const url of active) URL.revokeObjectURL(url)
    }
  }, [])
  useEffect(() => {
    if (preview) review.current?.scrollIntoView({ block: 'start' })
  }, [preview])
  const photos = uploads.filter((u) => u.type === 'image').length
  const music = !!(data.link || data.song || data.artist)
  const validLink = track.test(data.link.trim())
  // An empty end date means a single day. Clearing both falls back to the exchange dates.
  const chosen =
    dates.from || dates.to ? { from: dates.from || dates.to, to: dates.to || dates.from } : undefined
  const badDates = !!chosen && chosen.from > chosen.to
  const memory = {
    author: { name: data.name.trim(), country: data.country.trim() || undefined },
    city,
    hometown,
    portrait,
    story: data.story.trim(),
    dates: chosen,
    title: data.title.trim() || undefined,
    song: music
      ? { title: data.song.trim(), artist: data.artist.trim(), spotifyUrl: data.link.trim() }
      : undefined,
    media: uploads.map(({ src, type, caption }) => ({
      src,
      type,
      caption: caption.trim() || undefined,
    })),
  }
  const input = { kind: 'memory', memory }
  const parsed = submissionSchema.safeParse(input)
  const visible: Memory = {
    ...memory,
    id: 'preview',
    createdAt: new Date().toISOString().slice(0, 10),
    author: { ...memory.author, name: memory.author.name || 'Your name' },
    story: memory.story || 'Your words will appear here…',
    dates: badDates ? undefined : chosen,
    song: validLink ? memory.song : undefined,
    media: memory.media as Memory['media'],
  }

  function field(key: Field, label: string, max: number, required = false, placeholder = '') {
    const props = {
      value: data[key],
      name: key,
      maxLength: max,
      required,
      placeholder,
      onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
        setData({ ...data, [key]: e.target.value }),
    }
    const invalid =
      !!data[key] && (!data[key].trim() || (key === 'link' ? !validLink : /[<>]/.test(data[key])))
    return (
      <label>
        {label}
        {!required && <small> optional</small>}
        {key === 'story' ? (
          <textarea {...props} rows={5} aria-invalid={invalid} />
        ) : (
          <input {...props} aria-invalid={invalid} />
        )}
        {invalid && (
          <span className="error">
            {key === 'link'
              ? 'Paste a Spotify track link starting with https://open.spotify.com/track/'
              : 'Use plain text without angle brackets.'}
          </span>
        )}
      </label>
    )
  }

  async function add(type: Upload['type'], files: File[]) {
    if (!files.length) return
    if (type === 'image' && photos + files.length > 3)
      return setStatus('Choose up to three photographs in total.')
    setStatus('')
    try {
      const used = new Set(uploads.map((u) => u.src))
      for (const [i, file] of files.entries()) {
        setBusy('Preparing ' + (type === 'video' ? 'video' : 'photo ' + (i + 1) + ' of ' + files.length))
        const src =
          type === 'video'
            ? 'video.mp4'
            : ['photo-01.webp', 'photo-02.webp', 'photo-03.webp'].find((name) => !used.has(name))!
        used.add(src)
        const ready = await prepareMedia(file, type, setProgress)
        const url = URL.createObjectURL(ready)
        urls.current.add(url)
        update((previous) => [...previous, { file: ready, src, url, type, caption: '' }])
      }
    } catch (error) {
      setStatus((error as Error).message)
    } finally {
      setBusy('')
      setProgress(0)
    }
  }

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!parsed.success) {
      setStatus(
        'Please check ' +
          parsed.error.issues[0].path.slice(1).join(' → ') +
          '. Use plain text without angle brackets.',
      )
      return
    }
    setStatus('')
    if (!preview) {
      setPreview(true)
      return
    }
    const form = new FormData(e.currentTarget)
    setBusy('Adding your page')
    try {
      const result = await send(
        parsed.data,
        String(form.get('invitation') ?? ''),
        setProgress,
        Object.fromEntries(uploads.map((u) => [u.src, u.file])),
      )
      if (result) location.hash = '#book/page/' + result.id
    } catch (error) {
      setStatus((error as Error).message)
    } finally {
      setBusy('')
      setProgress(0)
    }
  }

  const meter = busy && (
    <div role="status">
      {busy} · {progress}%<progress aria-label={busy} value={progress} max="100" />
    </div>
  )
  return (
    <>
      <div className="section-title">
        <p className="eyebrow">Our Memory Book</p>
        <h1>{preview ? 'One last look' : 'Create a Page'}</h1>
      </div>
      <div className={'editor ' + (preview ? 'review' : '')} ref={review}>
        <form className="form" onInput={() => setStatus('')} onSubmit={submit}>
          <fieldset disabled={!!busy}>
            {!preview ? (
              <>
                <p>A name and a few words are enough. {visibility}</p>
                <div className="flex flex-wrap gap-4">
                  <a className="textlink" href="#create/friend">
                    Just add my friend card
                  </a>
                  <a className="textlink" href="#create/trip">
                    Plan a visit
                  </a>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  {field('name', 'Name or nickname', 50, true)}
                  {field('country', 'Country', 50)}
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <CityField label="Where I live (optional)" city={city} change={setCity} />
                  <CityField label="Where I'm from (optional)" city={hometown} change={setHometown} />
                </div>
                {field('title', 'Page title', 90)}
                {field('story', 'Your memory', 2000, true, 'What would you like to remember?')}
                <div className="grid gap-4 sm:grid-cols-2">
                  <label>
                    From
                    <input
                      type="date"
                      name="from"
                      value={dates.from}
                      onChange={(e) => setDates({ ...dates, from: e.target.value })}
                    />
                  </label>
                  <label>
                    To <small>optional</small>
                    <input
                      type="date"
                      name="to"
                      value={dates.to}
                      aria-invalid={badDates}
                      onChange={(e) => setDates({ ...dates, to: e.target.value })}
                    />
                    {badDates && (
                      <span className="error">The end date must not be before the start date.</span>
                    )}
                  </label>
                </div>
                <details>
                  <summary>
                    <Music2 size={18} /> Add a song <small>optional</small>
                  </summary>
                  {field('link', 'Spotify track link', 512, music, 'https://open.spotify.com/track/…')}
                  <div className="grid gap-4 sm:grid-cols-2">
                    {field('song', 'Song title', 100, music)}
                    {field('artist', 'Artist', 100, music)}
                  </div>
                </details>
                <div>
                  <div className="flex flex-wrap gap-3">
                    {photos < 3 && (
                      <label className="button outline upload">
                        <Camera />
                        Add photos · {photos}/3
                        <input
                          type="file"
                          multiple
                          accept="image/*"
                          onChange={(e) => {
                            void add('image', Array.from(e.target.files || []))
                            e.target.value = ''
                          }}
                        />
                      </label>
                    )}
                    {!uploads.some((u) => u.type === 'video') && (
                      <label className="button outline upload">
                        <Video />
                        Add video
                        <input
                          type="file"
                          accept="video/*"
                          onChange={(e) => {
                            void add('video', Array.from(e.target.files || []))
                            e.target.value = ''
                          }}
                        />
                      </label>
                    )}
                  </div>
                  <p className="help">
                    Photos are resized to WebP. One MP4 up to 60 seconds, 720p and 10 MB. Remove video
                    location data first. Keep this tab open during compression.
                  </p>
                </div>
                {meter}
                {uploads.map((u) => (
                  <div className="attachment" key={u.src}>
                    {u.type === 'image' ? <img src={u.url} alt="Uploaded photo" /> : <Video />}
                    <label>
                      Caption <small>optional</small>
                      <input
                        maxLength={120}
                        value={u.caption}
                        onChange={(e) =>
                          update(
                            uploads.map((item) =>
                              item === u ? { ...u, caption: e.target.value } : item,
                            ),
                          )
                        }
                      />
                    </label>
                    {u.type === 'image' && (
                      <button
                        className="portrait-pick"
                        type="button"
                        aria-pressed={portrait === u.src}
                        onClick={() => setPortrait(portrait === u.src ? undefined : u.src)}
                      >
                        {portrait === u.src ? '✓ Friend photo' : 'Use for friends'}
                      </button>
                    )}
                    <button
                      type="button"
                      aria-label={'Remove ' + u.src}
                      onClick={() => {
                        if (portrait === u.src) setPortrait(undefined)
                        URL.revokeObjectURL(u.url)
                        urls.current.delete(u.url)
                        update(uploads.filter((item) => item !== u))
                      }}
                    >
                      <X />
                    </button>
                  </div>
                ))}
                <button type="submit" className="button">
                  Preview my page
                </button>
              </>
            ) : (
              <>
                {canSubmit ? (
                  <>
                    <Code />
                    {meter}
                    <button className="button" type="submit">
                      <Send />
                      {submitLabel}
                    </button>
                  </>
                ) : (
                  <>
                    <p role="status">{visibility}</p>
                    <LiveLink />
                  </>
                )}
                <button
                  className="textlink"
                  type="button"
                  onClick={() => {
                    setPreview(false)
                    setStatus('')
                  }}
                >
                  Back to editing
                </button>
              </>
            )}
            {status && (
              <p role="alert" className="error">
                {status}
              </p>
            )}
          </fieldset>
        </form>
        <aside>
          <div className="preview leaf">
            <div className="leaf-content">
              <Page memory={visible} urls={Object.fromEntries(uploads.map((u) => [u.src, u.url]))} />
            </div>
          </div>
          {!preview && <p className="preview-label">Live preview</p>}
        </aside>
      </div>
    </>
  )
}
