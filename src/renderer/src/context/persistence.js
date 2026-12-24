import { isDiagramType } from './enumerations';

const KEYS = ['code', 'config', 'type', 'selected'];

const readJson = (storage, key) => {
    const raw = storage.getItem(key);
    if (raw === null) return undefined;
    try {
        return JSON.parse(raw);
    } catch {
        return undefined;
    }
};

const isPlainObject = (value) =>
    typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * Reads back what `savePersistedState` stored. Anything missing or malformed is left out, so
 * the caller falls back to its default for that field and a corrupt entry cannot break startup.
 */
export function loadPersistedState(storage = globalThis.localStorage) {
    const restored = {};
    if (!storage) return restored;
    try {
        const code = readJson(storage, 'code');
        if (Array.isArray(code) && code.length > 0 && code.every((l) => typeof l === 'string')) {
            restored.code = code;
        }
        const config = readJson(storage, 'config');
        if (isPlainObject(config)) restored.config = config;
        const type = readJson(storage, 'type');
        if (isDiagramType(type)) restored.type = type;
        const selected = readJson(storage, 'selected');
        if (Number.isInteger(selected) && selected >= 0) restored.selected = selected;
    } catch {
        return {};
    }
    return restored;
}

export function savePersistedState(state, storage = globalThis.localStorage) {
    if (!storage) return;
    try {
        for (const key of KEYS) {
            const value = state[key];
            if (value === undefined) storage.removeItem(key);
            else storage.setItem(key, JSON.stringify(value));
        }
    } catch {
        // storage full or unavailable: the app still works, it just will not remember
    }
}
