import { createHash } from 'node:crypto';

/** The site's version of a body (ADR 0015): the sha-256 of its text, so any change to it, from anyone, gives a new one. */
export const bodyVersion = (body: string) => createHash('sha256').update(body).digest('hex');
