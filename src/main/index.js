import {
    app,
    BrowserWindow,
    clipboard,
    ClipboardItem,
    dialog,
    ipcMain,
    Menu,
    screen,
    session,
    shell,
} from 'electron';
import { join } from 'path';
import { electronApp, optimizer, is } from '@electron-toolkit/utils';
import icon from '../../resources/icon.png?asset';
import { Channels } from '../shared/ipc-channels';
import { installNetworkGuard } from './network-guard';
import { toSafeExternalUrl } from './external-links';
import { createDocumentController } from './document-controller';
import { loadWindowState, saveWindowState } from './file-store';
import { createExportService } from './export-service';
import { buildMenu } from './menu';
import { NEW_DOCUMENT_TEXT } from './new-document';

// Chromium's own background services (component updates, pings, sync) are not needed by an
// offline editor, and each is a potential outbound connection.
for (const flag of ['disable-background-networking', 'disable-component-update', 'no-pings']) {
    app.commandLine.appendSwitch(flag);
}

const devServerUrl = is.dev ? process.env['ELECTRON_RENDERER_URL'] : undefined;

let networkGuard;
let documents;
let exporter;
let currentWindow;

const stateFile = (name) => join(app.getPath('userData'), name);

// Image (if any) and text from the system clipboard, for "Paste Diagram Definition".
async function readClipboardForPaste() {
    const result = {};
    for (const item of await clipboard.read()) {
        if (item.types.includes('image/png') && !result.png) {
            result.png = new Uint8Array(await (await item.getType('image/png')).arrayBuffer());
        }
    }
    result.text = await clipboard.readText();
    return result;
}

function installMenu(recent) {
    Menu.setApplicationMenu(
        buildMenu({
            recent,
            isDev: is.dev,
            isMac: process.platform === 'darwin',
            actions: {
                newDocument: () => documents.newDocument(),
                open: () => documents.open(),
                openRecent: (path) => documents.openRecent(path),
                save: () => documents.save(),
                saveAs: () => documents.saveAs(),
                pasteDefinition: () => documents.pasteDefinition(),
                closeTab: () => documents.closeTab(),
                nextTab: () => documents.nextTab(),
                previousTab: () => documents.previousTab(),
                openExternal: openExternalSafely,
            },
        })
    );
}

// Handlers answer only the window's own top frame, and take no paths from the renderer except
// one that must already be in the recent list.
let documentHandlersRegistered = false;
function registerDocumentHandlers() {
    if (documentHandlersRegistered) return;
    documentHandlersRegistered = true;
    const handle = (channel, fn) =>
        ipcMain.handle(channel, (event, ...args) => {
            if (
                event.sender !== currentWindow?.webContents ||
                event.senderFrame !== event.sender.mainFrame
            ) {
                return undefined;
            }
            return fn(...args);
        });
    handle(Channels.DOC_NEW, () => documents.newDocument());
    handle(Channels.DOC_OPEN, () => documents.open());
    handle(Channels.DOC_OPEN_RECENT, (path) => documents.openRecent(path));
    handle(Channels.DOC_PASTE_DEFINITION, () => documents.pasteDefinition());
    handle(Channels.DOC_SWITCH_TAB, (id) => documents.switchTo(id));
    handle(Channels.DOC_CLOSE_TAB, (id) => documents.closeTab(id));
    handle(Channels.DOC_SAVE, () => documents.save());
    handle(Channels.DOC_SAVE_AS, () => documents.saveAs());
    handle(Channels.DOC_SYNC, (content, id) => documents.sync(content, id));
    handle(Channels.DOC_GET_STATE, () => documents.getState());
    handle(Channels.DOC_GET_RECENT, () => documents.getRecent());
    handle(Channels.DOC_GET_DRAFT, () => documents.getDraft());
    handle(Channels.DOC_RESTORE_DRAFT, () => documents.restoreDraft());
    handle(Channels.DOC_DISCARD_DRAFT, () => documents.discardDraft());
    handle(Channels.EXPORT_SAVE, (request) => exporter.save(request));
    handle(Channels.CLIPBOARD_WRITE_IMAGE, (data) => exporter.copyImage(data));
    handle(Channels.CLIPBOARD_WRITE_TEXT, (text) => exporter.copyText(text));
}

function openExternalSafely(rawUrl) {
    const safeUrl = toSafeExternalUrl(rawUrl);
    if (safeUrl) shell.openExternal(safeUrl);
    return safeUrl !== null;
}

async function createWindow() {
    const bounds = await loadWindowState(stateFile('window-state.json'), screen.getAllDisplays(), {
        width: 1600,
        height: 900,
        isMaximized: false,
    });
    const mainWindow = new BrowserWindow({
        width: bounds.width,
        height: bounds.height,
        x: bounds.x,
        y: bounds.y,
        minWidth: 800,
        minHeight: 600,
        show: false,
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
        if (bounds.isMaximized) mainWindow.maximize();
        mainWindow.show();
    });

    let saveBoundsTimer;
    const rememberBounds = () => {
        clearTimeout(saveBoundsTimer);
        saveBoundsTimer = setTimeout(() => {
            if (mainWindow.isDestroyed()) return;
            const isMaximized = mainWindow.isMaximized();
            const normal = mainWindow.getNormalBounds();
            saveWindowState(stateFile('window-state.json'), { ...normal, isMaximized });
        }, 500);
    };
    mainWindow.on('resize', rememberBounds);
    mainWindow.on('move', rememberBounds);
    mainWindow.on('maximize', rememberBounds);
    mainWindow.on('unmaximize', rememberBounds);

    // Closing with unsaved changes asks first; the main process knows the document state.
    let closeConfirmed = false;
    mainWindow.on('close', (event) => {
        if (closeConfirmed) return;
        event.preventDefault();
        documents.confirmClose().then((ok) => {
            if (!ok || mainWindow.isDestroyed()) return;
            closeConfirmed = true;
            mainWindow.close();
        });
    });

    documents = createDocumentController({
        dialog: {
            showOpenDialog: (o) => dialog.showOpenDialog(mainWindow, o),
            showSaveDialog: (o) => dialog.showSaveDialog(mainWindow, o),
            showMessageBox: (o) => dialog.showMessageBox(mainWindow, o),
        },
        files: { recent: stateFile('recent-files.json'), draft: stateFile('draft.json') },
        defaultName: join(app.getPath('documents'), 'diagram.mmd'),
        newDocumentText: () => NEW_DOCUMENT_TEXT,
        setTitle: (title) => {
            if (!mainWindow.isDestroyed()) mainWindow.setTitle(title);
        },
        send: (channel, payload) => {
            if (!mainWindow.isDestroyed()) mainWindow.webContents.send(channel, payload);
        },
        readClipboard: readClipboardForPaste,
        onRecentChanged: (recent) => installMenu(recent),
    });
    documents.init();
    exporter = createExportService({
        dialog: {
            showSaveDialog: (o) => dialog.showSaveDialog(mainWindow, o),
            showMessageBox: (o) => dialog.showMessageBox(mainWindow, o),
        },
        clipboard,
        ClipboardItem,
        createImageItem: (png) =>
            new ClipboardItem({ 'image/png': new Blob([png], { type: 'image/png' }) }),
        defaultDir: () => app.getPath('pictures'),
    });
    currentWindow = mainWindow;
    registerDocumentHandlers();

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
