// Joins MP3 clips into one clean stream: drops ID3 tags and the Xing/Info header frame each
// clip starts with, so players read the right duration (a constant-bitrate stream with no
// header is timed from its size). Handles MPEG-1 Layer III, which ElevenLabs returns.
const RATES = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320];
const SR = [44100, 48000, 32000];
export function cleanMp3(buf) {
  const out = [];
  let i = 0;
  while (i < buf.length - 4) {
    if (buf.toString('latin1', i, i + 3) === 'ID3') {
      const size = ((buf[i + 6] & 0x7f) << 21) | ((buf[i + 7] & 0x7f) << 14) | ((buf[i + 8] & 0x7f) << 7) | (buf[i + 9] & 0x7f);
      i += 10 + size; continue;
    }
    if (buf[i] === 0xff && (buf[i + 1] & 0xfe) === 0xfa) { // MPEG-1, Layer III
      const br = RATES[buf[i + 2] >> 4], sr = SR[(buf[i + 2] >> 2) & 3], pad = (buf[i + 2] >> 1) & 1;
      if (br && sr) {
        const len = Math.floor((144000 * br) / sr) + pad;
        const frame = buf.subarray(i, i + len);
        const head = frame.toString('latin1', 0, 60);
        if (!head.includes('Xing') && !head.includes('Info')) out.push(frame);
        i += len; continue;
      }
    }
    i++;
  }
  return Buffer.concat(out);
}
const frameLen = (b) => Math.floor((144000 * RATES[b[2] >> 4]) / SR[(b[2] >> 2) & 3]);
// A frame with an all-zero body decodes as silence (no CRC, no padding, same format as the clips).
function silence(like, sec) {
  const head = Buffer.from(like.subarray(0, 4)); head[1] |= 1; head[2] &= ~2;
  const len = Math.floor((144000 * RATES[head[2] >> 4]) / SR[(head[2] >> 2) & 3]);
  const frame = Buffer.alloc(len); head.copy(frame);
  return Buffer.concat(Array(Math.round((sec * SR[(head[2] >> 2) & 3]) / 1152)).fill(frame));
}
// Clips joined with `gap` seconds of real silence between them. Pauses are added here rather
// than with ElevenLabs <break> tags, which sometimes render a short burst of noise.
export function joinMp3(parts, gap = 0) {
  // Each clip ends with encoder padding that players normally trim using the Info header we
  // drop; left in, it can sound like a click or burst. The last 4 frames (0.1s) are silence, so cut them.
  const clean = parts.map((p) => { const c = cleanMp3(p), n = frameLen(c); return c.subarray(0, Math.max(n, c.length - 4 * n)); });
  if (!gap) return Buffer.concat(clean);
  const pause = silence(clean[0], gap);
  return Buffer.concat(clean.flatMap((c, i) => (i ? [pause, c] : [c])));
}
