import { ActionType } from './enumerations';
import diagrams, { findDiagram } from './diagrams';
import { detectDiagramType } from './detect-type';

/*
 * Reducer for global context/state
 * for the application.
 */

export const AppReducer = (state, action) => {
    switch (action.type) {
        case ActionType.UPDATE_CODE:
            return { ...state, code: [...action.payload] };
        case ActionType.UPDATE_CONFIG:
            return { ...state, config: action.payload };
        case ActionType.UPDATE_TYPE:
            return { ...state, type: action.payload };
        case ActionType.UPDATE_SELECTED:
            return { ...state, selected: action.payload };
        case ActionType.LOAD_EXAMPLE: {
            // payload is a diagram type; unknown types leave the state untouched
            const example = findDiagram(action.payload);
            if (!example) return state;
            return {
                ...state,
                code: [...example.code],
                type: example.type,
                selected: diagrams.indexOf(example),
            };
        }
        case ActionType.LOAD_DOCUMENT: {
            // payload is { content, id }: the text of the tab the main process now shows, and
            // which tab that is, so edits can be reported against the right one
            const { content, id } = action.payload ?? {};
            if (typeof content !== 'string') return state;
            return {
                ...state,
                code: content.split('\n'),
                codeDocId: id ?? null,
                type: detectDiagramType(content) ?? state.type,
                selected: undefined,
            };
        }
        case ActionType.SET_DOCUMENT:
            // payload is { path, name, dirty, activeId, tabs }, as reported by the main process.
            // Until a document has been loaded, the editor holds the startup text, which belongs
            // to the tab the main process first reports.
            return {
                ...state,
                document: action.payload,
                codeDocId: state.codeDocId ?? action.payload?.activeId ?? null,
            };
        default:
            return state;
    }
};
