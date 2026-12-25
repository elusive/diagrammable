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
            // payload is the text of a file opened or restored by the main process
            if (typeof action.payload !== 'string') return state;
            return {
                ...state,
                code: action.payload.split('\n'),
                type: detectDiagramType(action.payload) ?? state.type,
                selected: undefined,
            };
        }
        case ActionType.SET_DOCUMENT:
            // payload is { path, name, dirty }, as reported by the main process
            return { ...state, document: action.payload };
        default:
            return state;
    }
};
