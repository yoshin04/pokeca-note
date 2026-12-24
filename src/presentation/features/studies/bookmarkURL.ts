/** Only standalone HTTP(S) URLs become cards. No network request or metadata fetch. */
export function bookmarkURL(
  text: string,
): { href: string; domain: string } | null {
  const value = text.trim();
  if (
    !/^https?:\/\/[^\s]+$/i.test(value) ||
    Array.from(value).some(
      (c) => c.charCodeAt(0) < 32 || c.charCodeAt(0) === 127,
    )
  )
    return null;
  try {
    const url = new URL(value);
    if (!url.hostname || url.username || url.password) return null;
    return { href: url.href, domain: url.host };
  } catch {
    return null;
  }
}
