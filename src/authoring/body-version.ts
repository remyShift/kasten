import { createHash } from 'node:crypto';

export const bodyVersion = (body: string) => createHash('sha256').update(body).digest('hex');
