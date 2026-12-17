import { useState } from 'react'
import { PLAYER_NAME, PLAYER_PHOTO } from '../config'
import { isPlayerPhotoMissing } from '../lib/photo'
import { AVATAR_MOODS, type AvatarMood } from '../lib/sprites'
import { PixelHeart } from './PixelHeart'
import { PixelSprite } from './PixelSprite'

interface PlayerPhotoProps {
  /** lg: the THINK AGAIN pop-up · sm: the reaction avatar beside a speech box */
  size?: 'lg' | 'sm'
  /** expression of the pixel stand-in shown until the real photo exists */
  mood?: AvatarMood
}

/**
 * Player 1's photo in a stepped pixel frame, or a pixel-art avatar (with a
 * mood) until public/arnav.jpg exists.
 */
export function PlayerPhoto({ size = 'lg', mood = 'smile' }: PlayerPhotoProps) {
  const [missing, setMissing] = useState(isPlayerPhotoMissing)
  const photo = (
    <img
      src={PLAYER_PHOTO}
      alt={PLAYER_NAME}
      draggable={false}
      onError={() => setMissing(true)}
      className="size-full object-cover"
    />
  )

  if (size === 'sm') {
    return (
      <div className="px-mini-frame relative size-[76px] shrink-0 short:size-[60px] lg:size-[104px]">
        <div className="absolute inset-[3px] flex items-end justify-center overflow-hidden bg-[radial-gradient(circle_at_50%_40%,#5a1a42,#3d0f2b_70%)]">
          {missing ? (
            <PixelSprite
              sprite={AVATAR_MOODS[mood]}
              label={`${PLAYER_NAME}, pixel version (${mood})`}
              className="w-[64px] short:w-[48px] lg:w-[96px]"
            />
          ) : (
            photo
          )}
        </div>
        {/* a real photo can't change face, so the love mood gets a beating heart badge */}
        {!missing && mood === 'love' && (
          <PixelHeart tone="gold" size={18} className="absolute -right-[9px] -bottom-[9px] animate-beat" />
        )}
      </div>
    )
  }

  return (
    <div className="px-panel px-panel--pink relative mx-auto size-[136px] min-[400px]:size-[152px]">
      <div className="absolute inset-[4px] overflow-hidden bg-wine-700">
        {missing ? (
          <div className="flex size-full items-end justify-center bg-[radial-gradient(circle_at_50%_40%,#5a1a42,#3d0f2b_70%)]">
            <PixelSprite sprite={AVATAR_MOODS[mood]} size={112} label={`${PLAYER_NAME}, pixel version`} />
          </div>
        ) : (
          photo
        )}
      </div>
      <PixelHeart tone="gold" size={27} className="absolute -right-[14px] -bottom-[14px] animate-beat" />
    </div>
  )
}
