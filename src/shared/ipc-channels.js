// Channel names shared by the main process and the preload script.
// Keep this list short: every entry is part of the renderer's attack surface.
export const Channels = Object.freeze({
    OPEN_EXTERNAL: 'app:open-external',
    BLOCKED_REQUEST_COUNT: 'app:blocked-request-count',
});
