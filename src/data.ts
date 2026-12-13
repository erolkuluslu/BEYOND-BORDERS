import type { Memory } from '../shared/schema'
import type { Playlist } from '../shared/playlists'
export const [memories, playlists]: [Memory[], Playlist[]] = JSON.parse(
  document.getElementById('collection')!.textContent!,
)
