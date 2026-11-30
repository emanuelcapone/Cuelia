import type { Song } from '../../../../packages/contracts/src/index';

export const FAVORITE_SONG_TAG = 'preferito';

export function isSongFavorite(song: Pick<Song, 'tags'>): boolean {
  return song.tags.some((tag) => tag.toLowerCase() === FAVORITE_SONG_TAG);
}

export function buildUpdatedFavoriteTags(song: Pick<Song, 'tags'>): string[] {
  const currentlyFavorite = isSongFavorite(song);
  if (currentlyFavorite) {
    return song.tags.filter((tag) => tag.toLowerCase() !== FAVORITE_SONG_TAG);
  }
  return [...song.tags, FAVORITE_SONG_TAG];
}

function favoriteBibleStorageKey(workspaceId: string): string {
  return `cuelia:favoriteBible:${workspaceId}`;
}

export function getFavoriteBibleId(workspaceId: string): string {
  try {
    return localStorage.getItem(favoriteBibleStorageKey(workspaceId)) ?? '';
  } catch {
    return '';
  }
}

export function setFavoriteBibleId(workspaceId: string, translationId: string | null): void {
  try {
    if (translationId) {
      localStorage.setItem(favoriteBibleStorageKey(workspaceId), translationId);
    } else {
      localStorage.removeItem(favoriteBibleStorageKey(workspaceId));
    }
  } catch {
    // Ignore storage errors in restricted contexts.
  }
}
