import { createHash, randomBytes } from 'node:crypto';

/** Device keys: a random secret shown once; only its sha256 is stored. */
export const newKey = () => randomBytes(32).toString('base64url');

export const hashKey = (key: string) => createHash('sha256').update(key).digest('hex');
