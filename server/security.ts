import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';

const BCRYPT_ROUNDS = 12;
const SCRYPT_KEYLEN = 64;

export function hashPassword(password: string): string {
  return bcrypt.hashSync(password, BCRYPT_ROUNDS);
}

export function verifyPassword(password: string, storedHash: string): boolean {
  if (!password || !storedHash) return false;

  // Standard bcrypt hashes ($2a$, $2b$, $2y$ — compatible with Spring Security BCryptPasswordEncoder)
  if (/^\$2[aby]\$\d{2}\$/.test(storedHash)) {
    const normalized = storedHash.startsWith('$2y$')
      ? `$2a$${storedHash.slice(4)}`
      : storedHash;
    return bcrypt.compareSync(password, normalized);
  }

  // Legacy scrypt support for any existing pre-migration rows
  const parts = storedHash.split(':');
  if (parts.length !== 3 || parts[0] !== 'scrypt') {
    return false;
  }
  const [, salt, originalHex] = parts;
  if (!salt || !originalHex) return false;
  const derived = crypto.scryptSync(password, salt, SCRYPT_KEYLEN);
  const original = Buffer.from(originalHex, 'hex');
  if (derived.length !== original.length) return false;
  return crypto.timingSafeEqual(derived, original);
}

export function generateOpaqueToken(): string {
  return crypto.randomBytes(32).toString('hex');
}

export function hashToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export function isStrongPassword(password: string): boolean {
  if (password.length < 8) return false;
  const hasUpper = /[A-Z]/.test(password);
  const hasLower = /[a-z]/.test(password);
  const hasDigit = /\d/.test(password);
  return hasUpper && hasLower && hasDigit;
}

const ALLOWED_IMAGE_PREFIXES = [
  'data:image/png;base64,',
  'data:image/jpeg;base64,',
  'data:image/webp;base64,',
];

export function validateProfilePhoto(value: string | null | undefined): string | null {
  if (!value || value.trim() === '') return null;
  const trimmed = value.trim();
  const hasAllowedPrefix = ALLOWED_IMAGE_PREFIXES.some((prefix) => trimmed.startsWith(prefix));
  if (!hasAllowedPrefix) {
    throw new Error('Profile photo must be a PNG, JPEG, or WebP image.');
  }
  // Rough decoded size limit: 1.5MB
  const base64Part = trimmed.split(',')[1] ?? '';
  const estimatedBytes = Math.floor((base64Part.length * 3) / 4);
  if (estimatedBytes > 1.5 * 1024 * 1024) {
    throw new Error('Profile photo must be smaller than 1.5 MB.');
  }
  // Reject non-base64 chars
  if (!/^[A-Za-z0-9+/=]+$/.test(base64Part)) {
    throw new Error('Invalid image encoding.');
  }
  return trimmed;
}
