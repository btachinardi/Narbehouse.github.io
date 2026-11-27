/** Procedural sound effects. A sound is a list of notes, the same recipe shape as the hub's
 *  SafeAudio built-ins: { t start s, f Hz, f2 end Hz, d length s, type, vol, curve, atk }.
 *  type: sine | triangle | square | saw | noise. Notes render to a WAV data URI, which plays
 *  through SafeAudio's plain <audio> elements (the hub avoids the Web Audio API). */
const RATE = 22050;

function wave(type, phase) {
  const p = phase - Math.floor(phase);
  if (type === 'sine') return Math.sin(p * Math.PI * 2);
  if (type === 'triangle') return 1 - 4 * Math.abs(p - 0.5);
  if (type === 'square') return p < 0.5 ? 0.7 : -0.7;
  if (type === 'saw') return (p * 2 - 1) * 0.7;
  return Math.random() * 2 - 1;
}

export function render(notes) {
  const end = Math.max(...notes.map(n => n.t + n.d)) + 0.02;
  const out = new Float32Array(Math.ceil(end * RATE));
  for (const n of notes) {
    const start = Math.floor(n.t * RATE), len = Math.floor(n.d * RATE);
    const atk = Math.max(1, Math.floor((n.atk ?? 0.004) * RATE)), curve = n.curve ?? 2;
    let phase = 0, low = 0;
    for (let i = 0; i < len && start + i < out.length; i++) {
      const k = i / len, f = n.f2 ? n.f + (n.f2 - n.f) * k : n.f;
      phase += f / RATE;
      let s = wave(n.type || 'sine', phase);
      if (n.type === 'noise') { low += (s - low) * Math.min(1, f / RATE * 6); s = low * 2.2; }
      const env = Math.min(1, i / atk) * Math.pow(1 - k, curve);
      out[start + i] += s * env * (n.vol ?? 0.2);
    }
  }
  return out;
}

export function toWavUri(samples) {
  const bytes = new Uint8Array(44 + samples.length * 2), view = new DataView(bytes.buffer);
  const str = (o, s) => [...s].forEach((c, i) => view.setUint8(o + i, c.charCodeAt(0)));
  str(0, 'RIFF'); view.setUint32(4, 36 + samples.length * 2, true); str(8, 'WAVEfmt ');
  view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
  view.setUint32(24, RATE, true); view.setUint32(28, RATE * 2, true); view.setUint16(32, 2, true); view.setUint16(34, 16, true);
  str(36, 'data'); view.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) view.setInt16(44 + i * 2, Math.max(-1, Math.min(1, samples[i])) * 32767, true);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 4096) bin += String.fromCharCode(...bytes.subarray(i, i + 4096));
  return 'data:audio/wav;base64,' + btoa(bin);
}
