const te = new TextEncoder(), td = new TextDecoder()
const buf = (u: Uint8Array) => u as unknown as BufferSource

export function b64(u: Uint8Array): string {
  let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000))
  return btoa(s)
}
export const unb64 = (s: string) => Uint8Array.from(atob(s), c => c.charCodeAt(0))

export async function deriveKey(pass: string, salt: Uint8Array): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey('raw', buf(te.encode(pass)), 'PBKDF2', false, ['deriveKey'])
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt: buf(salt), iterations: 600_000, hash: 'SHA-256' },
    base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])
}
export async function encryptBytes(key: CryptoKey, data: Uint8Array): Promise<Uint8Array> {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: buf(iv) }, key, buf(data)))
  const out = new Uint8Array(12 + ct.length); out.set(iv); out.set(ct, 12); return out
}
export async function decryptBytes(key: CryptoKey, data: Uint8Array): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: buf(data.slice(0, 12)) }, key, buf(data.slice(12))))
}
export const encryptText = async (k: CryptoKey, t: string) => b64(await encryptBytes(k, te.encode(t)))
export const decryptText = async (k: CryptoKey, s: string) => td.decode(await decryptBytes(k, unb64(s)))
