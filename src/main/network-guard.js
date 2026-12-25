// Network policy for the app: the renderer makes no network requests at all.
//
// Everything the app needs (code, styles, fonts, icons, Mermaid) is bundled and loaded from
// disk, so any http(s)/ws(s)/ftp request is either a bug or something injected into a diagram.
// We cancel it and count it, so the privacy ledger can report the number and tests can prove it
// stays at zero.
//
// `allowedHosts` is deliberately empty today. A future opt-in feature (for example AI assistance
// against a local or user-supplied endpoint) can add its single configured origin here without
// loosening the rest of the policy.

const LOCAL_SCHEMES = new Set(['file:', 'devtools:', 'data:', 'blob:', 'chrome-extension:']);

/**
 * @param {string} rawUrl
 * @param {{ devServerUrl?: string, allowedHosts?: Iterable<string> }} [options]
 * @returns {boolean} true when the request may proceed
 */
export function isRequestAllowed(rawUrl, options = {}) {
    let url;
    try {
        url = new URL(rawUrl);
    } catch {
        return false;
    }
    if (LOCAL_SCHEMES.has(url.protocol)) return true;

    if (options.devServerUrl) {
        const dev = new URL(options.devServerUrl);
        const sameDevOrigin = url.origin === dev.origin;
        const devSocket =
            (url.protocol === 'ws:' || url.protocol === 'wss:') && url.host === dev.host;
        if (sameDevOrigin || devSocket) return true;
    }

    if (options.allowedHosts) {
        for (const host of options.allowedHosts) {
            if (url.host === host) return true;
        }
    }
    return false;
}

/**
 * Installs the policy on a session and returns a counter of blocked requests.
 * @param {import('electron').Session} session
 * @param {{ devServerUrl?: string, allowedHosts?: Iterable<string> }} [options]
 */
export function installNetworkGuard(session, options = {}) {
    const stats = { blocked: 0 };

    session.webRequest.onBeforeRequest((details, callback) => {
        if (isRequestAllowed(details.url, options)) {
            callback({});
            return;
        }
        stats.blocked += 1;
        callback({ cancel: true });
    });

    // The app never needs camera, microphone, geolocation, notifications and so on.
    session.setPermissionRequestHandler((_webContents, _permission, callback) => callback(false));
    session.setPermissionCheckHandler(() => false);

    return {
        getBlockedCount: () => stats.blocked,
    };
}
