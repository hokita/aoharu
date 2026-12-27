import type { ThrowHooks } from '../die';
import type { PlaybackHost } from '../playback/host';
import type { EventReveal } from './eventReveal';
import { type LifeTable, myIndex } from './lifeTable';
import type { PanelDeck } from './panelDeck';
import type { TableButtons } from './tableButtons';
import type { TableScreen } from './tableScreen';

export interface PlaybackWiring
  extends Pick<PlaybackHost, 'board' | 'header' | 'event' | 'hand' | 'status' | 'fx'> {
  readonly audio: Pick<PlaybackHost, 'cue'>;
  readonly screen: Pick<
    TableScreen,
    'finishTurn' | 'renderAll' | 'renderStage' | 'syncTokens' | 'showYouRing'
  >;
  readonly buttons: Pick<TableButtons, 'setSpinMode'>;
  readonly deck: Pick<
    PanelDeck,
    'setEventActive' | 'setHandActive' | 'setStatusActive' | 'setJobActive' | 'setExamActive'
  >;
  readonly reveal: Pick<EventReveal, 'content' | 'phase'>;
  readonly tumble: { throw(roll: number, hooks: ThrowHooks): void };
  readonly motion: { reduced(): boolean };
}

export function playbackHost(table: LifeTable, wiring: PlaybackWiring): PlaybackHost {
  const { audio, screen, buttons, deck, reveal, tumble, motion } = wiring;
  return {
    get halted() {
      return table.halted;
    },
    get state() {
      return table.state;
    },
    set state(state) {
      table.state = state;
    },
    board: wiring.board,
    header: wiring.header,
    event: wiring.event,
    hand: wiring.hand,
    status: wiring.status,
    fx: wiring.fx,
    reducedMotion: () => motion.reduced(),
    myPlayerIndex: () => myIndex(table),
    cue: (tones) => audio.cue(tones),
    finishTurn: () => screen.finishTurn(),
    renderAll: (state) => screen.renderAll(state),
    renderStage: (state) => screen.renderStage(state),
    syncTokens: (state) => screen.syncTokens(state),
    showYouRing: (square) => screen.showYouRing(square),
    setSpinMode: (mode) => buttons.setSpinMode(mode),
    throwDie: (roll, hooks) => tumble.throw(roll, hooks),
    setEventActive: (active) => deck.setEventActive(active),
    setHandActive: (active) => deck.setHandActive(active),
    setStatusActive: (active) => deck.setStatusActive(active),
    setJobActive: (active) => deck.setJobActive(active),
    setExamActive: (active) => deck.setExamActive(active),
    renderEventContent: (log, state) => reveal.content(log, state),
    renderEventPanel: (log) => reveal.phase(log),
  };
}
