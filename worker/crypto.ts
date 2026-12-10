/**
 * Passwort-Hashing (PBKDF2-SHA-256 über WebCrypto) und Session-Tokens.
 * Workers erlauben maximal 100 000 PBKDF2-Iterationen.
 */
export const PBKDF2_ITERATIONS = 100_000;

const encoder = new TextEncoder();

export const toBase64 = (bytes: ArrayBuffer | Uint8Array): string => {
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let s = "";
  for (const b of arr) s += String.fromCharCode(b);
  return btoa(s);
};

export const fromBase64 = (value: string): Uint8Array =>
  Uint8Array.from(atob(value), (c) => c.charCodeAt(0));

const toHex = (bytes: ArrayBuffer): string =>
  [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, "0")).join("");

export const randomBytes = (length: number): Uint8Array => {
  const arr = new Uint8Array(length);
  crypto.getRandomValues(arr);
  return arr;
};

export const hashPassword = async (
  password: string,
  salt: Uint8Array,
  iterations = PBKDF2_ITERATIONS
): Promise<string> => {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(password),
    "PBKDF2",
    false,
    ["deriveBits"]
  );
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations },
    key,
    256
  );
  return toBase64(bits);
};

/** Vergleich in konstanter Zeit, damit die Laufzeit nichts über den Hash verrät. */
export const safeEqual = (a: string, b: string): boolean => {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
};

export const verifyPassword = async (
  password: string,
  saltB64: string,
  iterations: number,
  expectedHash: string
): Promise<boolean> =>
  safeEqual(
    await hashPassword(password, fromBase64(saltB64), iterations),
    expectedHash
  );

/** Zufälliges Session-Token (für das Cookie) */
export const newSessionToken = (): string =>
  toBase64(randomBytes(32)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

/** In der Datenbank liegt nur der SHA-256 des Tokens. */
export const hashToken = async (token: string): Promise<string> =>
  toHex(await crypto.subtle.digest("SHA-256", encoder.encode(token)));
