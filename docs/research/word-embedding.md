# Research: how diagram definitions can ride inside Word documents

Issue: elusive/diagrammable#37. Status: PARTIAL. Only claims backed by a fetched primary source are stated as fact. Everything else is listed under "Unverified" and needs an experiment with real Word, Outlook and PDF export.

## Verified from primary sources

1. **`descr` on `wp:docPr`.** In the Open XML SDK docs, `DocProperties` maps to ISO/IEC 29500-1 (CT_NonVisualDrawingProps, A.4.1). The `descr` attribute is described only as "Description of the drawing element". No length limit is given there.
   Source: https://learn.microsoft.com/en-us/dotnet/api/documentformat.openxml.drawing.wordprocessing.docproperties?view=openxml-3.0.1
2. **Word-specific limits are not on the MS-OI29500 landing page.** The implementer notes for `descr` (limits, escaping) are in the linked PDF/DOCX, which was not read.
   Source: https://learn.microsoft.com/en-us/openspecs/office_standards/ms-oi29500/
3. **PNG text chunks.** `tEXt`, `zTXt` and `iTXt` are ancillary (first letter lowercase), public (second uppercase) and safe-to-copy (fourth lowercase). All three may repeat and have no ordering constraints. The spec recommends `iTXt` with a suitable keyword for private text.
   Source: https://www.w3.org/TR/png-3/ (sections 5.4, 5.7.3, Table 7)
4. **SVG `metadata`.** It may contain elements from other XML namespaces (RDF, Dublin Core, or a custom namespace). It belongs on the outermost `svg` element, at most one per parent, and the spec does not say it is excluded from rendering.
   Source: https://www.w3.org/TR/SVG11/metadata.html

## Unverified (not read, or no primary source found)

- `descr` length limit and escaping in Word (XML attribute escaping is expected, but Word's own cap is unknown).
- PNG keyword rules (1-79 bytes Latin-1) and `iTXt` UTF-8 handling: PNG spec section 11.3.3 was past the fetch window.
- Whether Word preserves PNG text chunks or SVG metadata on insert, save, or re-save, and whether it re-encodes images.
- What survives copy/paste between Word, Outlook and PDF export.

## Implication for the Word workflow decision

`descr` is the only carrier verified to exist in the .docx schema, and it is the one Word keeps alongside the image. PNG `iTXt` and SVG `metadata` are valid redundant carriers on paper, but their survival inside Word is unknown. A round-trip experiment is needed before deciding.

## Next steps

- Read the MS-OI29500 notes on `docPr/@descr`.
- Read PNG-3 section 11.3.3 and 14.2.
- Test with real Word, Outlook and PDF export.
- The sibling repo https://github.com/elusive/word-add-image (C# Word export) was not inspected and may already show how images are embedded.
