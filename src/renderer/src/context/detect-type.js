import { DiagramType } from './enumerations';

// The first keyword of a Mermaid diagram says what kind it is.
const KEYWORDS = [
    [/^(graph|flowchart)\b/, DiagramType.FLOW_CHART],
    [/^sequenceDiagram\b/, DiagramType.SEQUENCE_DIAGRAM],
    [/^classDiagram\b/, DiagramType.CLASS_DIAGRAM],
    [/^stateDiagram(-v2)?\b/, DiagramType.STATE_DIAGRAM],
    [/^erDiagram\b/, DiagramType.ENTITY_RELATIONSHIP],
    [/^gantt\b/, DiagramType.GANTT_CHART],
    [/^pie\b/, DiagramType.PIE_CHART],
    [/^journey\b/, DiagramType.USER_JOURNEY],
];

/**
 * Best guess at the DiagramType of Mermaid source, or undefined when it is not one the app
 * knows (or the text is empty). Skips blank lines, `%%` comments and a leading `---` front
 * matter block.
 */
export function detectDiagramType(text) {
    const lines = String(text).split('\n');
    let i = 0;
    if (lines[0]?.trim() === '---') {
        const end = lines.findIndex((l, n) => n > 0 && l.trim() === '---');
        i = end === -1 ? lines.length : end + 1;
    }
    for (; i < lines.length; i++) {
        const line = lines[i].trim();
        if (line === '' || line.startsWith('%%')) continue;
        return KEYWORDS.find(([pattern]) => pattern.test(line))?.[1];
    }
    return undefined;
}
