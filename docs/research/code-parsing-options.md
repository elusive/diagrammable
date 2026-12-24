# Offline code parsing options for diagram generation

Issue: elusive/diagrammable#49. Question: which approach turns a C#, JS, TS, Go or Python file into a class, sequence or flowchart Mermaid definition fully offline inside Electron?

Legend: [V] verified against a primary source fetched during this research; [U] unverified (from background knowledge, source could not be read). Treat [U] as hypotheses to check before deciding.

## Verified facts

| Claim | Source |
|---|---|
| Roslyn repo is MIT licensed [V] | https://github.com/dotnet/roslyn |
| Roslyn SDK offers one API set for examining C#/VB syntax and semantics; the docs page names no runtime requirement and only describes installing the SDK via Visual Studio [V] | https://learn.microsoft.com/en-us/dotnet/csharp/roslyn-sdk/ |
| TypeScript is Apache-2.0 [V] | https://github.com/microsoft/TypeScript |
| Go `go/parser` is standard library; `ParseFile` yields `ast.File`; flags include `ParseComments`, `SkipObjectResolution`, `ImportsOnly` [V] | https://pkg.go.dev/go/parser |
| Python `ast.parse()` yields a tree; grammar "might change with each Python release"; `feature_version` parsing is best-effort only (lowest 3.7); parse success does not imply valid code; very deep input can crash the interpreter [V] | https://docs.python.org/3/library/ast.html |
| tree-sitter lists a "JavaScript (Node.js)" binding [V]; the page says nothing on WASM or licence | https://tree-sitter.github.io/tree-sitter/using-parsers/ |

## Not verified (fetch service rate-limited; re-check)

- tree-sitter core is MIT licensed [U]. Check LICENSE in github.com/tree-sitter/tree-sitter.
- `web-tree-sitter` runs in Node/Electron and loads per-language `.wasm` grammars, so no native build or user-installed runtime is needed [U]. Check lib/binding_web/README.md.
- Grammar licences and `.wasm` sizes for tree-sitter-c-sharp, -javascript, -typescript, -go, -python [U]. Check each grammar repo; sizes must be measured.
- TypeScript compiler API size when bundled (npm package is large; likely several MB) [U]; measure `typescript/lib`. It parses JS too [U].
- Roslyn needs a .NET runtime or a self-contained helper binary; no pure-JS/WASM build known [U].
- Python `ast` and Go `go/ast` require the user to have Python / Go installed, or a bundled interpreter/binary [U, follows from them being stdlib of those runtimes].

## Comparison (assessment; mostly [U] pending measurements)

| Approach | Offline | User must install runtime | Languages | Bundle impact | Effort |
|---|---|---|---|---|---|
| tree-sitter WASM | yes [U] | no [U] | all five via 5 grammars (TS grammar also covers JS or use the JS grammar) | one core wasm plus 4-5 grammar wasm; measure | One query/walker layer, uniform node API but per-grammar node names differ |
| Native compilers/ASTs | yes | Yes for C# (.NET), Go (Go toolchain), Python (interpreter) unless shipped as bundled binaries; no for TS/JS (in-process, Apache-2.0 [V]) | one per language | Large: TS lib in-process; .NET, Go, Python helpers each shipped per OS/arch | Five separate integrations, five output formats, cross-platform packaging |
| Regex heuristics | yes | no | all | negligible | Low initially, brittle; misses nesting, generics, decorators, multi-line signatures |

Native tooling gives the highest accuracy only where it has semantic info (e.g. Roslyn semantic model, TS type checker); but semantic resolution needs the whole project, not one selected file, which the product scope excludes.

## Accuracy per diagram type (assessment, [U])

- Class diagram: best case for any parser. Declarations, fields, methods, inheritance and implemented interfaces are syntactic. Types of members are only as good as annotations (weak for plain JS and untyped Python). Cross-file base classes are unresolved from one file: show them by name only.
- Flowchart: derivable per function from control flow syntax (if/else, loops, switch, return, try). Needs a per-language mapping of control constructs; tree-sitter gives this uniformly. Large functions need a size cap or per-function selection.
- Sequence diagram: hardest. From a single file only call sites by name are syntactic. Receiver types are unknown without type resolution (dynamic dispatch, interfaces, DI, callbacks, async fan-out). Realistic static output: calls between functions/classes defined within the same file, from a user-chosen entry point, to bounded depth, with external calls shown as opaque participants. Mark as approximate in the UI. Anything more needs cross-file resolution (project load, LSP) and is out of the offline single-file scope.

## Implications for the roadmap

- AI diagram assistance next version: keep the parser output as an intermediate model (declarations, calls, control flow) separate from Mermaid emission, so an LLM step can consume or replace it. This is a design suggestion, not a researched claim.
- Suggested spike (not yet done): build a tree-sitter WASM prototype for two languages, measure total bundle added, and confirm packaging in electron-builder with asar unpacking for `.wasm`.

## Open questions

1. Confirm [U] items above, especially web-tree-sitter in Electron main/renderer and grammar licences.
2. Measure wasm sizes.
3. Decide acceptable sequence-diagram fidelity with product.
