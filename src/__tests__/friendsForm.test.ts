import { describe, expect, it, vi } from 'vitest';
import type { FriendStatus } from '../core/friendsView';
import { FriendsForm } from '../ui/friendsForm';

function rig(
  options: { add?: () => Promise<FriendStatus>; respond?: () => Promise<FriendStatus> } = {},
) {
  const shown = { value: '', live: true, message: '' };
  let current = true;
  const add = vi.fn(options.add ?? (async () => 'requested' as const));
  const respond = vi.fn(options.respond ?? (async () => 'friends' as const));
  const form = new FriendsForm(
    {
      showValue: (value) => {
        shown.value = value;
      },
      setSubmitLive: (live) => {
        shown.live = live;
      },
      showMessage: (message) => {
        shown.message = message;
      },
      isCurrent: () => current,
    },
    { add, respond },
  );
  form.profileReady(true);
  return { form, shown, add, respond, shutDown: () => (current = false) };
}

describe('FriendsForm', () => {
  it('keeps ともだちにする off and sends nothing until the profile is ready', async () => {
    const { form, shown, add } = rig();
    form.profileReady(false);
    form.typed('K7QM2XPA');
    const waiting = shown.live;

    await form.submit();
    form.profileReady(true);

    expect(waiting).toBe(false);
    expect(add).not.toHaveBeenCalled();
    expect(shown.live).toBe(true);
  });

  it('starts with ともだちにする off', () => {
    const { form, shown } = rig();

    form.start();

    expect(shown.live).toBe(false);
  });

  it('keeps only the code alphabet, upper-cased, eight characters at most', () => {
    const { form, shown } = rig();

    form.typed('k7q-m2xpa9z');

    expect(shown.value).toBe('K7QM2XPA');
  });

  it('turns ともだちにする on only once eight characters are typed', () => {
    const { form, shown } = rig();

    form.typed('K7QM2XP');
    const seven = shown.live;
    form.typed('K7QM2XPA');

    expect([seven, shown.live]).toEqual([false, true]);
  });

  it('sends the code, says it was sent, and clears the input', async () => {
    const { form, shown, add } = rig();
    form.typed('K7QM2XPA');

    await form.submit();

    expect(add).toHaveBeenCalledWith('K7QM2XPA');
    expect([shown.message, shown.value, shown.live]).toEqual(['しんせいしました', '', false]);
  });

  it('keeps the code and names the problem when it fails', async () => {
    const notFound = Object.assign(new Error('unknown code'), { code: 'functions/not-found' });
    const { form, shown } = rig({ add: () => Promise.reject(notFound) });
    form.typed('K7QM2XPA');

    await form.submit();

    expect([shown.message, shown.value, shown.live]).toEqual([
      'コードが みつかりません',
      'K7QM2XPA',
      true,
    ]);
  });

  it('sends nothing before eight characters, and only once while waiting', async () => {
    let release: (status: FriendStatus) => void = () => {};
    const { form, add } = rig({ add: () => new Promise((resolve) => (release = resolve)) });
    form.typed('K7QM');
    await form.submit();
    form.typed('K7QM2XPA');

    const first = form.submit();
    void form.submit();
    release('requested');
    await first;

    expect(add).toHaveBeenCalledTimes(1);
  });

  it('draws nothing when the answer arrives after the sheet has closed', async () => {
    let release: (status: FriendStatus) => void = () => {};
    const { form, shown, shutDown } = rig({
      add: () => new Promise((resolve) => (release = resolve)),
    });
    form.typed('K7QM2XPA');
    const sending = form.submit();

    shutDown();
    release('requested');
    await sending;

    expect([shown.message, shown.value]).toEqual(['', 'K7QM2XPA']);
  });

  it('answers a request and only speaks up when that fails', async () => {
    const full = Object.assign(new Error('full'), { code: 'functions/resource-exhausted' });
    const { form, shown, respond } = rig({ respond: () => Promise.reject(full) });

    await form.respond('u-kai', true);

    expect(respond).toHaveBeenCalledWith('u-kai', true);
    expect(shown.message).toBe('ともだちが いっぱいです');
  });
});
