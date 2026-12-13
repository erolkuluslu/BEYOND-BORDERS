import { GroupPhoto } from '../GroupPhoto'
import { BookOpen, Music2, MapPin, Map } from 'lucide-react'

export default function Home() {
  return (
    <>
      <div className="hero">
        <section>
          <p className="location">
            <MapPin size={16} /> Düsseldorf, Germany <span>✦</span> December 2026
          </p>
          <h1>
            Beyond <br />
            Borders
          </h1>
          <div className="subtitle">
            Our Little Time Capsule
            <svg aria-hidden="true" viewBox="0 0 390 24">
              <path d="M4 20Q126 -1 290 12Q319 14 330 11 M23 22Q144 7 216 12 M348 11Q341 -3 336 6Q333 12 350 22C352 18 372 -2 358 2Q352 3 348 11 M364 16l22 4" />
            </svg>
          </div>
          <p className="tagline">Different people, different songs, one shared memory.</p>
          <div className="actions flex flex-wrap gap-4">
            <a className="button" href="#book">
              <BookOpen />
              Our Memory Book
            </a>
            <a className="button outline" href="#soundtrack">
              <Music2 />
              Our Soundtrack
            </a>
          </div>
          <a className="friends-link" href="#book/friends">
            <Map size={19} /> Friends &amp; travel plans
          </a>
        </section>
        <div className="journal">
          <a href="#book" aria-label="Open our memory book">
            <img
              fetchPriority="high"
              src="./assets/journal.webp"
              alt="Burgundy journal, ticket and dried flowers"
            />
          </a>
          <GroupPhoto />
        </div>
      </div>
      <footer>
        <span />
        See you somewhere, sometime.
        <span />
      </footer>
    </>
  )
}
