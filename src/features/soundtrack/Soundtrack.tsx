import { ArrowUpRight, Users } from 'lucide-react'
import { playlists } from '../../data'
import { spotifyLinks, type Playlist } from '../../../shared/playlists'
import './soundtrack.css'

function Artwork({ index: i }: { index: number }) {
  return (
    <div className={'sleeve art' + i} aria-hidden="true">
      <div className="record" />
      <svg viewBox="0 0 280 280" fill="#fbe4b6">
        <text x="20" y="27" fontSize="10" letterSpacing="2.5">
          BEYOND BORDERS
        </text>
        <text x="242" y="27" fontSize="11">
          0{i + 1}
        </text>
        {i === 0 ? (
          <>
            <circle cx="185" cy="111" r="52" fill="#e69a5e" />
            <path d="M0 170 76 72 140 151 158 130 208 178 280 114V280H0Z" />
            <path
              d="M0 174 76 73 58 128 86 109 103 151 125 134 184 203 255 157 280 131V280H0Z"
              fill="#769078"
            />
            <path d="M0 210Q160 139 280 263V280H0Z" fill="#314e46" />
            <path d="M0 253Q147 265 280 168V280H0Z" fill="#bd6451" />
          </>
        ) : i === 1 ? (
          <>
            <circle cx="145" cy="133" r="79" fill="#e89c7f" />
            <path d="M151 62A59 59 0 1 0 196 152A55 55 0 0 1 151 62" />
            <path d="M0 216Q63 115 147 188T280 152V280H0Z" fill="#bd6451" />
            <path d="M0 174Q135 243 280 186V280H0Z" fill="#482f40" />
            {[40, 222, 188, 51, 253, 99].map((x, j) => (
              <text key={j} x={x} y={[60, 84, 54, 136, 127, 213][j]} fontSize="18">
                ✦
              </text>
            ))}
          </>
        ) : (
          <g transform="translate(140 154)">
            {Array.from({ length: 16 }, (_, k) => (
              <ellipse
                key={k}
                transform={'rotate(' + k * 22.5 + ')'}
                cy="-58"
                rx="14"
                ry="48"
                fill={['#f5d399', '#913f31', '#526553', '#f9e4c4'][k % 4]}
              />
            ))}
            <circle r="33" fill="#603723" />
            <circle r="24" fill="#eda639" />
          </g>
        )}
      </svg>
    </div>
  )
}
function PlaylistCard({ item, index }: { item: Playlist; index: number }) {
  const { id, invite } = spotifyLinks(item)
  return (
    <article>
      <Artwork index={index} />
      <h2>{item.title}</h2>
      <p>{item.description}</p>
      {id ? (
        <>
          <iframe
            title={item.title + ' on Spotify'}
            loading="lazy"
            src={'https://open.spotify.com/embed/playlist/' + id + '?theme=0'}
            height="152"
            width="100%"
            allow="encrypted-media; fullscreen; picture-in-picture"
          />
          <a
            className="button"
            href={'https://open.spotify.com/playlist/' + id}
            target="_blank"
            rel="noreferrer"
          >
            Open in Spotify <ArrowUpRight />
          </a>
          {invite && (
            <a className="button outline" href={invite} target="_blank" rel="noreferrer">
              <Users />
              Join Collaborative Playlist
            </a>
          )}
        </>
      ) : (
        <p className="waiting">Waiting for the Spotify link</p>
      )}
    </article>
  )
}

export default function Soundtrack() {
  return (
    <>
      <div className="section-title">
        <p className="eyebrow">Beyond Borders · Düsseldorf</p>
        <h1>Our Shared Soundtrack</h1>
      </div>
      <div className="records grid gap-12 md:grid-cols-3 md:gap-6 lg:gap-10">
        {playlists.map((item, index) => (
          <PlaylistCard item={item} index={index} key={item.title} />
        ))}
      </div>
    </>
  )
}
