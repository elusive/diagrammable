// Copies the .wasm files we ship out of node_modules into ./grammars so the
// app can load them from a fixed, bundled location (no network, no node_modules at runtime).
const fs = require('fs')
const path = require('path')
const nm = path.join(__dirname, '..', 'node_modules')
const out = path.join(__dirname, '..', 'grammars')
fs.mkdirSync(out, { recursive: true })
const files = [
  ['web-tree-sitter/web-tree-sitter.wasm', 'web-tree-sitter.wasm'],
  ['tree-sitter-c-sharp/tree-sitter-c_sharp.wasm', 'tree-sitter-c_sharp.wasm'],
  ['tree-sitter-javascript/tree-sitter-javascript.wasm', 'tree-sitter-javascript.wasm'],
  ['tree-sitter-typescript/tree-sitter-typescript.wasm', 'tree-sitter-typescript.wasm'],
  ['tree-sitter-go/tree-sitter-go.wasm', 'tree-sitter-go.wasm'],
  ['tree-sitter-python/tree-sitter-python.wasm', 'tree-sitter-python.wasm']
]
for (const [from, to] of files) {
  fs.copyFileSync(path.join(nm, from), path.join(out, to))
  console.log('copied', to)
}
