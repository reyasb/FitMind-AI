/**
 * Strict URL validation utilities for user-supplied external recipe image URLs.
 * Allows HTTPS URLs only and rejects non-HTTPS schemes, credentials in URLs,
 * loopback addresses, and private/link-local network ranges.
 */

const MAX_EXTERNAL_IMAGE_URL_LENGTH = 1000;

const PRIVATE_OR_LOOPBACK_HOST_PATTERNS: RegExp[] = [
  /^localhost$/i,
  /^127\.\d{1,3}\.\d{1,3}\.\d{1,3}$/,
  /^0\.0\.0\.0$/,
  /^::1$/,
  /^\[::1\]$/,
  /^10\.\d{1,3}\.\d{1,3}\.\d{1,3}$/,
  /^192\.168\.\d{1,3}\.\d{1,3}$/,
  /^169\.254\.\d{1,3}\.\d{1,3}$/,
  /^172\.(1[6-9]|2\d|3[0-1])\.\d{1,3}\.\d{1,3}$/,
  /\.local$/i,
  /\.internal$/i,
];

export interface UrlValidationResult {
  valid: boolean;
  sanitizedUrl: string;
  error?: string;
}

/**
 * Validates an external recipe image URL. Empty strings are considered valid
 * (optional image field). Non-empty external URLs MUST use strictly `https://`
 * with a public hostname and length <= 1000 characters.
 */
export function validateExternalHttpsImageUrl(rawUrl?: string | null): UrlValidationResult {
  const trimmed = (rawUrl ?? '').trim();
  if (!trimmed) {
    return { valid: true, sanitizedUrl: '' };
  }

  if (trimmed.length > MAX_EXTERNAL_IMAGE_URL_LENGTH) {
    return {
      valid: false,
      sanitizedUrl: '',
      error: `Image URL must be ${MAX_EXTERNAL_IMAGE_URL_LENGTH} characters or fewer.`,
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      valid: false,
      sanitizedUrl: '',
      error: 'Please enter a valid HTTPS image URL (starting with https://).',
    };
  }

  if (parsed.protocol !== 'https:') {
    return {
      valid: false,
      sanitizedUrl: '',
      error: 'Only secure HTTPS image URLs (https://) are allowed.',
    };
  }

  if (parsed.username || parsed.password) {
    return {
      valid: false,
      sanitizedUrl: '',
      error: 'Image URLs cannot contain embedded credentials.',
    };
  }

  const host = parsed.hostname.toLowerCase();
  if (!host || !host.includes('.')) {
    return {
      valid: false,
      sanitizedUrl: '',
      error: 'Image URL must include a valid public domain name.',
    };
  }

  if (PRIVATE_OR_LOOPBACK_HOST_PATTERNS.some((pattern) => pattern.test(host))) {
    return {
      valid: false,
      sanitizedUrl: '',
      error: 'Private or local network image URLs are not allowed.',
    };
  }

  return { valid: true, sanitizedUrl: parsed.toString() };
}

export function isValidHttpsImageUrl(rawUrl?: string | null): boolean {
  const trimmed = (rawUrl ?? '').trim();
  if (!trimmed) return false;
  return validateExternalHttpsImageUrl(trimmed).valid;
}

/**
 * Validates a recipe image value for client rendering.
 * Allows either a compressed JPEG/PNG/WebP data URL generated from local upload
 * OR a strictly validated external HTTPS image URL.
 */
export function sanitizeClientRecipeImage(rawUrl?: string | null): string {
  const trimmed = (rawUrl ?? '').trim();
  if (!trimmed) return '';
  if (/^data:image\/(?:jpeg|jpg|png|webp);base64,[a-zA-Z0-9+/=]+$/.test(trimmed)) {
    return trimmed;
  }
  const check = validateExternalHttpsImageUrl(trimmed);
  return check.valid ? check.sanitizedUrl : '';
}
