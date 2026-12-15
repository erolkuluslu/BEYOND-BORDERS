import { useState, useEffect } from 'react'
import { MapPin, X } from 'lucide-react'
import { citySchema, type City } from '../../../shared/schema'
import { cityKey, cityLabel, fold } from './places'
import cities from './cities.json'

const aliases: Record<string, string> = {
  koln: 'cologne',
  koeln: 'cologne',
  munchen: 'munich',
  roma: 'rome',
  milano: 'milan',
  londra: 'london',
  prag: 'prague',
  wien: 'vienna',
  lisboa: 'lisbon',
  duesseldorf: 'dusseldorf',
  venezia: 'venice',
  firenze: 'florence',
  napoli: 'naples',
}
export function CityField({
  label,
  city,
  change,
}: {
  label: string
  city?: City
  change: (value?: City) => void
}) {
  const [query, write] = useState('')
  const [online, load] = useState<City[]>([])
  const [message, notify] = useState('')
  const [busy, wait] = useState(false)
  const term = fold(query)
  const key = aliases[term] || term
  const local = cities.filter((c) => fold(cityLabel(c)).startsWith(key))
  const options = [...new Map([...online, ...local].map((c) => [cityKey(c), c])).values()].slice(0, 7)
  const reset = () => {
    write('')
    load([])
    notify('')
  }
  // Look further automatically when the built-in list has no match, e.g. smaller towns.
  const missing = term.length >= 3 && !local.length && !online.length && !message
  useEffect(() => {
    if (!missing) return
    const timer = window.setTimeout(() => void search(), 600)
    return () => window.clearTimeout(timer)
  }, [missing, query])
  async function search() {
    wait(true)
    notify('Looking up cities…')
    try {
      const response = await fetch(
        'https://geocoding-api.open-meteo.com/v1/search?count=10&language=en&name=' +
          encodeURIComponent(query.trim()),
        { credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(9000) },
      )
      if (!response.ok) throw Error()
      const result = await response.json()
      const matches: City[] = []
      for (const row of result.results ?? []) {
        if (!row.feature_code?.startsWith('PPL')) continue
        const data = citySchema.safeParse({
          name: row.name,
          country: row.country,
          lat: Math.round(row.latitude * 100) / 100,
          lon: Math.round(row.longitude * 100) / 100,
        })
        if (data.success) matches.push(data.data)
      }
      load(matches)
      notify(matches.length ? '' : 'No other cities found. Try the local spelling.')
    } catch {
      notify('City search is offline. Try a nearby city from the list.')
    } finally {
      wait(false)
    }
  }
  return (
    <div className="city-field">
      {city ? (
        <div className="chosen">
          <MapPin size={18} />
          <span>
            {label} · {cityLabel(city)}
          </span>
          <button
            type="button"
            aria-label={'Clear ' + label}
            onClick={() => {
              change()
              reset()
            }}
          >
            <X size={18} />
          </button>
        </div>
      ) : (
        <>
          <label>
            {label}
            <input
              type="search"
              autoComplete="off"
              readOnly={busy}
              placeholder="Start typing a city…"
              value={query}
              onChange={(e) => {
                reset()
                e.currentTarget.setCustomValidity(
                  e.target.value.trim() ? 'Choose a city from the suggestions or clear this field.' : '',
                )
                write(e.target.value)
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  if (options.length === 1 && term) {
                    change(options[0])
                    reset()
                  }
                }
              }}
            />
          </label>
          {term && (
            <div className="city-options">
              {options.map((c) => (
                <button
                  type="button"
                  key={cityKey(c)}
                  disabled={busy}
                  onClick={() => {
                    change(c)
                    reset()
                  }}
                >
                  {cityLabel(c)}
                </button>
              ))}
              {term.length >= 2 && (
                <button className="textlink" type="button" onClick={search} disabled={busy}>
                  Find more cities via Open-Meteo
                </button>
              )}
              {message && <small role="status">{message}</small>}
              {!!online.length && (
                <small>
                  City data from{' '}
                  <a
                    className="textlink"
                    target="_blank"
                    rel="noreferrer"
                    href="https://www.geonames.org/"
                  >
                    GeoNames
                  </a>{' '}
                  via{' '}
                  <a
                    className="textlink"
                    target="_blank"
                    rel="noreferrer"
                    href="https://open-meteo.com/en/docs/geocoding-api"
                  >
                    Open-Meteo
                  </a>
                </small>
              )}
            </div>
          )}
        </>
      )}
    </div>
  )
}
