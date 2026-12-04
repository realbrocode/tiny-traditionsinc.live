// End-to-end sealing for per-phone private views.
// Every message in a room travels on one shared broadcast channel, so anyone with the room code
// could read another phone's "private" view. Each phone makes an ECDH key pair and sends its public
// key with hello/sync; the TV derives one AES-GCM key per phone and seals that phone's private view.
// A listener on the channel only ever sees public keys and ciphertext.

export type PublicJwk = JsonWebKey;
export interface Sealed { hpub: PublicJwk; iv: string; ct: string }

const ECDH = { name: 'ECDH', namedCurve: 'P-256' } as const;

export const canSeal = (): boolean => typeof globalThis.crypto !== 'undefined' && Boolean(globalThis.crypto.subtle);

const b64 = (buf: ArrayBuffer | Uint8Array) => {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let s = '';
  for (const x of bytes) s += String.fromCharCode(x);
  return btoa(s);
};
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

export interface KeyPairJwk { pub: PublicJwk; priv: JsonWebKey }

export async function makeKeyPair(): Promise<KeyPairJwk> {
  const kp = await crypto.subtle.generateKey(ECDH, true, ['deriveKey']);
  return { pub: await crypto.subtle.exportKey('jwk', kp.publicKey), priv: await crypto.subtle.exportKey('jwk', kp.privateKey) };
}

const pubKey = (jwk: PublicJwk) => crypto.subtle.importKey('jwk', { kty: jwk.kty, crv: jwk.crv, x: jwk.x, y: jwk.y, ext: true }, ECDH, false, []);
const privKey = (jwk: JsonWebKey) => crypto.subtle.importKey('jwk', jwk, ECDH, false, ['deriveKey']);

/** The shared AES key between my private key and the other side's public key. */
export async function sharedKey(myPriv: JsonWebKey, theirPub: PublicJwk): Promise<CryptoKey> {
  return crypto.subtle.deriveKey({ name: 'ECDH', public: await pubKey(theirPub) }, await privKey(myPriv), { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

export async function seal(key: CryptoKey, hpub: PublicJwk, value: unknown): Promise<Sealed> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(JSON.stringify(value)));
  return { hpub: { kty: hpub.kty, crv: hpub.crv, x: hpub.x, y: hpub.y }, iv: b64(iv), ct: b64(ct) };
}

export async function unseal<T = unknown>(key: CryptoKey, s: Sealed): Promise<T> {
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(s.iv) }, key, unb64(s.ct));
  return JSON.parse(new TextDecoder().decode(pt)) as T;
}

/** A stable fingerprint of a public key, for pinning. */
export const keyId = (jwk: PublicJwk | null | undefined) => (jwk && jwk.x && jwk.y ? `${jwk.x}.${jwk.y}` : '');
