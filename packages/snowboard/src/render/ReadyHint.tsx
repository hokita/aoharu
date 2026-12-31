type Row = { keys: string; does: string };

const KEYBOARD: Row[] = [
  { keys: '← →', does: '曲がる・空中でスピン・レールでバランス・プレス中にバター' },
  { keys: 'スペース', does: '押して離すとジャンプ・空中で長押しでグラブ' },
  { keys: '↑', does: '雪の上やレールでノーズプレス・キッカーでフロントフリップ' },
  { keys: '↓', does: 'ブレーキ・キッカーでバックフリップ' },
  { keys: 'Shift', does: '雪の上やレールでテールプレス・空中で長押しでグラブ（矢印で種類）' },
];

const TOUCH: Row[] = [
  { keys: '左右', does: '曲がる・空中でスピン・レールでバランス・プレス中にバター' },
  { keys: '上下', does: '雪の上やレールでプレス・キッカーでフリップ' },
  { keys: 'JUMP', does: '押して離すとジャンプ・空中で長押しでグラブ' },
  { keys: 'BRAKE', does: 'ブレーキ・空中ではGRAB（スティックの向きで種類）' },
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
