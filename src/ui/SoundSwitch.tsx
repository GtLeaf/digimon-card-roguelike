// 设置里的音效开关。
import { useState } from 'react';
import { Icon } from './icons';
import { setSound, soundOn } from './sound';
import { t } from '../lang';

export function SoundSwitch() {
  const [on, setOn] = useState(soundOn);
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      className="tl-button tl-switch"
      onClick={() => {
        setSound(!on);
        setOn(!on);
      }}
    >
      <Icon name={on ? 'sound' : 'mute'} size={18} /> {t('音效', 'Sound')}
      <i />
    </button>
  );
}
