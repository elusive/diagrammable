import { describe, expect, it } from 'vitest';
import { detectDiagramType } from './detect-type';
import { DiagramType } from './enumerations';

describe('detectDiagramType', () => {
    it.each([
        ['graph TD\nA-->B', DiagramType.FLOW_CHART],
        ['flowchart LR\nA-->B', DiagramType.FLOW_CHART],
        ['sequenceDiagram\nA->>B: hi', DiagramType.SEQUENCE_DIAGRAM],
        ['classDiagram\nA <|-- B', DiagramType.CLASS_DIAGRAM],
        ['stateDiagram-v2\n[*] --> A', DiagramType.STATE_DIAGRAM],
        ['erDiagram\nA ||--o{ B : has', DiagramType.ENTITY_RELATIONSHIP],
        ['gantt\ntitle x', DiagramType.GANTT_CHART],
        ['pie title Pets\n"Dogs": 3', DiagramType.PIE_CHART],
        ['journey\ntitle x', DiagramType.USER_JOURNEY],
    ])('%j is %s', (text, expected) => {
        expect(detectDiagramType(text)).toBe(expected);
    });

    it('skips comments, blank lines and front matter', () => {
        expect(detectDiagramType('---\ntitle: T\n---\n\n%% note\nclassDiagram\nA')).toBe(
            DiagramType.CLASS_DIAGRAM
        );
    });

    it('returns undefined for unknown or empty text', () => {
        expect(detectDiagramType('mindmap\n  root')).toBeUndefined();
        expect(detectDiagramType('')).toBeUndefined();
        expect(detectDiagramType('---\nunterminated')).toBeUndefined();
    });
});
