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
    codeDocId: null,
    document: { path: null, name: 'Untitled', dirty: false, activeId: 0, tabs: [] },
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

    // The main process owns the open file. It tells us when a document was loaded or its
    // state changed, and we tell it what the editor holds on every change.
    useEffect(() => {
        const documents = window.api?.document;
        if (!documents) return undefined;
        documents
            .getState()
            .then((payload) => dispatch({ type: ActionType.SET_DOCUMENT, payload }));
        const offLoaded = documents.onLoaded(({ content, ...documentState }) => {
            dispatch({
                type: ActionType.LOAD_DOCUMENT,
                payload: { content, id: documentState.activeId },
            });
            dispatch({ type: ActionType.SET_DOCUMENT, payload: documentState });
        });
        const offState = documents.onState((payload) =>
            dispatch({ type: ActionType.SET_DOCUMENT, payload })
        );
        return () => {
            offLoaded();
            offState();
        };
    }, []);

    // Each report names its tab, so wait until the editor knows which tab its text is from:
    // a report without one could land in a tab opened in the meantime.
    const codeText = state.code.join('\n');
    useEffect(() => {
        if (state.codeDocId === null) return;
        window.api?.document?.sync(codeText, state.codeDocId);
    }, [codeText, state.codeDocId]);

    const value = useMemo(
        () => ({
            code: state.code,
            config: state.config,
            type: state.type,
            selected: state.selected,
            document: state.document,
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
