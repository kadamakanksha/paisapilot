export const MAX_UPLOAD_PDF_BYTES = 10 * 1024 * 1024; // 10 MB

const PDF_MAGIC = [0x25, 0x50, 0x44, 0x46, 0x2d] as const; // "%PDF-"

export type UploadPrecheckErrorCode =
  | 'pdf_invalid_type'
  | 'pdf_empty_file'
  | 'pdf_too_large'
  | 'pdf_invalid_file';

export type UploadPrecheckResult =
  | { ok: true }
  | { ok: false; code: UploadPrecheckErrorCode };

/**
 * Checks whether the first 1024 bytes contain the "%PDF-" header signature.
 */
export function hasPdfMagicHeader(bytes: Uint8Array): boolean {
  if (bytes.length < PDF_MAGIC.length) return false;
  const limit = Math.min(bytes.length, 1024) - PDF_MAGIC.length;
  for (let i = 0; i <= limit; i++) {
    let matched = true;
    for (let j = 0; j < PDF_MAGIC.length; j++) {
      if (bytes[i + j] !== PDF_MAGIC[j]) {
        matched = false;
        break;
      }
    }
    if (matched) return true;
  }
  return false;
}

/**
 * Synchronous metadata + header validation helper for unit tests and client pre-checks.
 */
export function validatePdfBytes(
  fileName: string,
  mimeType: string,
  bytes: Uint8Array,
  totalSize: number = bytes.byteLength
): UploadPrecheckResult {
  const isPdfName = fileName.toLowerCase().endsWith('.pdf');
  const isPdfMime = mimeType === '' || mimeType === 'application/pdf';
  if (!isPdfName || !isPdfMime) {
    return { ok: false, code: 'pdf_invalid_type' };
  }
  if (totalSize === 0 || bytes.byteLength === 0) {
    return { ok: false, code: 'pdf_empty_file' };
  }
  if (totalSize > MAX_UPLOAD_PDF_BYTES) {
    return { ok: false, code: 'pdf_too_large' };
  }
  if (!hasPdfMagicHeader(bytes)) {
    return { ok: false, code: 'pdf_invalid_file' };
  }
  return { ok: true };
}

/**
 * Client-side PDF pre-check run before uploading to /api/extract.
 * Reads at most the first 1024 bytes to verify the %PDF- magic header.
 */
export async function validatePdfUpload(file: File): Promise<UploadPrecheckResult> {
  const isPdfName = file.name.toLowerCase().endsWith('.pdf');
  const isPdfMime = file.type === '' || file.type === 'application/pdf';
  if (!isPdfName || !isPdfMime) {
    return { ok: false, code: 'pdf_invalid_type' };
  }
  if (file.size === 0) {
    return { ok: false, code: 'pdf_empty_file' };
  }
  if (file.size > MAX_UPLOAD_PDF_BYTES) {
    return { ok: false, code: 'pdf_too_large' };
  }

  try {
    const headerBuffer = await file.slice(0, 1024).arrayBuffer();
    return validatePdfBytes(file.name, file.type, new Uint8Array(headerBuffer), file.size);
  } catch {
    return { ok: false, code: 'pdf_invalid_file' };
  }
}
