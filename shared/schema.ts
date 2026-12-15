import { z } from 'zod'

const plain = (max: number) =>
  z
    .string()
    .trim()
    .min(1)
    .max(max)
    .refine(
      (s) => !/[<>\u0000-\u0008\u000B-\u001F\u007F]/.test(s),
      'Use plain text without angle brackets.',
    )
const id = z.string().regex(/^memory-(?:[0-9]{3,8}|[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})$/)
export const track =
  /^https:\/\/open\.spotify\.com\/(?:intl-[a-z]{2}\/)?track\/([a-zA-Z0-9]{22})(?:\?[^#\s<>]*)?$/
const media = z.discriminatedUnion('type', [
  z
    .object({
      type: z.literal('image'),
      src: z.string().regex(/^photo-0[123]\.webp$/),
      caption: plain(120).optional(),
    })
    .strict(),
  z
    .object({ type: z.literal('video'), src: z.literal('video.mp4'), caption: plain(120).optional() })
    .strict(),
])
export const citySchema = z
  .object({
    name: plain(80),
    country: plain(80),
    lat: z.number().min(-90).max(90).multipleOf(0.01),
    lon: z.number().min(-180).max(180).multipleOf(0.01),
  })
  .strict()
export type City = z.infer<typeof citySchema>
const tripSchema = z
  .object({
    destination: citySchema,
    month: z
      .string()
      .regex(/^20\d\d-(0[1-9]|1[0-2])$/)
      .optional(),
    note: plain(180).optional(),
  })
  .strict()
export type Trip = z.infer<typeof tripSchema>
// The exchange itself. Pages without their own dates show this range.
export const programmeDates = { from: '2026-11-30', to: '2026-12-09' }
const datesSchema = z
  .object({ from: z.string().date(), to: z.string().date() })
  .strict()
  .refine((d) => d.from <= d.to, 'The end date must not be before the start date.')
export type Dates = z.infer<typeof datesSchema>
export function formatDates({ from, to }: Dates) {
  const part = (iso: string, options: Intl.DateTimeFormatOptions) =>
    new Date(iso + 'T00:00:00Z').toLocaleDateString('en-GB', { ...options, timeZone: 'UTC' })
  const full = { day: 'numeric', month: 'long', year: 'numeric' } as const
  if (from === to) return part(from, full)
  const sameYear = from.slice(0, 4) === to.slice(0, 4)
  const sameMonth = sameYear && from.slice(5, 7) === to.slice(5, 7)
  const start = sameMonth
    ? part(from, { day: 'numeric' })
    : part(from, sameYear ? { day: 'numeric', month: 'long' } : full)
  return start + ' – ' + part(to, full)
}
const draft = z
  .object({
    author: z.object({ name: plain(50), country: plain(50).optional() }).strict(),
    title: plain(90).optional(),
    story: plain(2000).optional(),
    dates: datesSchema.optional(),
    city: citySchema.optional(),
    hometown: citySchema.optional(),
    portrait: z
      .string()
      .regex(/^photo-0[123]\.webp$/)
      .optional(),
    trip: tripSchema.optional(),
    song: z
      .object({
        title: plain(100),
        artist: plain(100),
        spotifyUrl: z
          .string()
          .max(512)
          .regex(track)
          .transform((url) => 'https://open.spotify.com/track/' + url.match(track)![1]),
      })
      .strict()
      .optional(),
    media: z
      .array(media)
      .max(4)
      .refine((items) => new Set(items.map((item) => item.src)).size === items.length)
      .optional(),
  })
  .strict()
function validEntry(entry: z.infer<typeof draft>) {
  if (entry.portrait && !entry.media?.some((m) => m.type === 'image' && m.src === entry.portrait))
    return false
  if (entry.story) return true
  // A directory card or trip does not create an empty book page or carry hidden media.
  return (
    !!(entry.city || entry.hometown || entry.portrait || entry.trip) &&
    !entry.song &&
    !entry.title &&
    (entry.media ?? []).every((m) => m.src === entry.portrait)
  )
}
export const memorySchema = draft.extend({ id, createdAt: z.string().date() }).refine(validEntry)
export type Memory = z.infer<typeof memorySchema>
export const submissionSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('memory'), memory: draft.refine(validEntry) }).strict(),
  z.object({ kind: z.enum(['correction', 'removal']), id, message: plain(1000) }).strict(),
])
