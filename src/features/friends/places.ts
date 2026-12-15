import type { City, Memory } from '../../../shared/schema.ts'

export function fold(value: string) {
  return value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replaceAll('ı', 'i').trim()
}
export const cityKey = (city: City) => fold(city.name) + ',' + fold(city.country)
export const cityLabel = (city: City) => city.name + ', ' + city.country
// "Aalen, Germany · from Bursa, Türkiye" when someone lives away from home.
export function placeLine(m: Pick<Memory, 'city' | 'hometown' | 'author'>) {
  const { city, hometown } = m
  if (city && hometown && cityKey(city) !== cityKey(hometown))
    return cityLabel(city) + ' · from ' + cityLabel(hometown)
  if (city) return cityLabel(city)
  if (hometown) return 'From ' + cityLabel(hometown)
  return m.author.country ?? ''
}
export function monthLabel(month?: string) {
  return month
    ? new Date(month + '-01T00:00:00Z').toLocaleDateString('en-GB', {
        month: 'long',
        year: 'numeric',
        timeZone: 'UTC',
      })
    : 'Flexible dates'
}
export function placesFor(
  records: Memory[],
  travel: boolean,
  search: string,
  month: string,
  now: string,
) {
  const groups = new Map<string, { city: City; people: Memory[] }>()
  for (const entry of records) {
    const city = travel ? entry.trip?.destination : entry.city
    if (!city) continue
    const when = entry.trip?.month
    if (travel && when && (when < now || (month && when !== month))) continue
    if (!fold(entry.author.name + ' ' + cityLabel(city)).includes(fold(search))) continue
    const key = cityKey(city)
    const group = groups.get(key) ?? { city, people: [] }
    group.people.push(entry)
    groups.set(key, group)
  }
  return [...groups.values()].sort((a, b) => a.city.name.localeCompare(b.city.name))
}
