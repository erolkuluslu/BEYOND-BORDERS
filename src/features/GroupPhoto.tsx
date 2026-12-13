import { useRef } from 'react'
import { X } from 'lucide-react'
export function GroupPhoto() {
  const group = useRef<HTMLDialogElement>(null)
  return (
    <>
      <button
        className="group-print"
        aria-label="Enlarge our Düsseldorf group photo"
        onClick={() => group.current?.showModal()}
      >
        <img
          src="./assets/duesseldorf.webp"
          alt="Our Beyond Borders group in Düsseldorf"
          fetchPriority="high"
        />
      </button>
      <dialog
        className="group-photo"
        ref={group}
        aria-label="Our group in Düsseldorf"
        onClick={() => group.current?.close()}
      >
        <button aria-label="Close photograph">
          <X />
        </button>
        <img
          loading="lazy"
          src="./assets/duesseldorf.webp"
          alt="Our Beyond Borders group in Düsseldorf"
        />
        <p>Düsseldorf, December 2026 ♡</p>
      </dialog>
    </>
  )
}
