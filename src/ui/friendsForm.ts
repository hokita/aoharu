import { FRIEND_CODE_LENGTH, friendCodeInput } from '@aoharu/life-core';
import {
  addFriendMessage,
  type FriendOutcome,
  type FriendStatus,
  respondFriendMessage,
} from '../core/friendsView';

export interface FriendsFormParts {
  showValue(value: string): void;
  setSubmitLive(live: boolean): void;
  showMessage(message: string): void;
  isCurrent(): boolean;
}

export interface FriendCalls {
  add(code: string): Promise<FriendStatus>;
  respond(from: string, accept: boolean): Promise<FriendStatus>;
}

const settle = (call: Promise<FriendStatus>): Promise<FriendOutcome> =>
  call.then(
    (status) => ({ status }),
    (error: unknown) => ({ error }),
  );

export class FriendsForm {
  private code = '';
  private sending = false;
  private profileOk = false;

  constructor(
    private readonly parts: FriendsFormParts,
    private readonly calls: FriendCalls,
  ) {}

  start(): void {
    this.refresh();
  }

  profileReady(ready: boolean): void {
    this.profileOk = ready;
    this.refresh();
  }

  typed(raw: string): void {
    this.code = friendCodeInput(raw);
    this.parts.showValue(this.code);
    this.refresh();
  }

  async submit(): Promise<void> {
    if (!this.ready()) return;
    this.sending = true;
    this.refresh();
    const outcome = await settle(this.calls.add(this.code));
    if (!this.parts.isCurrent()) return;
    this.sending = false;
    this.parts.showMessage(addFriendMessage(outcome));
    if ('status' in outcome) this.typed('');
    this.refresh();
  }

  async respond(from: string, accept: boolean): Promise<void> {
    const outcome = await settle(this.calls.respond(from, accept));
    if (this.parts.isCurrent()) this.parts.showMessage(respondFriendMessage(outcome));
  }

  private ready(): boolean {
    return this.profileOk && !this.sending && this.code.length === FRIEND_CODE_LENGTH;
  }

  private refresh(): void {
    this.parts.setSubmitLive(this.ready());
  }
}
