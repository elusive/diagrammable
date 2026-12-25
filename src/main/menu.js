import { Menu } from 'electron';
import { basename } from 'path';

/**
 * Builds the native application menu. `actions` holds the callbacks, so this file only decides
 * layout, labels and shortcuts.
 */
export function buildMenu({ actions, recent, isDev, isMac }) {
    const recentItems =
        recent.length === 0
            ? [{ label: 'No recent files', enabled: false }]
            : [
                  ...recent.map((path) => ({
                      label: basename(path),
                      sublabel: path,
                      click: () => actions.openRecent(path),
                  })),
              ];

    const template = [
        {
            label: '&File',
            submenu: [
                { label: '&New Tab', accelerator: 'CmdOrCtrl+N', click: actions.newDocument },
                { label: '&Open\u2026', accelerator: 'CmdOrCtrl+O', click: actions.open },
                { label: 'Open &Recent', submenu: recentItems },
                { type: 'separator' },
                { label: '&Save', accelerator: 'CmdOrCtrl+S', click: actions.save },
                {
                    label: 'Save &As\u2026',
                    accelerator: 'CmdOrCtrl+Shift+S',
                    click: actions.saveAs,
                },
                { type: 'separator' },
                {
                    label: '&Close Tab',
                    accelerator: 'CmdOrCtrl+W',
                    click: actions.closeTab,
                },
                { type: 'separator' },
                isMac ? { role: 'close' } : { role: 'quit', label: 'E&xit' },
            ],
        },
        {
            label: '&Edit',
            submenu: [
                { role: 'undo' },
                { role: 'redo' },
                { type: 'separator' },
                { role: 'cut' },
                { role: 'copy' },
                { role: 'paste' },
                { role: 'selectAll' },
                { type: 'separator' },
                {
                    label: 'Paste Diagram &Definition',
                    accelerator: 'CmdOrCtrl+Shift+V',
                    click: actions.pasteDefinition,
                },
            ],
        },
        {
            label: '&View',
            submenu: [
                { role: 'resetZoom' },
                { role: 'zoomIn' },
                { role: 'zoomOut' },
                { type: 'separator' },
                { role: 'togglefullscreen' },
                ...(isDev ? [{ type: 'separator' }, { role: 'toggleDevTools' }] : []),
            ],
        },
        {
            label: '&Window',
            submenu: [
                {
                    label: '&Next Tab',
                    accelerator: 'Ctrl+Tab',
                    click: actions.nextTab,
                },
                {
                    label: '&Previous Tab',
                    accelerator: 'Ctrl+Shift+Tab',
                    click: actions.previousTab,
                },
                { type: 'separator' },
                { role: 'minimize' },
                { role: 'zoom' },
            ],
        },
        {
            label: '&Help',
            submenu: [
                {
                    label: 'Mermaid syntax guide',
                    click: () => actions.openExternal('https://mermaid.js.org/intro/'),
                },
            ],
        },
    ];
    if (isMac) template.unshift({ role: 'appMenu' });
    return Menu.buildFromTemplate(template);
}
