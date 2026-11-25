/** A server id: 12 random bytes in base64url. A `/p/<blob>` link is much longer. */
export const looksPublished = (ref: string): boolean => /^[A-Za-z0-9_-]{16}$/.test(ref);
