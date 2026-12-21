/**
 * Video Locker — password-protect a video file entirely in the browser.
 *
 * Locked file format (.docupulce-locked):
 *   magic "DPLK" (4 bytes) | version (1 byte) | salt (16) | base IV (12)
 *   then a sequence of chunks: [4-byte big-endian cipher length][ciphertext]
 *   Chunk 0 is the encrypted JSON metadata { name, type, size }.
 *   Chunks 1..n are the encrypted file bytes (8 MiB of plaintext each).
 *
 * Key: PBKDF2-HMAC-SHA-256 (600,000 iterations) -> AES-256-GCM.
 * Each chunk uses the base IV with its last 4 bytes XORed with the chunk
 * index, so every chunk gets a unique IV under the same key. AES-GCM's
 * authentication tag means a wrong password (or a tampered file) fails
 * loudly instead of producing garbage.
 *
 * Nothing is uploaded: encryption/decryption run locally via WebCrypto.
 * The password is never stored anywhere and cannot be recovered.
 */

const MAGIC = new Uint8Array([0x44, 0x50, 0x4c, 0x4b]); // "DPLK"
const VERSION = 1;
const SALT_BYTES = 16;
const IV_BYTES = 12;
const HEADER_BYTES = MAGIC.length + 1 + SALT_BYTES + IV_BYTES;
const CHUNK_BYTES = 8 * 1024 * 1024;
const PBKDF2_ITERATIONS = 600_000;

export const LOCKED_EXTENSION = ".docupulce-locked";
export const LARGE_FILE_WARNING_BYTES = 250 * 1024 * 1024;

export class WrongPasswordError extends Error {
  constructor() {
    super("Wrong password");
    this.name = "WrongPasswordError";
  }
}

export class NotLockedFileError extends Error {
  constructor() {
    super("Not a DocuPulce locked file");
    this.name = "NotLockedFileError";
  }
}

function subtle() {
  const cryptoObj = globalThis.crypto;
  if (!cryptoObj?.subtle) {
    throw new Error(
      "WebCrypto is not available in this browser, so files cannot be locked or unlocked here."
    );
  }
  return cryptoObj.subtle;
}

async function deriveKey(password, salt) {
  const baseKey = await subtle().importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveKey"]
  );
  return subtle().deriveKey(
    {
      name: "PBKDF2",
      salt,
      iterations: PBKDF2_ITERATIONS,
      hash: "SHA-256",
    },
    baseKey,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  );
}

function chunkIv(baseIv, index) {
  const iv = new Uint8Array(baseIv);
  const view = new DataView(iv.buffer, iv.byteOffset, iv.byteLength);
  view.setUint32(IV_BYTES - 4, view.getUint32(IV_BYTES - 4) ^ index);
  return iv;
}

function lengthPrefix(length) {
  const bytes = new Uint8Array(4);
  new DataView(bytes.buffer).setUint32(0, length);
  return bytes;
}

/** True when the file starts with the DocuPulce locked-file magic. */
export async function isLockedFile(file) {
  if (!file || file.size < HEADER_BYTES) return false;
  const head = new Uint8Array(await file.slice(0, MAGIC.length).arrayBuffer());
  return MAGIC.every((byte, i) => head[i] === byte);
}

/**
 * Encrypt a video (or any file) with a password.
 * Returns a Blob of the locked file. onProgress receives 0..1.
 */
export async function lockFile(file, password, onProgress) {
  const salt = globalThis.crypto.getRandomValues(new Uint8Array(SALT_BYTES));
  const baseIv = globalThis.crypto.getRandomValues(new Uint8Array(IV_BYTES));
  const key = await deriveKey(password, salt);

  const header = new Uint8Array(HEADER_BYTES);
  header.set(MAGIC, 0);
  header[MAGIC.length] = VERSION;
  header.set(salt, MAGIC.length + 1);
  header.set(baseIv, MAGIC.length + 1 + SALT_BYTES);

  const parts = [header];
  const meta = new TextEncoder().encode(
    JSON.stringify({
      name: file.name || "video",
      type: file.type || "application/octet-stream",
      size: file.size,
    })
  );
  const metaCipher = new Uint8Array(
    await subtle().encrypt(
      { name: "AES-GCM", iv: chunkIv(baseIv, 0) },
      key,
      meta
    )
  );
  parts.push(lengthPrefix(metaCipher.length), metaCipher);

  const chunkCount = Math.max(1, Math.ceil(file.size / CHUNK_BYTES));
  for (let i = 0; i < chunkCount; i += 1) {
    const start = i * CHUNK_BYTES;
    const slice = file.slice(start, Math.min(start + CHUNK_BYTES, file.size));
    const plain = new Uint8Array(await slice.arrayBuffer());
    const cipher = new Uint8Array(
      await subtle().encrypt(
        { name: "AES-GCM", iv: chunkIv(baseIv, i + 1) },
        key,
        plain
      )
    );
    parts.push(lengthPrefix(cipher.length), cipher);
    onProgress?.((i + 1) / chunkCount);
  }

  return new Blob(parts, { type: "application/octet-stream" });
}

/**
 * Decrypt a .docupulce-locked file with its password.
 * Returns { blob, name, type } with the original file restored.
 * Throws WrongPasswordError / NotLockedFileError.
 */
export async function unlockFile(file, password, onProgress) {
  if (file.size < HEADER_BYTES) throw new NotLockedFileError();
  const header = new Uint8Array(
    await file.slice(0, HEADER_BYTES).arrayBuffer()
  );
  if (!MAGIC.every((byte, i) => header[i] === byte)) {
    throw new NotLockedFileError();
  }
  if (header[MAGIC.length] !== VERSION) {
    throw new Error(
      "This locked file was made with a newer version of the tool and cannot be opened here yet."
    );
  }
  const salt = header.slice(MAGIC.length + 1, MAGIC.length + 1 + SALT_BYTES);
  const baseIv = header.slice(MAGIC.length + 1 + SALT_BYTES, HEADER_BYTES);
  const key = await deriveKey(password, salt);

  let offset = HEADER_BYTES;
  let chunkIndex = 0;
  let meta = null;
  const plainParts = [];

  while (offset < file.size) {
    if (offset + 4 > file.size) throw new NotLockedFileError();
    const lenBytes = new Uint8Array(
      await file.slice(offset, offset + 4).arrayBuffer()
    );
    const cipherLength = new DataView(
      lenBytes.buffer,
      lenBytes.byteOffset,
      4
    ).getUint32(0);
    offset += 4;
    if (cipherLength === 0 || offset + cipherLength > file.size) {
      throw new NotLockedFileError();
    }
    const cipher = new Uint8Array(
      await file.slice(offset, offset + cipherLength).arrayBuffer()
    );
    offset += cipherLength;

    let plain;
    try {
      plain = new Uint8Array(
        await subtle().decrypt(
          { name: "AES-GCM", iv: chunkIv(baseIv, chunkIndex) },
          key,
          cipher
        )
      );
    } catch {
      // GCM tag mismatch: wrong password, or the file was tampered with.
      throw new WrongPasswordError();
    }

    if (chunkIndex === 0) {
      try {
        meta = JSON.parse(new TextDecoder().decode(plain));
      } catch {
        throw new WrongPasswordError();
      }
    } else {
      plainParts.push(plain);
    }
    chunkIndex += 1;
    onProgress?.(Math.min(1, offset / file.size));
  }

  if (!meta) throw new NotLockedFileError();
  const type = meta.type || "application/octet-stream";
  return {
    blob: new Blob(plainParts, { type }),
    name: meta.name || "video",
    type,
  };
}
