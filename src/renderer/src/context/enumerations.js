// Diagram types supported by the application. The values are what is stored in
// `diagrams.js` and in persisted state, so they are plain strings.
export const DiagramType = Object.freeze({
    FLOW_CHART: 'flow_chart',
    SEQUENCE_DIAGRAM: 'sequence_diagram',
    CLASS_DIAGRAM: 'class_diagram',
    STATE_DIAGRAM: 'state_diagram',
    ENTITY_RELATIONSHIP: 'entity_relationship',
    GANTT_CHART: 'gantt_chart',
    PIE_CHART: 'pie_chart',
    USER_JOURNEY: 'user_journey',
});

// context actions supported
export const ActionType = Object.freeze({
    UPDATE_CODE: 'UPDATE_CODE',
    UPDATE_CONFIG: 'UPDATE_CONFIG',
    UPDATE_TYPE: 'UPDATE_TYPE',
    UPDATE_SELECTED: 'UPDATE_SELECTED',
    LOAD_EXAMPLE: 'LOAD_EXAMPLE',
    LOAD_DOCUMENT: 'LOAD_DOCUMENT',
    SET_DOCUMENT: 'SET_DOCUMENT',
});

export const isDiagramType = (value) => Object.values(DiagramType).includes(value);
