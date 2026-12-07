/**
 * Sanitizes an Instagram handle according to canonical rules:
 * - Strips leading '@' characters
 * - Normalizes to lowercase
 * - Retains only letters, numbers, periods, and underscores
 * - Enforces maximum length of 30 characters (matches Instagram limits and v4.2 schema)
 */
export function sanitizeHandle(handle: string): string {
  return (handle || "")
    .trim()
    .toLowerCase()
    .replace(/^@+/, "")
    .replace(/[^a-z0-9._]/g, "")
    .slice(0, 30);
}

/**
 * Validates and normalizes an Instagram profile URL:
 * 1. Parses the URL using the URL constructor.
 * 2. Accepts only HTTPS URLs whose hostname is exactly 'instagram.com' or 'www.instagram.com'.
 * 3. Rejects all other domains, protocols (including HTTP, javascript:, data:), malformed URLs, and relative paths.
 * 4. For rejected or empty URLs, generates a safe Instagram profile URL using the sanitized handle.
 */
export function normalizeUrl(url: string, handle: string): string {
  if (url && typeof url === "string") {
    try {
      const parsed = new URL(url);
      if (
        parsed.protocol === "https:" &&
        (parsed.hostname === "instagram.com" || parsed.hostname === "www.instagram.com")
      ) {
        return parsed.toString();
      }
    } catch {
      // Malformed URL, relative path, or invalid protocol rejected
    }
  }

  const cleanHandle = sanitizeHandle(handle);
  return cleanHandle ? `https://instagram.com/${cleanHandle}` : "https://instagram.com";
}
