// Password protection helpers for the Unlock PDF and Protect PDF tools.
//
// The plain `pdf-lib` package used by the other tools cannot read or write
// encrypted PDFs, so these two tools use `@cantoo/pdf-lib`, a maintained
// fork of pdf-lib that adds AES-256 encryption/decryption. It is imported
// dynamically so only these two tool pages download it.
//
// Honest limits: unlocking only works when the correct password is
// supplied — nothing here guesses or cracks passwords. Unlocking rebuilds
// the document from its pages, so bookmarks, form fields and document
// metadata of the original may not carry over.

async function loadPdfLib() {
  return import("@cantoo/pdf-lib");
}

/**
 * Check whether a PDF is password protected without decrypting it.
 * Returns { isEncrypted, pageCount } (pageCount is null when encrypted,
 * because page content is not readable before unlocking).
 */
export async function probePdfEncryption(bytes) {
  const { PDFDocument } = await loadPdfLib();
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  return {
    isEncrypted: Boolean(doc.isEncrypted),
    pageCount: doc.isEncrypted ? null : doc.getPageCount(),
  };
}

/**
 * Remove password protection from a PDF whose password is known.
 * Throws an error with message "Password incorrect" for a wrong password.
 * Returns { blob, bytes, pageCount } with the unlocked PDF. The raw bytes
 * let the tool preview the unlocked pages — the original encrypted file
 * cannot be rendered by pdf.js without the password.
 */
export async function unlockPdf(bytes, password) {
  const { PDFDocument } = await loadPdfLib();
  // Decrypt with the supplied password. An empty string is a valid
  // password for permissions-only PDFs, so pass it through as-is.
  const source = await PDFDocument.load(bytes, { password });

  // Saving the decrypted document directly would re-encrypt it, so the
  // unlocked copy is rebuilt page by page into a fresh document.
  const unlocked = await PDFDocument.create();
  const pages = await unlocked.copyPages(source, source.getPageIndices());
  pages.forEach((page) => unlocked.addPage(page));

  const outBytes = await unlocked.save();
  return {
    blob: new Blob([outBytes], { type: "application/pdf" }),
    bytes: outBytes,
    pageCount: unlocked.getPageCount(),
  };
}

/**
 * Add password protection (AES-256) to an unprotected PDF.
 * The same password is used to open the file and as the owner password,
 * matching what most people expect from a "set a password" tool.
 * Returns { blob, pageCount } with the protected PDF.
 */
export async function protectPdf(bytes, password) {
  const { PDFDocument } = await loadPdfLib();
  const doc = await PDFDocument.load(bytes);
  doc.encrypt({
    userPassword: password,
    ownerPassword: password,
    permissions: { printing: "highResolution" },
  });
  const outBytes = await doc.save();
  return {
    blob: new Blob([outBytes], { type: "application/pdf" }),
    pageCount: doc.getPageCount(),
  };
}
