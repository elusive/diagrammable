# Competitive landscape for privacy-first diagramming

Issue: elusive/diagrammable#38. Researched 2026-12-24 from first-party pages only.
Fetches were summarised by a fetch tool, so verify quotes before reuse.

## Per-tool findings

| Tool | Where data lives | Offline | Word / alt-text | Pricing / license | Source |
|---|---|---|---|---|---|
| Mermaid Live Editor | Not stated on the repo page; sharing uses links. Default renderers are mermaid.ink and kroki.io (configurable only in self-built image). | Not stated; self-host via Docker | Not stated | MIT, free | https://github.com/mermaid-js/mermaid-live-editor |
| draw.io desktop | Local files; Local/Session Storage in app data folder. No diagram data or analytics sent; external images/fonts fetched on open can leak IP. | Yes; "designed to be completely isolated from the Internet" apart from a daily update check (disableable) | Not verified (draw.io alt-text page failed to fetch) | GPL-3.0, free; best-effort community support only | https://github.com/jgraph/drawio-desktop |
| Lucidchart | Not verified (pricing page returned metadata only) | Not verified | Not verified | Individual / Team / Enterprise, free start; prices not retrieved | https://lucid.app/pricing/lucidchart |
| PlantUML | Local if run via jar; public server gets diagram text encoded in URL (plain HTTP, says it does not store) | Yes; jar includes local web server. Some types need Graphviz `dot` | Not stated; can decode from PNG metadata (`-decodeurl`) | GPL (LGPL/Apache/EPL/MIT variants with fewer features), free | https://plantuml.com/faq |
| Excalidraw | Local-first, autosaves to browser; shared links; E2E-encrypted collaboration | Yes (PWA) | Not stated | MIT, free; Excalidraw+ paid (prices not retrieved) | https://github.com/excalidraw/excalidraw |
| Kroki | Self-hosted server (Docker/K8s); docs say nothing on data privacy. Public instance not evaluated. | Self-host only | Not stated | MIT (bundled library licenses not stated) | https://docs.kroki.io/kroki/setup/install/ |

## Regulated buyers (medical device, pharma, defense)

Not established. One web search returned only secondary vendor/blog material
(21 CFR Part 11, FDA Computer Software Assurance guidance), with no first-hand
buyer statements about any of these tools. No claim is made here. Follow-up:
read the FDA CSA guidance (hhs.gov) and ask target customers directly.

## Gap table (hypotheses, pending verification)

| Gap | Evidence | Can Diagrammable win? |
|---|---|---|
| Diagram source embedded as Word alt text for round-trip editing | No surveyed first-party page claims it (not exhaustive; draw.io and Lucid unverified) | Plausible; this is Diagrammable's stated core (README) |
| Fully offline desktop, no diagram data egress | draw.io desktop and Excalidraw PWA already cover this | Weak differentiator alone |
| Mermaid-native offline editor | Mermaid Live Editor defaults to hosted renderers; offline unstated | Plausible |
| Regulated-industry validation story | Unresearched | Unknown |

## Gaps in this research

- Lucidchart offline, residency, compliance, pricing: not retrieved.
- draw.io alt-text/Word behaviour: not retrieved.
- Mermaid Live Editor data location and offline behaviour: page silent; check source.
- Regulated-buyer sentiment: no primary source found.
