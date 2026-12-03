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
export const joinMp3 = (parts) => cleanMp3(Buffer.concat(parts));
