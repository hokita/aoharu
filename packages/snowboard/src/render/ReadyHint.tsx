type Row = { keys: string; does: string };

const KEYBOARD: Row[] = [
  { keys: '← →', does: '曲がる・空中でスピン・レールでバランス・プレス中にバター' },
  { keys: 'スペース', does: '押して離すとジャンプ・空中で長押しでグラブ' },
  { keys: '↑', does: '雪の上でノーズプレス・キッカーでフロントフリップ' },
  { keys: '↓', does: 'ブレーキ・空中で長押しでグラブ・キッカーでバックフリップ' },
  { keys: 'Shift', does: '雪の上でテールプレス' },
];

const TOUCH: Row[] = [
  { keys: '左右', does: '曲がる・空中でスピン・レールでバランス・プレス中にバター' },
  { keys: '上下', does: '雪の上でプレス・キッカーでフリップ' },
  { keys: 'JUMP', does: '押して離すとジャンプ・空中で長押しでグラブ' },
  { keys: 'BRAKE', does: 'ブレーキ・空中で長押しでグラブ' },
];

export function ReadyHint({ touch }: { touch: boolean }) {
  return (
    <div className="hint">
      <p>{touch ? 'スティックかJUMPでスタート' : 'スペースでスタート'}</p>
      <dl>
        {(touch ? TOUCH : KEYBOARD).map((row) => (
          <div key={row.keys}>
            <dt>{row.keys}</dt>
            <dd>{row.does}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
