export interface DiagrammableApi {
    /** Opens an http(s) link in the user's browser. Resolves to false if the URL was refused. */
    openExternal(url: string): Promise<boolean>;
    /** Number of network requests the app has blocked this session. Should always be 0. */
    getBlockedRequestCount(): Promise<number>;
}

declare global {
    interface Window {
        api: DiagrammableApi;
    }
}
