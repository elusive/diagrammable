import { contextBridge, ipcRenderer } from 'electron';
import { Channels } from '../shared/ipc-channels';

// The whole surface the renderer can reach the main process through. Add entries here only
// with a matching handler (and argument validation) in the main process, and a typing in
// index.d.ts. Never expose `ipcRenderer` or any generic send/invoke function.
const api = Object.freeze({
    /** Opens an http(s) link in the user's browser. Resolves to false if the URL was refused. */
    openExternal: (url) => ipcRenderer.invoke(Channels.OPEN_EXTERNAL, String(url)),
    /** Number of network requests the app has blocked this session. Should always be 0. */
    getBlockedRequestCount: () => ipcRenderer.invoke(Channels.BLOCKED_REQUEST_COUNT),
});

contextBridge.exposeInMainWorld('api', api);
