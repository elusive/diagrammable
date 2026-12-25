import { app, BrowserWindow, ipcMain, session, shell } from 'electron';
import { join } from 'path';
import { electronApp, optimizer, is } from '@electron-toolkit/utils';
import icon from '../../resources/icon.png?asset';
import { Channels } from '../shared/ipc-channels';
import { installNetworkGuard } from './network-guard';
import { toSafeExternalUrl } from './external-links';

// Chromium's own background services (component updates, pings, sync) are not needed by an
// offline editor, and each is a potential outbound connection.
for (const flag of ['disable-background-networking', 'disable-component-update', 'no-pings']) {
    app.commandLine.appendSwitch(flag);
}

const devServerUrl = is.dev ? process.env['ELECTRON_RENDERER_URL'] : undefined;

let networkGuard;

function openExternalSafely(rawUrl) {
    const safeUrl = toSafeExternalUrl(rawUrl);
    if (safeUrl) shell.openExternal(safeUrl);
    return safeUrl !== null;
}

function createWindow() {
    const mainWindow = new BrowserWindow({
        width: 1920,
        height: 1080,
        show: false,
        autoHideMenuBar: true,
        ...(process.platform === 'linux' ? { icon } : {}),
        webPreferences: {
            preload: join(__dirname, '../preload/index.js'),
            sandbox: true,
            contextIsolation: true,
            nodeIntegration: false,
            webviewTag: false,
            webSecurity: true,
            allowRunningInsecureContent: false,
        },
    });

    mainWindow.on('ready-to-show', () => {
        mainWindow.show();
    });

    // Links that would open a new window go to the user's browser, if they are web links.
    mainWindow.webContents.setWindowOpenHandler((details) => {
        openExternalSafely(details.url);
        return { action: 'deny' };
    });

    // The app is a single page; it never navigates away from its own bundle.
    mainWindow.webContents.on('will-navigate', (event, url) => {
        const isDevReload = devServerUrl && url.startsWith(devServerUrl);
        if (!isDevReload) {
            event.preventDefault();
            openExternalSafely(url);
        }
    });

    if (devServerUrl) {
        mainWindow.loadURL(devServerUrl);
    } else {
        mainWindow.loadFile(join(__dirname, '../renderer/index.html'));
    }
}

app.whenReady().then(() => {
    electronApp.setAppUserModelId('com.electron');

    networkGuard = installNetworkGuard(session.defaultSession, { devServerUrl });

    ipcMain.handle(Channels.OPEN_EXTERNAL, (event, rawUrl) => {
        if (event.senderFrame !== event.sender.mainFrame) return false;
        return openExternalSafely(rawUrl);
    });
    ipcMain.handle(Channels.BLOCKED_REQUEST_COUNT, () => networkGuard.getBlockedCount());

    // Default open or close DevTools by F12 in development
    // and ignore CommandOrControl + R in production.
    app.on('browser-window-created', (_, window) => {
        optimizer.watchWindowShortcuts(window);
    });

    // Never attach <webview> tags, whatever the page asks for.
    app.on('web-contents-created', (_, contents) => {
        contents.on('will-attach-webview', (event) => event.preventDefault());
    });

    createWindow();

    app.on('activate', function () {
        if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
});

// Quit when all windows are closed, except on macOS.
app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
        app.quit();
    }
});
