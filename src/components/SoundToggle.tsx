import { useSyncExternalStore } from 'react'
import { isMuted, setMuted, sfx, subscribeSound } from '../lib/sound'
import { SPEAKER_OFF, SPEAKER_ON } from '../lib/sprites'
import { PixelButton } from './PixelButton'
import { PixelSprite } from './PixelSprite'

/** Corner mute switch. Sound starts on (unless she muted it herself before). */
export function SoundToggle() {
  const muted = useSyncExternalStore(subscribeSound, isMuted, isMuted)

  const toggle = () => {
    setMuted(!muted)
    if (muted) sfx.blip()
  }

  return (
    <PixelButton
      variant="dark"
      small
      data-dodge-avoid
      onClick={toggle}
      aria-label="Sound"
      aria-pressed={!muted}
      title={muted ? 'Sound off' : 'Sound on'}
      className="fixed right-[max(16px,env(safe-area-inset-right))] bottom-[calc(env(safe-area-inset-bottom)+8px)] z-[70] h-[32px] w-[44px]"
    >
      <PixelSprite sprite={muted ? SPEAKER_OFF : SPEAKER_ON} size={22} />
    </PixelButton>
  )
}
