// Loads web-tree-sitter + grammars from ./grammars with NO network access.
// Works in Node, Electron main, and an Electron renderer with nodeIntegration.
const fs = require('fs')
const path = require('path')
const { Parser, Language } = require('web-tree-sitter')
const { LANGS, extract } = require('./extract.cjs')

const grammarDir = process.env.GRAMMAR_DIR || path.join(__dirname, '..', 'grammars')
const SAMPLES = {
  csharp: 'sample.cs', javascript: 'sample.js', typescript: 'sample.ts', go: 'sample.go', python: 'sample.py'
}

async function runAll(where) {
  const t0 = performance.now()
  // Bytes are read with fs and handed to the parser: no fetch(), no URL, no network.
  const coreWasm = fs.readFileSync(path.join(grammarDir, 'web-tree-sitter.wasm'))
  await Parser.init({ wasmBinary: coreWasm })
  const tInit = performance.now() - t0
  const parser = new Parser()
  const results = {}
  for (const key of Object.keys(LANGS)) {
    const t1 = performance.now()
    const lang = await Language.load(fs.readFileSync(path.join(grammarDir, LANGS[key].wasm)))
    const tLoad = performance.now() - t1
    const src = fs.readFileSync(path.join(__dirname, '..', 'samples', SAMPLES[key]), 'utf8')
    const t2 = performance.now()
    const model = extract(parser, lang, key, src)
    const tParse = performance.now() - t2
    // broken input must still produce a tree and flag the error
    parser.setLanguage(lang)
    const bad = parser.parse(src.slice(0, Math.floor(src.length * 0.6)))
    const badFlag = bad.rootNode.hasError
    bad.delete()
    // big input: repeat sample to ~1 MB
    const big = src.repeat(Math.ceil(1_000_000 / src.length))
    const t3 = performance.now()
    const bigTree = parser.parse(big)
    const tBig = performance.now() - t3
    const bigErr = bigTree.rootNode.hasError
    bigTree.delete()
    results[key] = { loadMs: +tLoad.toFixed(1), parseMs: +tParse.toFixed(2), truncatedInputFlagsError: badFlag, bigBytes: big.length, bigParseMs: +tBig.toFixed(0), bigHasError: bigErr, model }
  }
  return { where, initMs: +tInit.toFixed(1), results }
}

module.exports = { runAll }
