import { useState } from 'react'
import { PLAYER_NAME, PLAYER_PHOTO } from '../config'
import { isPlayerPhotoMissing } from '../lib/photo'
import { AVATAR } from '../lib/sprites'
import { PixelHeart } from './PixelHeart'
import { PixelSprite } from './PixelSprite'

/** Player 1's photo in a stepped pixel frame; a pixel-art avatar until the photo exists. */
export function PlayerPhoto() {
  const [missing, setMissing] = useState(isPlayerPhotoMissing)

  return (
    <div className="px-panel px-panel--pink relative mx-auto size-[136px] min-[400px]:size-[152px]">
      <div className="absolute inset-[4px] overflow-hidden bg-wine-700">
        {missing ? (
          <div className="flex size-full items-end justify-center bg-[radial-gradient(circle_at_50%_40%,#5a1a42,#3d0f2b_70%)]">
            <PixelSprite sprite={AVATAR} size={112} label={`${PLAYER_NAME}, pixel version`} />
          </div>
        ) : (
          <img
            src={PLAYER_PHOTO}
            alt={PLAYER_NAME}
            draggable={false}
            onError={() => setMissing(true)}
            className="size-full object-cover"
          />
        )}
      </div>
      <PixelHeart tone="gold" size={27} className="absolute -right-[14px] -bottom-[14px] animate-beat" />
    </div>
  )
}
