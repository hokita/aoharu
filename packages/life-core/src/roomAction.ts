export type RoomAction =
  | { type: 'create' }
  | { type: 'join'; code: string; seat: number; name: string }
  | { type: 'leave' }
  | { type: 'start' }
  | { type: 'spin' }
  | { type: 'advance' }
  | { type: 'choose'; job: string }
  | { type: 'exam' }
  | { type: 'buy' }
  | { type: 'play'; card: string; target?: number; face?: number }
  | { type: 'rest' }
  | { type: 'skip' }
  | { type: 'reset' };
