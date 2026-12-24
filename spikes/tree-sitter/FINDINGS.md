# Spike: tree-sitter WASM in Electron (issue #54)

**Recommendation: use tree-sitter for all five languages (C#, JavaScript, TypeScript, Go, Python).** No language needs a native fallback or deferral.

Everything below was run, not assumed. Reproduce with `npm install && npm run copy-wasm && npm run test:node` and `xvfb-run npx electron --no-sandbox src/electron-main.cjs` (headless Linux). Tested on Electron 24.8.8 (Chromium 112, what the app ships today) and Electron 33.4.11.

## Results

| Check | Result |
|---|---|
| Runs in Electron main process | Yes, Electron 24 and 33 |
| Runs in a renderer (nodeIntegration on, contextIsolation off) under CSP `default-src 'none'; script-src 'self' 'wasm-unsafe-eval'` | Yes, Electron 24 and 33 |
| Loads when packed inside an `app.asar` (no asarUnpack needed) | Yes, Electron 33 |
| Network | None. `.wasm` bytes are read with `fs` and passed to `Parser.init({ wasmBinary })` and `Language.load(bytes)`, so there is no fetch or URL. A `webRequest` handler blocking and logging all http(s)/ws requests recorded zero attempts in every run. (Chromium itself tried to reach `redirector.gvt1.com` once at startup; that is Electron's own component updater, not our code, and is separate from the app session.) |
| Native build / user-installed runtime | None. Pure WASM, no node-gyp, no .NET/Go/Python on the user's machine |
| Licence | MIT for `web-tree-sitter` 0.27.3 and all five grammars (LICENSE files checked in the installed packages) |
| Broken input | Truncated files still produce a tree and `rootNode.hasError` is true for all five, so the app can show partial results with a warning |

## Size (the `.wasm` files we would ship)

| File | Bytes |
|---|---|
| web-tree-sitter.wasm (core) | 212,756 |
| tree-sitter-c_sharp.wasm | 5,592,747 |
| tree-sitter-javascript.wasm | 411,770 |
| tree-sitter-typescript.wasm | 1,413,849 |
| tree-sitter-go.wasm | 217,182 |
| tree-sitter-python.wasm | 457,883 |
| **Total** | **8,306,187 (about 8.3 MB; 0.72 MB gzipped)** |

C# is two thirds of it. `.tsx` files need `tree-sitter-tsx.wasm` (1.4 MB more) if we want them. The npm packages ship the `.wasm` already built, so no toolchain is needed; pin exact versions.

## Speed

Per sample file (about 1 to 2 KB): load grammar 2 to 18 ms, parse plus extract 2 to 26 ms. Parsing a roughly 1 MB file took 0.23 to 0.57 s in Electron. C# is slowest. Core init about 15 ms. Large-file handling (item 20) should still cap input size.

## Grammar quality per language

One realistic sample each (`samples/`), extracted into classes, bases, methods and per-function control-flow counts (`src/extract.cjs`). Hand-checked output only; this shows the nodes are usable, not that every construct is covered.

| Language | Verdict | Notes |
|---|---|---|
| C# | tree-sitter | Interfaces, records, generics, file-scoped namespace, async, expression-bodied members, base lists all parsed. Constructors came out as methods. |
| JavaScript | tree-sitter | Classes, `extends`, static, private `#fields`, async, for-of, try, switch all parsed. |
| TypeScript | tree-sitter | Generics, decorators, parameter properties, `implements`, symbol-keyed methods parsed. `abstract class` is a separate node type (`abstract_class_declaration`) and `extends Base<T>` puts the type arguments in a child node; the walker must handle both. |
| Go | tree-sitter | No classes: structs and interfaces are `type_spec`; methods link to a type through the receiver (done in the extractor). Struct embedding is not extracted yet. |
| Python | tree-sitter | Methods sit in the class `block`, often wrapped in `decorated_definition`; bases come from `superclasses`. Async def, dataclass, ABC, `@property` all handled. |

Implication for item 20: node names differ per grammar, so keep one small per-language mapping module that outputs the shared intermediate model, as the research doc suggested. Sequence-diagram fidelity is a separate question this spike does not answer.

## Caveats

- Linux only. WASM is platform independent, but Windows packaging with electron-builder was not run here (item 26).
- The 1 MB stress test repeats the sample; for C# that makes invalid code (repeated file-scoped namespace), so its `hasError` there is a fixture artifact, not a grammar failure.
- The renderer test used nodeIntegration. Once the app moves to sandbox and context isolation (item 6), parse in the main process or a utility process, or have the preload hand the bytes over. Main-process parsing is proven here.
