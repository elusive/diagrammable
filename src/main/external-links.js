// Only web links may be handed to the operating system. Anything else (file:, ms-msdt:,
// custom protocol handlers and so on) can launch other programs, so it is refused.

/**
 * @param {unknown} rawUrl
 * @returns {string | null} the normalised URL, or null when it must not be opened
 */
export function toSafeExternalUrl(rawUrl) {
    if (typeof rawUrl !== 'string') return null;
    let url;
    try {
        url = new URL(rawUrl);
    } catch {
        return null;
    }
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    return url.href;
}
