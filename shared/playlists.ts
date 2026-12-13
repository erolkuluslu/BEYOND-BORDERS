import { z } from 'zod'
export const playlistSchema = z
  .array(
    z
      .object({
        title: z.string().trim().min(1),
        description: z.string().trim().min(1),
        url: z.string(),
        invite: z.string().optional(),
        expires: z.string().optional(),
      })
      .strict(),
  )
  .length(3)
export type Playlist = z.infer<typeof playlistSchema>[number]

export function spotifyLinks(item: Playlist, now = Date.now()) {
  const id = item.url.match(
    /^https:\/\/open\.spotify\.com\/(?:intl-[a-z]{2}\/)?playlist\/([a-zA-Z0-9]{22})(?:\?[^\s#]*)?$/,
  )?.[1]
  if (!id || !item.invite || (item.expires && !(Date.parse(item.expires) > now))) return { id }
  try {
    const url = new URL(item.invite)
    if (
      url.protocol === 'https:' &&
      !url.username &&
      !url.password &&
      !url.port &&
      ((url.hostname === 'open.spotify.com' &&
        url.pathname === '/playlist/' + id &&
        !!url.searchParams.get('pt')) ||
        (url.hostname === 'spotify.link' && /^\/[\w-]+$/.test(url.pathname)))
    ) {
      return { id, invite: url.href }
    }
  } catch {
    // Placeholders and malformed invites leave the listening link available.
  }
  return { id }
}
