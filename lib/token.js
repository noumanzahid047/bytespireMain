// Answers are never stored in plain text. They travel as an AES-256-GCM token
// encrypted with REPORT_SECRET, which only our server functions hold.
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';

function key() {
  const secret = process.env.REPORT_SECRET;
  if (!secret || secret.length < 32) throw new Error('REPORT_SECRET is not set (needs 32+ characters).');
  return createHash('sha256').update(secret).digest();
}

export function seal(obj) {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', key(), iv);
  const ct = Buffer.concat([c.update(JSON.stringify(obj), 'utf8'), c.final()]);
  return Buffer.concat([iv, ct, c.getAuthTag()]).toString('base64url');
}

export function open(token) {
  if (typeof token !== 'string' || token.length < 40 || token.length > 490) throw new Error('Invalid token.');
  const buf = Buffer.from(token, 'base64url');
  const d = createDecipheriv('aes-256-gcm', key(), buf.subarray(0, 12));
  d.setAuthTag(buf.subarray(buf.length - 16));
  const pt = Buffer.concat([d.update(buf.subarray(12, buf.length - 16)), d.final()]);
  return JSON.parse(pt.toString('utf8'));
}
