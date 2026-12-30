import { FOCUS_PARTS, type FocusPart } from '../core/inspect.ts';

const LABELS: Record<FocusPart, string> = { body: '全身', face: '顔', hands: '手', boots: '足' };

type Props = {
  active: FocusPart;
  onFocus: (part: FocusPart) => void;
  sheet: boolean;
  onSheet: () => void;
};

export function FocusBar({ active, onFocus, sheet, onSheet }: Props) {
  return (
    <div className="topbar">
      <div className="focus" role="toolbar" aria-label="見る場所">
        {FOCUS_PARTS.map((part) => (
          <button
            key={part}
            type="button"
            aria-pressed={part === active}
            onClick={() => onFocus(part)}
          >
            {LABELS[part]}
          </button>
        ))}
      </div>
      <button type="button" aria-pressed={sheet} onClick={onSheet}>
        デザイン画
      </button>
    </div>
  );
}
