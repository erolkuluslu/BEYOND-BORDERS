import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { ArrowLeft, ArrowRight, Feather, List, BookOpen } from 'lucide-react'
import { memories } from '../../data'
import { GroupPhoto } from '../GroupPhoto'
import { Page } from './Page'
import { RequestChange } from '../create-page/Submit'

interface Flip {
  loadFromHTML(pages: HTMLElement[]): void
  on(event: 'flip', handler: (e: { data: number }) => void): void
  flipNext(corner: string): void
  flipPrev(corner: string): void
  turnToPage(index: number): void
  destroy(): void
}
declare global {
  interface Window {
    St?: { PageFlip: new (el: HTMLElement, settings: object) => Flip }
  }
}
function useQuery(query: string) {
  const [matches, set] = useState(() => matchMedia(query).matches)
  useEffect(() => {
    const media = matchMedia(query)
    const update = () => set(media.matches)
    media.addEventListener('change', update)
    return () => media.removeEventListener('change', update)
  }, [query])
  return matches
}

function Cover() {
  return (
    <div className="cover">
      <div>
        <p className="eyebrow">Erasmus+</p>
        <BookOpen size={54} strokeWidth={1} />
        <h2>
          Beyond
          <br />
          Borders
        </h2>
        <p>Our Memory Book</p>
        <small>Düsseldorf · December 2026</small>
      </div>
    </div>
  )
}

function pages() {
  const pages: { label: string; body: ReactNode }[] = [
    { label: 'Front cover', body: <Cover /> },
    {
      label: 'A little note',
      body: (
        <div className="note">
          <GroupPhoto />
          <h2>Dear friends,</h2>
          <p>
            What takes you back to Düsseldorf? A song, a new word, a joke only two of you understood?
          </p>
          <p>Leave it here, in your own words. It doesn’t have to be perfect. It just has to be ours.</p>
          <p className="signature">With love, all of us</p>
        </div>
      ),
    },
  ]
  for (const memory of memories) {
    if (!memory.story) continue
    pages.push({
      label: memory.author.name + (memory.title ? ' — ' + memory.title : ''),
      body: (
        <>
          <Page memory={memory} />
          <RequestChange id={memory.id} />
        </>
      ),
    })
  }
  if (import.meta.env.DEV && new URLSearchParams(location.search).has('sample')) {
    pages.push({
      label: 'Development sample',
      body: (
        <Page
          sample
          memory={{
            id: 'memory-001',
            author: { name: 'Sample author' },
            createdAt: '2026-12-12',
            title: 'Example page',
            story: 'This is a layout example for development. Your message will appear here.',
          }}
        />
      ),
    })
  }
  if (pages.length % 2 === 0) pages.push({ label: 'A page for you', body: <Invite /> })
  pages.push({
    label: 'Until next time',
    body: (
      <div className="end">
        <img width="70" alt="" src="./assets/plane.svg" />
        <h2>
          See you somewhere,
          <br />
          sometime.
        </h2>
        <span>♡</span>
      </div>
    ),
  })
  return pages
}
function Invite() {
  return (
    <div className="end">
      <Feather size={45} />
      <h2>A page for you</h2>
      <a href="#create" className="textlink">
        Create a Page
      </a>
    </div>
  )
}

export default function Book({ focusId }: { focusId?: string }) {
  const single = useQuery('(max-width:760px)')
  const reduced = useQuery('(prefers-reduced-motion: reduce)')
  const step = single ? 1 : 2
  const [leaves] = useState(pages)
  const [dimensions, resize] = useState('')
  // PageFlip can update the inline styles of its old pages after destroy().
  // Give each layout fresh portal targets, especially when motion is disabled.
  const nodes = useMemo(
    () =>
      leaves.map((_, i) => {
        const node = document.createElement('section')
        node.className = 'leaf ' + (i % 2 ? 'right' : 'left')
        if (!i) node.dataset.density = 'hard'
        return node
      }),
    [leaves, reduced, single, dimensions],
  )
  const [current, show] = useState(() => {
    const index = memories.filter((m) => m.story).findIndex((m) => m.id === focusId)
    return index < 0 ? 0 : index + 2
  })
  const start = current - (current % step)
  const host = useRef<HTMLDivElement>(null)
  const api = useRef<Flip | null>(null)
  const finger = useRef<[number, number]>([0, 0])
  const position = useRef(start)
  position.current = start

  useLayoutEffect(() => {
    if (!window.St || reduced) return
    const container = host.current!
    let size = container.clientWidth + 'x' + container.clientHeight
    const observer = new ResizeObserver(() => {
      const next = container.clientWidth + 'x' + container.clientHeight
      if (next !== size) {
        size = next
        resize(next)
      }
    })
    observer.observe(container)
    return () => observer.disconnect()
  }, [reduced])
  // StPageFlip moves these DOM nodes. React portals keep each page interactive
  // without reconciling the library's wrappers and temporary turning surfaces.
  useLayoutEffect(() => {
    const container = host.current!
    const parent = document.createElement('div')
    container.replaceChildren(parent)
    parent.append(...nodes)
    const width = container.clientWidth / step
    const height = container.clientHeight
    if (window.St && !reduced) {
      const flip = new window.St.PageFlip(parent, {
        width,
        height,
        size: 'fixed',
        autoSize: false,
        usePortrait: single,
        useMouseEvents: false,
        startPage: position.current,
        flippingTime: 740,
        showPageCorners: false,
        maxShadowOpacity: 0.42,
      })
      flip.on('flip', (e) => {
        if (parent.isConnected) show(e.data)
      })
      flip.loadFromHTML(nodes)
      api.current = flip
    } else parent.className = 'plain'
    return () => {
      api.current?.destroy()
      api.current = null
      parent.remove()
    }
  }, [nodes, reduced, single, step, dimensions])

  useLayoutEffect(() => {
    for (const [i, node] of nodes.entries()) {
      const visible = i >= start && i < start + step
      node.inert = !visible
      if (!visible) node.querySelectorAll('video').forEach((v) => v.pause())
    }
  }, [nodes, start, step, reduced])

  function go(index: number, animate = false) {
    if (index < 0 || index >= leaves.length) return
    if (api.current) {
      if (!animate) api.current.turnToPage(index)
      else if (index > start) api.current.flipNext('bottom')
      else api.current.flipPrev('bottom')
    } else {
      show(index)
      if (!reduced && animate) {
        const node = nodes[index + (index > start ? step - 1 : 0)]
        node.animate?.(
          [
            {
              transform: 'perspective(1300px) rotateY(' + (index > start ? -84 : 84) + 'deg)',
              filter: 'brightness(.7)',
            },
            { transform: 'none', filter: 'none' },
          ],
          { duration: 450, easing: 'ease-out' },
        )
      }
    }
  }
  return (
    <div
      className="reader"
      role="region"
      aria-label="Memory book"
      tabIndex={0}
      onTouchStart={(e) => {
        const t = e.touches[0]
        finger.current = [t.clientX, t.clientY]
      }}
      onTouchEnd={(e) => {
        if ((e.target as HTMLElement).closest('video,dialog,input,textarea')) return
        const t = e.changedTouches[0],
          dx = t.clientX - finger.current[0],
          dy = t.clientY - finger.current[1]
        if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.6)
          go(start + (dx < 0 ? step : -step), true)
      }}
      onKeyDown={(e) => {
        if ((e.target as HTMLElement).closest('input,textarea,select,dialog,video')) return
        if (e.key === 'ArrowRight') go(start + step, true)
        if (e.key === 'ArrowLeft') go(start - step, true)
      }}
    >
      <div className="reader-heading">
        <h1>Our Memory Book</h1>
        <a className="textlink book-friends" href="#book/friends">
          Friends &amp; travel plans
        </a>
        <label className="contents">
          <List size={18} />
          Contents
          <select
            aria-label="Table of contents"
            value={start}
            onChange={(e) => go(Number(e.target.value))}
          >
            {leaves.map(({ label }, i) => (
              <option value={i} key={i}>
                {i + 1}. {label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="binding" ref={host} />
      {leaves.map(({ body }, i) =>
        createPortal(
          <>
            <div className="leaf-content">{body}</div>
            {i > 0 && <span className="number">{i + 1}</span>}
          </>,
          nodes[i],
          String(i),
        ),
      )}
      <div className="controls">
        <button
          className="icon"
          aria-label="Previous page"
          disabled={start === 0}
          onClick={() => go(start - step, true)}
        >
          <ArrowLeft />
        </button>
        <span aria-live="polite">
          {start + 1}
          {step === 2 ? ' – ' + (start + 2) : ''} of {leaves.length}
        </span>
        <button
          className="icon"
          aria-label="Next page"
          disabled={start + step >= leaves.length}
          onClick={() => go(start + step, true)}
        >
          <ArrowRight />
        </button>
      </div>
    </div>
  )
}
