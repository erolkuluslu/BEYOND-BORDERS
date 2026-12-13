import { useState, useEffect, useRef } from 'react'
import { createRoot } from 'react-dom/client'
import { Feather, Menu, X } from 'lucide-react'
import Home from './features/home/Home'
import Book from './features/memory-book/Book'
import Soundtrack from './features/soundtrack/Soundtrack'
import Create from './features/create-page/Create'
import Friends from './features/friends/Friends'
import Entry from './features/friends/Entry'
import './styles.css'
import { memories } from './data'
import { localBook, restoreLocal } from './localBook'

const screens = {
  home: 'Home',
  soundtrack: 'Our Soundtrack',
  book: 'Our Memory Book',
  create: 'Create a Page',
}
type Screen = keyof typeof screens
function current(): Screen {
  const page = location.hash.slice(1).split('/')[0]
  return Object.hasOwn(screens, page) ? (page as Screen) : 'home'
}

function App() {
  const [hash, setHash] = useState(location.hash)
  const page = current()
  const [, section, record] = hash.split('/')
  const [open, setOpen] = useState(false)
  const [added, setAdded] = useState(false)
  useEffect(() => {
    if (!added) return
    const timeout = window.setTimeout(() => setAdded(false), 6500)
    return () => window.clearTimeout(timeout)
  }, [added])
  const main = useRef<HTMLElement>(null)
  useEffect(() => {
    function onAdded() {
      setAdded(true)
    }
    function navigate() {
      if (!location.hash.startsWith('#book')) setAdded(false)
      setHash(location.hash)
      setOpen(false)
      window.scrollTo(0, 0)
      main.current?.focus({ preventScroll: true })
    }
    window.addEventListener('hashchange', navigate)
    window.addEventListener('entry-added', onAdded)
    return () => {
      window.removeEventListener('hashchange', navigate)
      window.removeEventListener('entry-added', onAdded)
    }
  }, [])
  useEffect(() => {
    document.title = screens[page] + ' · Beyond Borders'
  }, [page])
  return (
    <div
      className={'shell ' + page}
      onKeyDown={(e) => {
        if (e.key === 'Escape') setOpen(false)
      }}
    >
      <header>
        <a className="brand" href="#home" onClick={() => setOpen(false)}>
          <svg viewBox="0 0 84 54" fill="none" stroke="currentColor" aria-hidden="true">
            <path
              strokeDasharray="4 4"
              strokeWidth="1.6"
              d="M1 43Q29 55 31 37C33 21 5 38 27 44Q37 47 49 32"
            />
            <path
              strokeWidth="2"
              strokeLinejoin="round"
              d="M30 19 80 4 63 45 52 27 80 4 47 24Z M47 24l-1 13 6-10m-6 10 10-4"
            />
          </svg>
          Beyond Borders
        </a>
        <button
          className="menu"
          aria-label="Toggle navigation"
          aria-expanded={open}
          aria-controls="nav"
          onClick={() => setOpen(!open)}
        >
          {open ? <X /> : <Menu />}
        </button>
        <nav id="nav" className={open ? 'open' : ''} aria-label="Main">
          {Object.entries(screens).map(([id, label]) => (
            <a
              href={'#' + id}
              key={id}
              onClick={() => setOpen(false)}
              aria-current={page === id ? 'page' : undefined}
              className={id === 'create' ? 'button outline' : 'navlink'}
            >
              {id === 'create' && <Feather size={17} />}
              {label}
            </a>
          ))}
        </nav>
      </header>
      <main tabIndex={-1} ref={main}>
        {added && page === 'book' && (
          <p role="status" className="save-notice">
            {localBook
              ? 'Added to your copy in this browser.'
              : 'Received for automatic publication. Friends will see it once the site updates.'}
          </p>
        )}
        {page === 'home' ? (
          <Home />
        ) : page === 'soundtrack' ? (
          <Soundtrack />
        ) : page === 'book' ? (
          section === 'friends' || section === 'trips' ? (
            <Friends key={hash} travel={section === 'trips'} />
          ) : (
            <Book key={hash} focusId={section === 'page' ? record : undefined} />
          )
        ) : section === 'friend' || section === 'trip' ? (
          <Entry key={hash} travel={section === 'trip'} match={record} />
        ) : (
          <Create />
        )}
      </main>
    </div>
  )
}
restoreLocal(memories)
  .catch(() => {
    const warning = document.createElement('p')
    warning.setAttribute('role', 'alert')
    warning.textContent = 'Some local pages could not be loaded. Check browser storage permissions.'
    document.body.prepend(warning)
  })
  .finally(() => createRoot(document.getElementById('root')!).render(<App />))
