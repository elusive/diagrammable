import { describe, expect, it } from 'vitest';
import { AppReducer } from './AppReducer';
import { ActionType, DiagramType } from './enumerations';
import diagrams, { findDiagram } from './diagrams';
import { createInitialState } from './GlobalContext';

const initial = createInitialState();

describe('AppReducer', () => {
    it('UPDATE_CODE replaces the code with a copy of the payload', () => {
        const payload = ['graph LR', 'A --> B'];
        const next = AppReducer(initial, { type: ActionType.UPDATE_CODE, payload });
        expect(next.code).toEqual(payload);
        expect(next.code).not.toBe(payload);
    });

    it('UPDATE_CONFIG replaces the config', () => {
        const payload = { theme: 'dark' };
        expect(AppReducer(initial, { type: ActionType.UPDATE_CONFIG, payload }).config).toBe(
            payload
        );
    });

    it('UPDATE_TYPE sets the diagram type', () => {
        const next = AppReducer(initial, {
            type: ActionType.UPDATE_TYPE,
            payload: DiagramType.PIE_CHART,
        });
        expect(next.type).toBe(DiagramType.PIE_CHART);
    });

    it('UPDATE_SELECTED sets the selected index', () => {
        expect(AppReducer(initial, { type: ActionType.UPDATE_SELECTED, payload: 3 }).selected).toBe(
            3
        );
    });

    it('LOAD_EXAMPLE loads the code, type and index of the example', () => {
        const next = AppReducer(initial, {
            type: ActionType.LOAD_EXAMPLE,
            payload: DiagramType.SEQUENCE_DIAGRAM,
        });
        const example = findDiagram(DiagramType.SEQUENCE_DIAGRAM);
        expect(next.code).toEqual(example.code);
        expect(next.type).toBe(DiagramType.SEQUENCE_DIAGRAM);
        expect(next.selected).toBe(diagrams.indexOf(example));
    });

    it('LOAD_EXAMPLE does not share the example array with the state', () => {
        const next = AppReducer(initial, {
            type: ActionType.LOAD_EXAMPLE,
            payload: DiagramType.FLOW_CHART,
        });
        expect(next.code).not.toBe(findDiagram(DiagramType.FLOW_CHART).code);
    });

    it('LOAD_EXAMPLE with an unknown type leaves the state alone', () => {
        const next = AppReducer(initial, { type: ActionType.LOAD_EXAMPLE, payload: 'nope' });
        expect(next).toBe(initial);
    });

    it('ignores unknown actions', () => {
        expect(AppReducer(initial, { type: 'SOMETHING_ELSE' })).toBe(initial);
    });

    it('does not mutate the previous state', () => {
        const frozen = Object.freeze({ ...initial });
        expect(() =>
            AppReducer(frozen, { type: ActionType.UPDATE_CODE, payload: ['pie'] })
        ).not.toThrow();
    });
});

describe('diagram type names', () => {
    it('every example uses a type from DiagramType, once each', () => {
        const known = Object.values(DiagramType);
        const used = diagrams.map((d) => d.type);
        expect(used.every((t) => known.includes(t))).toBe(true);
        expect(new Set(used).size).toBe(used.length);
        expect(new Set(known).size).toBe(known.length);
    });

    it('has an example for every DiagramType', () => {
        for (const type of Object.values(DiagramType)) {
            expect(findDiagram(type), type).toBeDefined();
        }
    });

    it('LOAD_DOCUMENT replaces the code, detects the type and clears the example selection', () => {
        const next = AppReducer(
            { ...initial, selected: 3 },
            {
                type: ActionType.LOAD_DOCUMENT,
                payload: { content: 'sequenceDiagram\nA->>B: hi\n', id: 7 },
            }
        );
        expect(next.code).toEqual(['sequenceDiagram', 'A->>B: hi', '']);
        expect(next.type).toBe(DiagramType.SEQUENCE_DIAGRAM);
        expect(next.selected).toBeUndefined();
        expect(next.codeDocId).toBe(7);
    });

    it('LOAD_DOCUMENT keeps the type for unknown diagrams and ignores non-text payloads', () => {
        const next = AppReducer(initial, {
            type: ActionType.LOAD_DOCUMENT,
            payload: { content: 'mindmap', id: 2 },
        });
        expect(next.type).toBe(initial.type);
        expect(
            AppReducer(initial, { type: ActionType.LOAD_DOCUMENT, payload: { content: 5 } })
        ).toBe(initial);
    });

    it('SET_DOCUMENT stores the file state', () => {
        const payload = { path: '/a.mmd', name: 'a.mmd', dirty: true };
        expect(AppReducer(initial, { type: ActionType.SET_DOCUMENT, payload }).document).toBe(
            payload
        );
    });

    it('SET_DOCUMENT binds the startup text to the first tab, and only until a load', () => {
        const first = AppReducer(initial, {
            type: ActionType.SET_DOCUMENT,
            payload: { activeId: 1, tabs: [] },
        });
        expect(first.codeDocId).toBe(1);
        const loaded = AppReducer(first, {
            type: ActionType.LOAD_DOCUMENT,
            payload: { content: 'pie', id: 2 },
        });
        const later = AppReducer(loaded, {
            type: ActionType.SET_DOCUMENT,
            payload: { activeId: 3, tabs: [] },
        });
        expect(later.codeDocId).toBe(2);
    });
});
