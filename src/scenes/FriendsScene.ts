import Phaser from 'phaser';
import { type FriendEntry, friendsView, openFriendCode } from '../core/friendsView';
import { legacyClientId } from '../core/legacyClientId';
import { loadPlayerName } from '../core/playerName';
import {
  addFriendOnline,
  ensureProfileOnline,
  respondFriendOnline,
  watchFriends,
} from '../firebase';
import { HEIGHT, WIDTH } from '../gameConfig';
import { mountCodeInput } from '../ui/codeInput';
import { FriendsForm } from '../ui/friendsForm';
import { FRIENDS_LAYOUT } from '../ui/friendsLayout';
import { FriendsList } from '../ui/friendsList';
import { reducedMotionReader } from '../ui/reducedMotion';
import { addBackdropBlur } from '../ui/sheet/blur';
import { addBackLink, addButton, addHeading } from '../ui/sheet/controls';
import { fadeIn } from '../ui/sheet/entrance';
import { bindTap, setHitLive } from '../ui/sheet/hit';
import { CHEVRON_SIZE, drawChevron } from '../ui/sheet/shapes';
import { buildSheet, type Sheet } from '../ui/sheet/sheet';
import { SURFACES } from '../ui/sheet/surface';
import { repaintWhenLoaded, sheetText } from '../ui/sheet/text';
import { drawTitleArt, loadTitleArt, TITLE_ART_KEY } from '../ui/titleArt';
import { TYPE } from '../ui/typeScale';

const L = FRIENDS_LAYOUT;
const RETRY_PAD = 8;

interface FriendsState {
  code: string | null;
  codeFailed: boolean;
  friends: FriendEntry[] | null;
  requests: FriendEntry[];
  listFailed: boolean;
}

interface FriendsTexts {
  heading: Phaser.GameObjects.Text;
  code: Phaser.GameObjects.Text;
  codeHint: Phaser.GameObjects.Text;
  retry: Phaser.GameObjects.Text;
  message: Phaser.GameObjects.Text;
}

export class FriendsScene extends Phaser.Scene {
  private generation = 0;
  private state: FriendsState = FriendsScene.blank();
  private texts!: FriendsTexts;
  private list!: FriendsList;
  private form!: FriendsForm;
  private retryHit!: Phaser.GameObjects.Rectangle;
  private retryChevron!: Phaser.GameObjects.Graphics;

  constructor() {
    super('Friends');
  }

  private static blank(): FriendsState {
    return { code: null, codeFailed: false, friends: null, requests: [], listFailed: false };
  }

  preload(): void {
    loadTitleArt(this);
  }

  create(): void {
    this.generation += 1;
    const generation = this.generation;
    const isCurrent = () => this.sys.isActive() && generation === this.generation;
    this.state = FriendsScene.blank();
    drawTitleArt(this);
    const sheet = this.buildBackdrop();
    const form = this.buildForm(sheet, isCurrent);
    this.form = form;
    this.list = new FriendsList(
      this,
      sheet,
      { answer: (from, accept) => void form.respond(from, accept) },
      (texts) => this.repaint(texts, isCurrent),
    );
    form.start();
    this.render(isCurrent);
    this.fetchCode(isCurrent);
    this.watchList(isCurrent);
  }

  private buildBackdrop(): Sheet {
    const fade = (target: { setAlpha(alpha: number): unknown }) =>
      fadeIn(this, [target], { delay: 0 }, reducedMotionReader(window));
    addBackdropBlur(this, {
      artKey: TITLE_ART_KEY,
      shapes: [{ x: 0, y: L.sheetTop, width: WIDTH, height: HEIGHT - L.sheetTop }],
      webgl: this.renderer.type === Phaser.WEBGL,
    }).forEach(fade);
    const sheet = buildSheet(this, L.sheetTop, 'glass');
    fade(sheet.container);
    return sheet;
  }

  private buildForm(sheet: Sheet, isCurrent: () => boolean): FriendsForm {
    const { ink, mute } = SURFACES.glass;
    const left = sheet.frame.left;
    const caption = (y: number, text: string, color = mute) =>
      sheetText(this, left, y, text, TYPE.caption, color);
    const back = addBackLink(this, sheet, L.backY, 'メニュー', () => this.scene.start('Menu'));
    this.texts = {
      heading: addHeading(this, sheet, L.headingY, ''),
      code: sheetText(this, left, L.codeY, '', TYPE.label, ink),
      codeHint: caption(L.codeHintY, 'このコードを ともだちに おしえてね'),
      retry: sheetText(this, left, L.codeHintY, 'もういちど よみこむ', TYPE.body, ink),
      message: caption(L.messageY, '', ink),
    };
    const { retry } = this.texts;
    this.retryChevron = this.add.graphics();
    const chevronX = left + retry.width + RETRY_PAD + CHEVRON_SIZE / 4;
    drawChevron(
      this.retryChevron,
      { x: chevronX, y: L.codeHintY + retry.height / 2 },
      'right',
      ink,
    );
    this.retryHit = this.add
      .rectangle(
        left,
        L.codeHintY - RETRY_PAD,
        retry.width + 2 * RETRY_PAD + CHEVRON_SIZE,
        retry.height + 2 * RETRY_PAD,
        0x000000,
        0,
      )
      .setOrigin(0, 0);
    bindTap(this.retryHit, () => this.retryCode(isCurrent));
    const statics = [
      caption(L.codeLabelY, 'あなたのコード'),
      caption(L.addLabelY, 'コードで ともだちをふやす'),
      caption(L.noticeY, friendsView(this.state).notice),
    ];
    sheet.container.add([
      this.texts.code,
      this.texts.codeHint,
      retry,
      this.retryChevron,
      this.retryHit,
      this.texts.message,
      ...statics,
    ]);
    const submit = addButton(this, sheet, {
      y: L.submitY,
      label: 'ともだちにする',
      kind: 'primary',
      onTap: () => void form.submit(),
    });
    const input = mountCodeInput(this, L.input, {
      input: (value) => form.typed(value),
      submit: () => void form.submit(),
    });
    const form = new FriendsForm(
      {
        showValue: (value) => input.setValue(value),
        setSubmitLive: (live) => submit.setLive(live),
        showMessage: (message) => this.texts.message.setText(message),
        isCurrent,
      },
      { add: addFriendOnline, respond: respondFriendOnline },
    );
    this.repaint([back.label, submit.label, this.texts.codeHint, retry, ...statics], isCurrent);
    return form;
  }

  private fetchCode(isCurrent: () => boolean): void {
    openFriendCode({
      ensureProfile: ensureProfileOnline,
      name: loadPlayerName(),
      legacyId: legacyClientId(),
    }).then(
      (code) => this.apply({ code }, isCurrent),
      () => this.apply({ codeFailed: true }, isCurrent),
    );
  }

  private retryCode(isCurrent: () => boolean): void {
    this.apply({ codeFailed: false }, isCurrent);
    this.fetchCode(isCurrent);
  }

  private watchList(isCurrent: () => boolean): void {
    const stop = watchFriends(
      ({ friends, requests }) => this.apply({ friends, requests, listFailed: false }, isCurrent),
      () => this.apply({ listFailed: true }, isCurrent),
    );
    this.events.once('shutdown', stop);
  }

  private apply(change: Partial<FriendsState>, isCurrent: () => boolean): void {
    if (!isCurrent()) return;
    this.state = { ...this.state, ...change };
    this.render(isCurrent);
  }

  private render(isCurrent: () => boolean): void {
    const view = friendsView(this.state);
    this.texts.heading.setText(view.heading);
    this.texts.code.setText(view.code);
    this.texts.codeHint.setVisible(!view.retryCode);
    this.texts.retry.setVisible(view.retryCode);
    this.retryChevron.setVisible(view.retryCode);
    setHitLive(this.retryHit, view.retryCode);
    this.form.profileReady(this.state.code !== null);
    this.list.show(view.rows, view.status);
    this.repaint([this.texts.heading, this.texts.code], isCurrent);
  }

  private repaint(texts: Phaser.GameObjects.Text[], isCurrent: () => boolean): void {
    repaintWhenLoaded(texts, isCurrent);
  }
}
