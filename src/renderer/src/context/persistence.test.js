import { describe, expect, it } from 'vitest';
import { loadPersistedState, savePersistedState } from './persistence';
import { DiagramType } from './enumerations';

describe('persistence', () => {
    it('reads back what was saved', () => {
        const state = {
            code: ['pie', '"a" : 1'],
            config: { theme: 'dark' },
            type: DiagramType.PIE_CHART,
            selected: 6,
        };
        savePersistedState(state);
        expect(loadPersistedState()).toEqual(state);
    });

    it('returns nothing when storage is empty', () => {
        expect(loadPersistedState()).toEqual({});
    });

    it('does not store the string "undefined" for an unset selection', () => {
        localStorage.setItem('selected', 'undefined');
        savePersistedState({ code: ['pie'], selected: undefined });
        expect(localStorage.getItem('selected')).toBeNull();
    });

    it('ignores malformed entries and keeps the good ones', () => {
        localStorage.setItem('code', '{not json');
        localStorage.setItem('config', '[1,2]');
        localStorage.setItem('type', JSON.stringify('not_a_type'));
        localStorage.setItem('selected', JSON.stringify(-2));
        expect(loadPersistedState()).toEqual({});

        localStorage.setItem('code', JSON.stringify(['graph TD']));
        expect(loadPersistedState()).toEqual({ code: ['graph TD'] });
    });

    it('rejects code that is not a list of strings', () => {
        localStorage.setItem('code', JSON.stringify([1, 2]));
        expect(loadPersistedState().code).toBeUndefined();
        localStorage.setItem('code', JSON.stringify([]));
        expect(loadPersistedState().code).toBeUndefined();
    });

    it('survives storage that throws', () => {
        const broken = {
            getItem: () => {
                throw new Error('denied');
            },
            setItem: () => {
                throw new Error('full');
            },
            removeItem: () => {},
        };
        expect(loadPersistedState(broken)).toEqual({});
        expect(() => savePersistedState({ code: ['x'] }, broken)).not.toThrow();
    });
});
