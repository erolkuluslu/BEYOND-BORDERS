import { useState, useEffect, type FormEvent } from 'react'
import { Camera, Send, UserRound, X } from 'lucide-react'
import type { City, Memory, Trip } from '../../../shared/schema'
import { Code, LiveLink, send, canSubmit, visibility, submitLabel } from '../create-page/Submit'
import { prepareMedia } from '../create-page/media'
import { CityField } from './CityField'
import { cityLabel, monthLabel, placeLine } from './places'
import { memories } from '../../data'

export default function Entry({ travel, match }: { travel: boolean; match?: string }) {
  const plan = travel ? memories.find((m) => m.id === match)?.trip : undefined
  const [city, setCity] = useState<City | undefined>(plan?.destination)
  const [hometown, setHometown] = useState<City>()
  const [month, setMonth] = useState(plan?.month ?? '')
  const [name, setName] = useState('')
  const [note, setNote] = useState('')
  const [photo, setPhoto] = useState<{ url: string; file: File }>()
  const [progress, setProgress] = useState<number>()
  const [feedback, setFeedback] = useState('')
  const back = travel ? '#book/trips' : '#book/friends'
  const today = new Date().toISOString().slice(0, 7)
  useEffect(
    () => () => {
      if (photo) URL.revokeObjectURL(photo.url)
    },
    [photo],
  )
  async function add(file: File) {
    setFeedback('')
    try {
      const ready = await prepareMedia(file, 'image', setProgress)
      setPhoto({ file: ready, url: URL.createObjectURL(ready) })
    } catch (e) {
      setFeedback((e as Error).message)
    } finally {
      setProgress(undefined)
    }
  }
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const invitation = String(new FormData(e.currentTarget).get('invitation') ?? '')
    if (travel ? !city : !city && !hometown && !photo)
      return setFeedback('Choose a city from the suggestions.')
    const author = { name: name.trim() }
    const trip: Trip | undefined =
      travel && city
        ? { destination: city, month: month || undefined, note: note.trim() || undefined }
        : undefined
    const memory: Omit<Memory, 'id' | 'createdAt'> = travel
      ? { author, trip }
      : {
          author,
          city,
          hometown,
          portrait: photo ? 'photo-01.webp' : undefined,
          media: photo ? [{ type: 'image', src: 'photo-01.webp' }] : [],
        }
    setFeedback('')
    setProgress(0)
    try {
      const result = await send(
        { kind: 'memory', memory },
        invitation,
        setProgress,
        photo ? { 'photo-01.webp': photo.file } : {},
      )
      if (result) location.hash = back
    } catch (e) {
      setFeedback((e as Error).message)
    } finally {
      setProgress(undefined)
    }
  }
  return (
    <>
      <div className="section-title">
        <p className="eyebrow">Our Memory Book</p>
        <h1>{travel ? 'Plan a visit' : 'Add my friend card'}</h1>
      </div>
      <div className="entry editor">
        <form className="form" onInput={() => setFeedback('')} onSubmit={submit}>
          <fieldset disabled={progress !== undefined}>
            <p>
              {travel
                ? 'Pick a destination to find others who want to go. Share a month or keep your dates open.'
                : 'Tell us where you live and where you are from, and add a funny photo of yourself. Any one of these is enough.'}
            </p>
            <p className="help">{visibility} Keep addresses and contact details private.</p>
            <label>
              Name or nickname
              <input required maxLength={50} value={name} onChange={(e) => setName(e.target.value)} />
            </label>
            <CityField
              label={travel ? 'Destination' : 'Where I live'}
              city={city}
              change={(c) => {
                setCity(c)
                setFeedback('')
              }}
            />
            {!travel && (
              <CityField
                label="Where I'm from"
                city={hometown}
                change={(c) => {
                  setHometown(c)
                  setFeedback('')
                }}
              />
            )}
            {travel ? (
              <>
                <label>
                  When <small>optional</small>
                  <input
                    type="month"
                    min={today}
                    max="2099-12"
                    value={month}
                    onChange={(e) => setMonth(e.target.value)}
                  />
                </label>
                <label>
                  A note for friends <small>optional</small>
                  <textarea
                    maxLength={180}
                    placeholder="Anyone up for a weekend together?"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                  />
                </label>
              </>
            ) : (
              <div className="flex gap-2">
                <label className="button outline upload">
                  <Camera />
                  {photo ? 'Change photo' : 'Add my photo'}
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => {
                      const file = e.target.files?.[0]
                      if (file) void add(file)
                      e.target.value = ''
                    }}
                  />
                </label>
                {photo && (
                  <button type="button" aria-label="Remove photo" onClick={() => setPhoto(undefined)}>
                    <X />
                  </button>
                )}
              </div>
            )}
            {canSubmit && <Code />}
            {progress !== undefined && <progress aria-label="Progress" value={progress} max="100" />}
            {feedback && (
              <p className="error" role="alert">
                {feedback}
              </p>
            )}
            {canSubmit && (
              <button className="button" type="submit">
                <Send />
                {submitLabel}
              </button>
            )}
            <LiveLink />
            <a className="textlink" href={back}>
              Back to {travel ? 'travel plans' : 'friends'}
            </a>
          </fieldset>
        </form>
        <aside>
          <div className="keepsake">
            {travel ? (
              <>
                <img className="plane" width="60" alt="" src="./assets/plane.svg" />
                <h2>{city ? cityLabel(city) : 'Where to?'}</h2>
                <p>{monthLabel(month)}</p>
                <p>{note}</p>
              </>
            ) : (
              <>
                {photo ? (
                  <img src={photo.url} alt="Your photo preview" />
                ) : (
                  <div className="no-photo">
                    <UserRound size={60} />
                  </div>
                )}
                <h2>{placeLine({ city, hometown, author: { name } })}</h2>
              </>
            )}
            <p className="signature">{name || 'Your name'}</p>
          </div>
        </aside>
      </div>
    </>
  )
}
