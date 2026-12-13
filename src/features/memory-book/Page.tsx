import { mediaURL } from '../../localBook'
import { useState, useRef } from 'react'
import { Music2, X } from 'lucide-react'
import type { Memory } from '../../../shared/schema'
import './book.css'

export function Page({
  memory: m,
  urls = {},
  sample = false,
}: {
  memory: Memory
  urls?: Record<string, string>
  sample?: boolean
}) {
  const [photo, setPhoto] = useState('')
  const dialog = useRef<HTMLDialogElement>(null)
  const date = new Date(m.createdAt + 'T00:00:00Z').toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  })
  return (
    <article className="story">
      <div className="date">{date}</div>
      {sample && <p className="eyebrow">Development sample</p>}
      {m.title && <h2>{m.title}</h2>}
      <p>{m.story}</p>
      {!!m.media?.length && (
        <div className="photos">
          {m.media.map(({ type, src, caption }, i) => {
            const url = urls[src] || mediaURL(m.id, src)
            const alt = caption || m.author.name + ' · Photo ' + (i + 1)
            return (
              <figure key={src} className={type}>
                {type === 'image' ? (
                  <button
                    onClick={() => {
                      setPhoto(src)
                      dialog.current?.showModal()
                    }}
                    type="button"
                    aria-label={'Enlarge ' + alt}
                  >
                    <img src={url} alt={alt} loading="lazy" />
                  </button>
                ) : (
                  <video
                    controls
                    playsInline
                    preload="none"
                    aria-label={caption || 'Video from ' + m.author.name}
                    src={url}
                  />
                )}
                {caption && <figcaption>{caption}</figcaption>}
              </figure>
            )
          })}
        </div>
      )}
      {m.song && (
        <a className="song" target="_blank" rel="noreferrer" href={m.song.spotifyUrl}>
          <Music2 size={18} />
          <span>
            {m.song.title} · {m.song.artist}
            <small>Listen on Spotify ↗</small>
          </span>
        </a>
      )}
      <div className="signature">
        {m.author.name}
        {(m.author.country || m.city) && (
          <small>{m.city ? m.city.name + ', ' + m.city.country : m.author.country}</small>
        )}
      </div>
      <dialog
        aria-label="Photograph"
        ref={dialog}
        onClick={() => dialog.current?.close()}
        onClose={() => setPhoto('')}
      >
        <button type="button" aria-label="Close photograph">
          <X />
        </button>
        {photo && (
          <img
            alt={m.media?.find((x) => x.src === photo)?.caption || 'Enlarged photograph'}
            src={urls[photo] || mediaURL(m.id, photo)}
          />
        )}
      </dialog>
    </article>
  )
}
