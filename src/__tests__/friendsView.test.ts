import { describe, expect, it, vi } from 'vitest';
import {
  addFriendMessage,
  FRIENDS_NOTICE,
  friendsView,
  openFriendCode,
  respondFriendMessage,
} from '../core/friendsView';

const hiro = { uid: 'u-hiro', name: 'ひろ' };
const sakura = { uid: 'u-sakura', name: 'さくら' };
const kai = { uid: 'u-kai', name: 'かい' };
const loaded = { code: 'K7QM2XPA', codeFailed: false, listFailed: false };

describe('friendsView', () => {
  it('counts friends in the heading', () => {
    const view = friendsView({ ...loaded, friends: [hiro, sakura], requests: [] });

    expect(view.heading).toBe('ともだち 2にん');
  });

  it('lists requests first, then friends', () => {
    const view = friendsView({ ...loaded, friends: [hiro], requests: [kai] });

    expect(view.rows).toEqual([
      { uid: 'u-kai', name: 'かい', kind: 'request' },
      { uid: 'u-hiro', name: 'ひろ', kind: 'friend' },
    ]);
  });

  it('says it is loading until the list arrives, without a count', () => {
    const view = friendsView({ ...loaded, code: null, friends: null, requests: [] });

    expect(view.heading).toBe('ともだち');
    expect(view.code).toBe('よみこみちゅう…');
    expect(view.status).toBe('よみこみちゅう…');
  });

  it('says what to do when there is nobody yet', () => {
    expect(friendsView({ ...loaded, friends: [], requests: [] }).status).toBe(
      'コードを おしえあって ともだちになろう',
    );
  });

  it('says when the list or the code could not be loaded', () => {
    const view = friendsView({
      code: null,
      codeFailed: true,
      listFailed: true,
      friends: null,
      requests: [],
    });

    expect(view.code).toBe('コードを よみこめませんでした');
    expect(view.status).toBe('ともだちを よみこめませんでした');
  });

  it('offers a retry only when the code failed to load', () => {
    expect(friendsView({ ...loaded, friends: [], requests: [] }).retryCode).toBe(false);
    expect(
      friendsView({ ...loaded, code: null, codeFailed: true, friends: [], requests: [] }).retryCode,
    ).toBe(true);
  });

  it('warns that clearing this browser loses the friends', () => {
    expect(friendsView({ ...loaded, friends: [], requests: [] }).notice).toBe(FRIENDS_NOTICE);
    expect(FRIENDS_NOTICE).toBe('このブラウザのデータをけすと ともだちも きえます');
  });
});

const failure = (code: string, message = code) =>
  Object.assign(new Error(message), { code: `functions/${code}` });

describe('addFriendMessage', () => {
  it('confirms a request or an existing friendship', () => {
    expect(addFriendMessage({ status: 'requested' })).toBe('しんせいしました');
    expect(addFriendMessage({ status: 'friends' })).toBe('もう ともだちです');
  });

  it('names an unknown code and your own code', () => {
    expect(addFriendMessage({ error: failure('not-found') })).toBe('コードが みつかりません');
    expect(addFriendMessage({ error: failure('failed-precondition', 'cannot add yourself') })).toBe(
      'じぶんの コードです',
    );
  });

  it('says your profile is not ready, not that the code is yours, when the server has no profile', () => {
    expect(addFriendMessage({ error: failure('failed-precondition', 'no profile') })).toBe(
      'じゅんびが できていません。コードを よみこみなおしてね',
    );
  });

  it('asks to try again on anything else', () => {
    expect(addFriendMessage({ error: new Error('offline') })).toBe(
      'しんせいできませんでした。もういちど ためしてね',
    );
  });
});

describe('respondFriendMessage', () => {
  it('stays quiet when the answer went through', () => {
    expect(respondFriendMessage({ status: 'friends' })).toBe('');
    expect(respondFriendMessage({ status: 'declined' })).toBe('');
  });

  it('says when either side is full, else asks to try again', () => {
    expect(respondFriendMessage({ error: failure('resource-exhausted') })).toBe(
      'ともだちが いっぱいです',
    );
    expect(respondFriendMessage({ error: new Error('offline') })).toBe(
      'うまく いきませんでした。もういちど ためしてね',
    );
  });
});

describe('openFriendCode', () => {
  it('makes sure the profile exists under your name and old id before showing the code', async () => {
    const ensureProfile = vi.fn(async () => 'K7QM2XPA');

    const code = await openFriendCode({ ensureProfile, name: 'あお', legacyId: 'legacy-1' });

    expect(ensureProfile).toHaveBeenCalledWith('あお', 'legacy-1');
    expect(code).toBe('K7QM2XPA');
  });

  it('signs up a nameless player as ゲスト', async () => {
    const ensureProfile = vi.fn(async () => 'K7QM2XPA');

    await openFriendCode({ ensureProfile, name: '', legacyId: null });

    expect(ensureProfile).toHaveBeenCalledWith('ゲスト', null);
  });
});
