import { ActionType } from './enumerations';
import diagrams, { findDiagram } from './diagrams';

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
        default:
            return state;
    }
};
