import { createContext, useEffect, useMemo, useReducer } from 'react';
import PropTypes from 'prop-types';
import { AppReducer } from './AppReducer';
import { ActionType, DiagramType } from './enumerations';
import { findDiagram } from './diagrams';
import { loadPersistedState, savePersistedState } from './persistence';

export const defaultConfig = {
    theme: 'default',
    securityLevel: 'strict',
    flowchart: {
        htmlLabels: true,
    },
};

export const createInitialState = (persisted = {}) => ({
    code: findDiagram(DiagramType.FLOW_CHART).code,
    config: defaultConfig,
    selected: undefined,
    type: DiagramType.FLOW_CHART,
    ...persisted,
});

export const GlobalContext = createContext(createInitialState());

export const GlobalContextProvider = ({ children }) => {
    const [state, dispatch] = useReducer(AppReducer, undefined, () =>
        createInitialState(loadPersistedState())
    );

    useEffect(() => {
        savePersistedState(state);
    }, [state]);

    const value = useMemo(
        () => ({
            code: state.code,
            config: state.config,
            type: state.type,
            selected: state.selected,
            setCode: (payload) => dispatch({ type: ActionType.UPDATE_CODE, payload }),
            setConfig: (payload) => dispatch({ type: ActionType.UPDATE_CONFIG, payload }),
            setType: (payload) => dispatch({ type: ActionType.UPDATE_TYPE, payload }),
            setSelected: (payload) => dispatch({ type: ActionType.UPDATE_SELECTED, payload }),
            loadExample: (payload) => dispatch({ type: ActionType.LOAD_EXAMPLE, payload }),
        }),
        [state]
    );

    return <GlobalContext.Provider value={value}>{children}</GlobalContext.Provider>;
};

GlobalContextProvider.propTypes = {
    children: PropTypes.any,
};
