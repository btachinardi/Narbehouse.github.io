/** Sound, through the hub's SafeAudio (plain <audio> elements, no Web Audio API).
 *  Game sounds are synthesised from the recipes in content/effects/; menu sounds are the hub's built-ins. */
import { SOUNDS } from '../content/effects/index.js';
import { render, toWavUri } from '../kit/synth.js';
import { save } from './save.js';

export function createAudio() {
  const SA = window.SafeAudio || null;
  if (SA) {
    for (const [name, recipe] of Object.entries(SOUNDS)) {
      try { SA.preload('mb-' + name, toWavUri(render(recipe()))); } catch (e) { console.warn('Mow Better: sound', name, e); }
    }
    for (const name of ['hover', 'select', 'tick']) SA.preload(name);
    SA.setEnabled(save.get('sfx') !== false);
  }
  return {
    play(name, volume) { if (SA) SA.play('mb-' + name, volume); },
    menu(name) { if (SA) SA.play(name, 0.6); },
    setEnabled(on) { if (SA) SA.setEnabled(!!on); },
  };
}
