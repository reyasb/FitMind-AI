/**
 * Pure client-side image validation and canvas compression utilities for
 * local-only (on-device) recipe thumbnails and private check-in photos.
 *
 * Uses zero Firebase Cloud Storage dependencies so FitMind AI runs
 * completely on the Firebase Spark (free) plan.
 */

export type AllowedImageMimeType = 'image/jpeg' | 'image/png' | 'image/webp';

export const ALLOWED_IMAGE_MIME_TYPES: readonly AllowedImageMimeType[] = [
  'image/jpeg',
  'image/png',
  'image/webp',
] as const;

export const MAX_RAW_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB raw input guard

export interface LocalImageValidationResult {
  valid: boolean;
  error?: string;
  contentType?: AllowedImageMimeType;
}

export interface CompressedLocalImage {
  dataUrl: string;
  contentType: AllowedImageMimeType;
  sizeBytes: number;
  width: number;
  height: number;
}

export function normalizeAllowedMimeType(
  rawType?: string | null
): AllowedImageMimeType | null {
  const lowered = (rawType || '').toLowerCase().trim();
  if (lowered === 'image/jpeg' || lowered === 'image/jpg') return 'image/jpeg';
  if (lowered === 'image/png') return 'image/png';
  if (lowered === 'image/webp') return 'image/webp';
  return null;
}

export function validateLocalImageFile(file: {
  type?: string;
  size: number;
  name?: string;
}): LocalImageValidationResult {
  const normalizedType = normalizeAllowedMimeType(file.type);
  if (!normalizedType) {
    return {
      valid: false,
      error: 'Unsupported image format. Please choose a JPEG, PNG, or WebP image.',
    };
  }
  if (!Number.isFinite(file.size) || file.size <= 0) {
    return {
      valid: false,
      error: 'The selected image file is empty.',
    };
  }
  if (file.size > MAX_RAW_IMAGE_BYTES) {
    return {
      valid: false,
      error: 'Image exceeds the 10 MB selection limit. Please choose a smaller photo.',
    };
  }
  return { valid: true, contentType: normalizedType };
}

/**
 * Validates and compresses a selected image file into a compact local data URL
 * suitable for private browser-only persistence without any cloud upload.
 */
export async function compressLocalImageFile(
  file: File,
  options?: { maxDimension?: number; quality?: number }
): Promise<CompressedLocalImage> {
  const validation = validateLocalImageFile(file);
  if (!validation.valid || !validation.contentType) {
    throw new Error(validation.error || 'Invalid image file.');
  }

  const maxDimension = options?.maxDimension ?? 960;
  const quality = options?.quality ?? 0.78;
  const targetMime: AllowedImageMimeType =
    validation.contentType === 'image/png' ? 'image/jpeg' : validation.contentType;

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected image file.'));
    reader.onload = () => {
      const sourceDataUrl = String(reader.result || '');
      const img = new Image();
      img.onerror = () => reject(new Error('The selected file is not a valid image.'));
      img.onload = () => {
        const scale = Math.min(1, maxDimension / Math.max(img.width || 1, img.height || 1));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve({
            dataUrl: sourceDataUrl,
            contentType: validation.contentType!,
            sizeBytes: file.size,
            width,
            height,
          });
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const compressedUrl = canvas.toDataURL(targetMime, quality);
        const approxBytes = Math.round((compressedUrl.length * 3) / 4);
        resolve({
          dataUrl: compressedUrl,
          contentType: targetMime,
          sizeBytes: approxBytes,
          width,
          height,
        });
      };
      img.src = sourceDataUrl;
    };
    reader.readAsDataURL(file);
  });
}
