import { RENDER_ORDER, stemKey } from './arrangement.ts';
import type { StemMessage } from './stemMessage.ts';
import { renderStem } from './stems.ts';
import { soundMessages } from './trickSounds.ts';

const SOUND_SEED = 31;

for (const message of soundMessages(SOUND_SEED)) {
  self.postMessage(message, { transfer: [message.left.buffer, message.right.buffer] });
}

for (const stem of RENDER_ORDER) {
  const { left, right } = renderStem(stem);
  const message: StemMessage = { key: stemKey(stem), left, right };
  self.postMessage(message, { transfer: [left.buffer, right.buffer] });
}
