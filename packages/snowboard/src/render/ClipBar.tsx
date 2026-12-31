import { useEffect } from 'react';

import { CLIPS, type ClipName } from '../core/clips.ts';
import { clipForKey } from '../debug/flags.ts';

const LABELS: Record<ClipName, string> = {
  stance: '滑走',
  carve_left: '左カーブ',
  carve_right: '右カーブ',
  jump: 'ジャンプ',
  landing: '着地',
  fall: '転倒',
  ready: '待機',
  grab_indy: 'インディ',
  grab_melon: 'メロン',
  grab_nose: 'ノーズ',
  grab_tail: 'テール',
  grind: 'グラインド',
  press_nose: 'ノーズプレス',
  press_tail: 'テールプレス',
  brake: 'ブレーキ',
  wobble: 'ふらつき',
};

type Props = { active: ClipName; onPick: (clip: ClipName) => void };

export function ClipBar({ active, onPick }: Props) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const clip = clipForKey(event.key);
      if (clip) onPick(clip);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onPick]);

  return (
    <div className="clips" role="toolbar" aria-label="アニメーション">
      {CLIPS.map((clip, index) => (
        <button
          key={clip}
          type="button"
          aria-pressed={clip === active}
          aria-keyshortcuts={String(index + 1)}
          onClick={() => onPick(clip)}
        >
          {LABELS[clip]}
        </button>
      ))}
    </div>
  );
}
