import type { City } from '../../../shared/schema'
import { cityKey, cityLabel } from './places'
import { useState } from 'react'
import { Globe2, Compass } from 'lucide-react'

const origin = { name: 'Düsseldorf', country: 'Germany', lat: 51.23, lon: 6.78 }
export function Atlas({
  cities,
  selected,
  choose,
}: {
  cities: City[]
  selected: string
  choose: (key: string) => void
}) {
  const [whole, setWhole] = useState(false)
  const pins = [...cities]
  const hasOrigin = pins.some((c) => cityKey(c) === cityKey(origin))
  if (!hasOrigin) pins.push(origin)
  const outsideEurope = pins.some((c) => c.lon < -14 || c.lon > 45 || c.lat < 32 || c.lat > 67)
  const world = whole || outsideEurope
  const area = world ? [-180, 90, 360, 180] : [-18, 70, 68, 41]
  const [west, north, width, height] = area
  const x = (c: City) => (100 * (c.lon - west)) / width
  const y = (c: City) => (100 * (north - c.lat)) / height
  const focused = cities.find((c) => cityKey(c) === selected)
  return (
    <section className="map-frame" aria-label="City map">
      <div className="atlas">
        <img
          className="land"
          src="./assets/atlas.svg"
          alt=""
          style={{
            width: 36000 / width + '%',
            height: 18000 / height + '%',
            left: ((-180 - west) * 100) / width + '%',
            top: ((north - 90) * 100) / height + '%',
          }}
        />
        <svg className="routes" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          {cities.map(
            (c) =>
              cityKey(c) !== cityKey(origin) && (
                <path
                  key={cityKey(c)}
                  d={
                    'M' +
                    x(origin) +
                    ' ' +
                    y(origin) +
                    ' Q ' +
                    (x(c) + x(origin)) / 2 +
                    ' ' +
                    Math.max(3, Math.min(y(c), y(origin)) - 10) +
                    ' ' +
                    x(c) +
                    ' ' +
                    y(c)
                  }
                  vectorEffect="non-scaling-stroke"
                  opacity={focused && focused !== c ? 0.25 : 0.75}
                />
              ),
          )}
        </svg>
        <Compass className="compass" aria-hidden="true" size={40} />
        {pins.map((c) => {
          const home = c === origin
          const active = selected === cityKey(c)
          return (
            <button
              type="button"
              key={cityKey(c)}
              className={'pin ' + (home ? 'origin' : '')}
              title={cityLabel(c)}
              aria-label={home ? 'Düsseldorf · Show all cities' : cityLabel(c)}
              aria-pressed={active}
              style={{ left: x(c) + '%', top: y(c) + '%', zIndex: active ? 4 : home ? 1 : 2 }}
              onClick={() => choose(active || home ? '' : cityKey(c))}
            >
              <span />
              {(active || (!selected && cityKey(c) === cityKey(origin))) && (
                <b style={x(c) > 75 ? { right: '55%' } : x(c) < 25 ? { left: '55%' } : {}}>{c.name}</b>
              )}
            </button>
          )
        })}
      </div>
      <div className="map-note">
        <span>{focused ? cityLabel(focused) : 'It all started in Düsseldorf.'}</span>
        {!outsideEurope && (
          <button
            type="button"
            onClick={() => {
              setWhole(!whole)
              choose('')
            }}
          >
            <Globe2 size={16} />
            {whole ? 'Fit cities' : 'World map'}
          </button>
        )}
      </div>
    </section>
  )
}
