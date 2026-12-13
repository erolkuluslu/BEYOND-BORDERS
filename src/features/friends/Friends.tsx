import { mediaURL } from '../../localBook'
import { useState, useRef } from 'react'
import { ArrowLeft, Plus, Users, Plane, Search, MapPin } from 'lucide-react'
import { memories } from '../../data'
import { RequestChange } from '../create-page/Submit'
import { cityKey, cityLabel, fold, placesFor, monthLabel } from './places'
import { Atlas } from './Atlas'
import type { Memory } from '../../../shared/schema'
import './friends.css'

function Friend({ entry: m }: { entry: Memory }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const src = m.portrait && mediaURL(m.id, m.portrait)
  const location = m.city ? cityLabel(m.city) : m.author.country
  return (
    <article>
      <button className="polaroid" onClick={() => dialog.current?.showModal()}>
        {src ? (
          <img loading="lazy" src={src} alt={'Photo of ' + m.author.name} />
        ) : (
          <span className="no-photo">{m.author.name.slice(0, 1)}</span>
        )}
        <strong>{m.author.name}</strong>
        <small>{location}</small>
      </button>
      <dialog className="friend-detail" ref={dialog} aria-label={m.author.name}>
        <button aria-label="Close" onClick={() => dialog.current?.close()}>
          ×
        </button>
        {src && <img loading="lazy" alt={m.author.name} src={src} />}
        <h2>{m.author.name}</h2>
        <p>{location}</p>
        {m.story && (
          <a className="textlink" href={'#book/page/' + m.id}>
            Read my page
          </a>
        )}
        <RequestChange id={m.id} />
      </dialog>
    </article>
  )
}
export default function Friends({ travel }: { travel: boolean }) {
  const [query, search] = useState('')
  const [month, when] = useState('')
  const [selected, choose] = useState('')
  const now = new Date().toISOString().slice(0, 7)
  const places = placesFor(memories, travel, query, month, now)
  const people = memories.filter(
    (m) =>
      (m.story || m.city || m.portrait) &&
      (!selected || (m.city && cityKey(m.city) === selected)) &&
      fold(m.author.name + ' ' + (m.city ? cityLabel(m.city) : (m.author.country ?? ''))).includes(
        fold(query),
      ),
  )
  const shown = places.filter((p) => !selected || selected === cityKey(p.city))
  const action = travel ? 'Plan a visit' : 'Add my friend card'
  const isEmpty = travel ? !shown.length : !people.length
  const filtered = !!(query || month || selected)
  return (
    <div className="directory">
      <div className="directory-heading">
        <a className="back" href="#book">
          <ArrowLeft size={17} /> Memory Book
        </a>
        <h1>Friends &amp; travel plans</h1>
        <a className="button" href={travel ? '#create/trip' : '#create/friend'}>
          <Plus />
          {action}
        </a>
      </div>
      <div className="places-layout">
        <div>
          <Atlas cities={places.map((p) => p.city)} selected={selected} choose={choose} />
          {places.length > 0 && (
            <div className="city-index">
              {places.map((p) => (
                <button
                  type="button"
                  key={cityKey(p.city)}
                  aria-pressed={selected === cityKey(p.city)}
                  onClick={() => choose(selected === cityKey(p.city) ? '' : cityKey(p.city))}
                >
                  {p.city.name} · {p.people.length}
                </button>
              ))}
            </div>
          )}
        </div>
        <section className="list-panel">
          <div className="view-switch">
            <a href="#book/friends" aria-current={!travel ? 'page' : undefined}>
              <Users size={18} />
              Friends
            </a>
            <a href="#book/trips" aria-current={travel ? 'page' : undefined}>
              <Plane size={18} />
              Planned visits
            </a>
          </div>
          <div className="find">
            <Search size={18} />
            <input
              aria-label="Find a name or city"
              type="search"
              placeholder="Find a name or city"
              value={query}
              onChange={(e) => {
                search(e.target.value)
                choose('')
              }}
            />
          </div>
          {travel && (
            <label className="month">
              Travel month
              <input
                type="month"
                min={now}
                max="2099-12"
                value={month}
                onChange={(e) => {
                  when(e.target.value)
                  choose('')
                }}
              />
            </label>
          )}
          {filtered && (
            <button
              className="textlink"
              onClick={() => {
                when('')
                search('')
                choose('')
              }}
            >
              Clear filters
            </button>
          )}
          {isEmpty ? (
            <div className="empty-list">
              {filtered ? (
                <p role="status">No matches yet. Try another city or name.</p>
              ) : travel ? (
                <>
                  <img width="54" src="./assets/plane.svg" alt="" />
                  <h2>Where shall we meet?</h2>
                  <p>Share a destination and see who else wants to go.</p>
                </>
              ) : (
                <>
                  <img
                    className="snapshot"
                    src="./assets/duesseldorf.webp"
                    alt="Our group in Düsseldorf"
                  />
                  <h2>Who’s where?</h2>
                  <p>Add your city and a favourite funny photo to start our collection.</p>
                </>
              )}
              {!filtered && (
                <a className="textlink" href={travel ? '#create/trip' : '#create/friend'}>
                  {action}
                </a>
              )}
            </div>
          ) : travel ? (
            shown.map(({ city, people }) => (
              <article className="visit" key={cityKey(city)}>
                <h2>
                  <MapPin size={20} />
                  {cityLabel(city)}
                </h2>
                {people
                  .sort((a, b) => (a.trip?.month || 'Z').localeCompare(b.trip?.month || 'Z'))
                  .map((m) => (
                    <div key={m.id}>
                      <strong>{m.author.name}</strong> · {monthLabel(m.trip?.month)}
                      {m.trip?.note && <p>{m.trip.note}</p>}
                      <div className="visit-actions">
                        <a className="textlink" href={'#create/trip/' + m.id}>
                          I’d go too
                        </a>
                        <RequestChange id={m.id} />
                      </div>
                    </div>
                  ))}
              </article>
            ))
          ) : (
            <div className="people">
              {people.map((m) => (
                <Friend key={m.id} entry={m} />
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
