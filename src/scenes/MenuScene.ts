import Phaser from 'phaser';
import { isDebug } from '../core/debug';
import { GAMES, visibleGames } from '../games';
import {
  DIE_ICON_KEY,
  gamePlateContent,
  linkIconKey,
  linkPlateContent,
} from '../ui/menuPlateContent';
import { MENU_LINKS, menuPlateLayout } from '../ui/menuPlates';
import { reducedMotionReader } from '../ui/reducedMotion';
import { addBackdropBlur } from '../ui/sheet/blur';
import { fadeIn } from '../ui/sheet/entrance';
import { buildPlate } from '../ui/sheet/plate';
import type { Rect } from '../ui/sheet/shapes';
import { repaintWhenLoaded } from '../ui/sheet/text';
import { openTarget } from '../ui/target';
import { drawTitleArt, loadTitleArt, TITLE_ART_KEY } from '../ui/titleArt';

const ICON_PIXELS = 96;
const STAGGER_MS = 80;

type PlateContent = (size: { width: number; height: number }) => {
  objects: Phaser.GameObjects.GameObject[];
  texts: Phaser.GameObjects.Text[];
};

export class MenuScene extends Phaser.Scene {
  constructor() {
    super('Menu');
  }

  private buildGen = 0;

  preload(): void {
    loadTitleArt(this);
    this.loadIcon(DIE_ICON_KEY, 'life-icons/die-5.svg');
    for (const link of MENU_LINKS) this.loadIcon(linkIconKey(link), `life-icons/${link.icon}.svg`);
  }

  create(): void {
    this.buildGen += 1;
    const generation = this.buildGen;
    drawTitleArt(this);

    const entries = visibleGames(GAMES, isDebug(window.location.search));
    const layout = menuPlateLayout(entries.length, MENU_LINKS.length);
    const rects = [...layout.games, ...layout.links];
    const blurs = addBackdropBlur(this, {
      artKey: TITLE_ART_KEY,
      shapes: rects,
      webgl: this.renderer.type === Phaser.WEBGL,
    });

    const plates = [
      ...entries.map((entry, i) =>
        this.plate(
          layout.games[i],
          () => openTarget(this, entry.target),
          (size) => gamePlateContent(this, entry, size),
        ),
      ),
      ...MENU_LINKS.map((link, i) =>
        this.plate(
          layout.links[i],
          () => openTarget(this, link.target),
          (size) => linkPlateContent(this, link, size),
        ),
      ),
    ];

    const reduced = reducedMotionReader(window);
    plates.forEach((plate, i) => {
      const targets = blurs[i] === undefined ? [plate.container] : [plate.container, blurs[i]];
      fadeIn(this, targets, { delay: i * STAGGER_MS }, reduced);
    });
    repaintWhenLoaded(
      plates.flatMap((plate) => plate.texts),
      () => this.sys.isActive() && generation === this.buildGen,
    );
  }

  private loadIcon(key: string, url: string): void {
    if (!this.textures.exists(key))
      this.load.svg(key, url, { width: ICON_PIXELS, height: ICON_PIXELS });
  }

  private plate(rect: Rect, onTap: () => void, content: PlateContent) {
    const plate = buildPlate(this, rect, 'glass', onTap);
    const { objects, texts } = content(rect);
    plate.container.add(objects);
    return { container: plate.container, texts };
  }
}
