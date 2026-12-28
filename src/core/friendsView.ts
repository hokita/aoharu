export interface FriendEntry {
  uid: string;
  name: string;
}

export interface FriendsInput {
  code: string | null;
  codeFailed: boolean;
  friends: FriendEntry[] | null;
  requests: FriendEntry[];
  listFailed: boolean;
}

interface FriendRow extends FriendEntry {
  kind: 'request' | 'friend';
}

export interface FriendsView {
  heading: string;
  code: string;
  rows: FriendRow[];
  status: string;
  notice: string;
  retryCode: boolean;
}

export type FriendStatus = 'requested' | 'friends' | 'declined' | 'removed';
export type FriendOutcome = { status: FriendStatus } | { error: unknown };

export const FRIENDS_NOTICE = 'このブラウザのデータをけすと ともだちも きえます';
const LOADING = 'よみこみちゅう…';
const TRY_AGAIN = 'もういちど ためしてね';
const GUEST_NAME = 'ゲスト';

function statusLine(input: FriendsInput, rows: FriendRow[]): string {
  if (input.listFailed) return 'ともだちを よみこめませんでした';
  if (input.friends === null) return LOADING;
  return rows.length === 0 ? 'コードを おしえあって ともだちになろう' : '';
}

function codeLine(input: FriendsInput): string {
  if (input.code !== null) return input.code;
  return input.codeFailed ? 'コードを よみこめませんでした' : LOADING;
}

export function friendsView(input: FriendsInput): FriendsView {
  const rows: FriendRow[] = [
    ...input.requests.map((entry) => ({ ...entry, kind: 'request' as const })),
    ...(input.friends ?? []).map((entry) => ({ ...entry, kind: 'friend' as const })),
  ];
  return {
    heading: input.friends === null ? 'ともだち' : `ともだち ${input.friends.length}にん`,
    code: codeLine(input),
    rows,
    status: statusLine(input, rows),
    notice: FRIENDS_NOTICE,
    retryCode: input.code === null && input.codeFailed,
  };
}

function failureCode(error: unknown): string | null {
  if (!(error instanceof Error) || !('code' in error) || typeof error.code !== 'string')
    return null;
  return error.code.replace(/^functions\//, '');
}

const OWN_CODE_REASON = 'cannot add yourself';

function addFailureKey(error: unknown): string {
  const code = failureCode(error) ?? '';
  if (code !== 'failed-precondition') return code;
  return error instanceof Error && error.message === OWN_CODE_REASON ? 'own-code' : 'no-profile';
}

const ADD_FAILURES: Record<string, string> = {
  'not-found': 'コードが みつかりません',
  'own-code': 'じぶんの コードです',
  'no-profile': 'じゅんびが できていません。コードを よみこみなおしてね',
};

export function addFriendMessage(outcome: FriendOutcome): string {
  if ('status' in outcome) {
    return outcome.status === 'friends' ? 'もう ともだちです' : 'しんせいしました';
  }
  return ADD_FAILURES[addFailureKey(outcome.error)] ?? `しんせいできませんでした。${TRY_AGAIN}`;
}

export function respondFriendMessage(outcome: FriendOutcome): string {
  if ('status' in outcome) return '';
  if (failureCode(outcome.error) === 'resource-exhausted') return 'ともだちが いっぱいです';
  return `うまく いきませんでした。${TRY_AGAIN}`;
}

export function openFriendCode(deps: {
  ensureProfile: (name: string, legacyId: string | null) => Promise<string>;
  name: string;
  legacyId: string | null;
}): Promise<string> {
  return deps.ensureProfile(deps.name === '' ? GUEST_NAME : deps.name, deps.legacyId);
}
