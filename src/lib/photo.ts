import { PLAYER_PHOTO } from '../config'

type PhotoStatus = 'unknown' | 'loading' | 'ok' | 'missing'

let status: PhotoStatus = PLAYER_PHOTO ? 'unknown' : 'missing'

/** Warms the cache so the photo is ready the moment the pop-up opens. */
export function preloadPlayerPhoto(): void {
  if (status !== 'unknown') return
  status = 'loading'
  const img = new Image()
  img.onload = () => {
    status = img.naturalWidth > 0 ? 'ok' : 'missing'
  }
  img.onerror = () => {
    status = 'missing'
  }
  img.src = PLAYER_PHOTO
}

export const isPlayerPhotoMissing = (): boolean => status === 'missing'
