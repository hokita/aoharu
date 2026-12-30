import type { FocusPart } from '../core/inspect.ts';

const LABELS: Record<FocusPart, string> = { body: '全身', face: '顔', hands: '手', boots: '足' };

type Props = {
  parts: readonly FocusPart[];
  active: FocusPart;
  onFocus: (part: FocusPart) => void;
  sheet: boolean;
  onSheet: () => void;
};

export function FocusBar({ parts, active, onFocus, sheet, onSheet }: Props) {
  return (
    <div className="topbar">
      {parts.length > 0 && (
        <div className="focus" role="toolbar" aria-label="見る場所">
          {parts.map((part) => (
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
      )}
      <button type="button" aria-pressed={sheet} onClick={onSheet}>
        デザイン画
      </button>
    </div>
  );
}
