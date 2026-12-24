// Minimal intermediate model extractor: classes (name, bases, methods) and
// free functions, plus counts of control-flow nodes per function.
// Deliberately small: the spike only needs to show each grammar gives usable nodes.

const LANGS = {
  csharp: {
    wasm: 'tree-sitter-c_sharp.wasm',
    classTypes: ['class_declaration', 'interface_declaration', 'struct_declaration', 'record_declaration'],
    methodTypes: ['method_declaration', 'constructor_declaration'],
    functionTypes: ['local_function_statement'],
    flow: ['if_statement', 'for_statement', 'foreach_statement', 'while_statement', 'switch_statement', 'try_statement', 'return_statement'],
    call: 'invocation_expression'
  },
  javascript: {
    wasm: 'tree-sitter-javascript.wasm',
    classTypes: ['class_declaration'],
    methodTypes: ['method_definition'],
    functionTypes: ['function_declaration'],
    flow: ['if_statement', 'for_statement', 'for_in_statement', 'while_statement', 'switch_statement', 'try_statement', 'return_statement'],
    call: 'call_expression'
  },
  typescript: {
    wasm: 'tree-sitter-typescript.wasm',
    classTypes: ['class_declaration', 'abstract_class_declaration', 'interface_declaration'],
    methodTypes: ['method_definition', 'method_signature', 'abstract_method_signature'],
    functionTypes: ['function_declaration'],
    flow: ['if_statement', 'for_statement', 'for_in_statement', 'while_statement', 'switch_statement', 'try_statement', 'return_statement'],
    call: 'call_expression'
  },
  go: {
    wasm: 'tree-sitter-go.wasm',
    classTypes: ['type_spec'],
    methodTypes: ['method_declaration'],
    functionTypes: ['function_declaration'],
    flow: ['if_statement', 'for_statement', 'expression_switch_statement', 'type_switch_statement', 'select_statement', 'return_statement'],
    call: 'call_expression'
  },
  python: {
    wasm: 'tree-sitter-python.wasm',
    classTypes: ['class_definition'],
    methodTypes: [],
    functionTypes: ['function_definition'],
    flow: ['if_statement', 'for_statement', 'while_statement', 'try_statement', 'match_statement', 'return_statement'],
    call: 'call'
  }
}

function walk(node, fn) {
  fn(node)
  for (let i = 0; i < node.namedChildCount; i++) walk(node.namedChild(i), fn)
}

function summarize(fnNode, cfg) {
  const flow = {}
  let calls = 0
  walk(fnNode, (n) => {
    if (cfg.flow.includes(n.type)) flow[n.type] = (flow[n.type] || 0) + 1
    if (n.type === cfg.call) calls++
  })
  return { flow, calls }
}

function nameOf(node) {
  const n = node.childForFieldName('name')
  return n ? n.text : '(anonymous)'
}

function extract(parser, language, langKey, source) {
  const cfg = LANGS[langKey]
  parser.setLanguage(language)
  const tree = parser.parse(source)
  const root = tree.rootNode
  const model = { language: langKey, hasError: root.hasError, classes: [], functions: [] }

  walk(root, (n) => {
    if (cfg.classTypes.includes(n.type)) {
      // Go: only struct/interface type specs count as "classes"
      if (langKey === 'go') {
        const t = n.childForFieldName('type')
        if (!t || !['struct_type', 'interface_type'].includes(t.type)) return
      }
      const cls = { kind: n.type, name: nameOf(n), bases: [], methods: [] }
      // bases differ per grammar
      if (langKey === 'python') {
        const sc = n.childForFieldName('superclasses')
        if (sc) cls.bases = sc.namedChildren.map((c) => c.text)
      } else if (langKey === 'csharp') {
        const bl = n.namedChildren.find((c) => c.type === 'base_list')
        if (bl) cls.bases = bl.namedChildren.map((c) => c.text)
      } else if (langKey === 'javascript' || langKey === 'typescript') {
        const h = n.namedChildren.find((c) => c.type === 'class_heritage')
        if (h) cls.bases = h.namedChildren.flatMap((c) => c.namedChildren.filter((x) => x.type !== 'type_arguments').map((x) => c.type.replace('_clause', '') + ' ' + x.text))
      }
      if (langKey === 'python') {
        const body = n.childForFieldName('body')
        for (const c of body.namedChildren) {
          const fn = c.type === 'decorated_definition' ? c.childForFieldName('definition') : c
          if (fn && fn.type === 'function_definition') cls.methods.push({ name: nameOf(fn), ...summarize(fn, cfg) })
        }
      } else {
        walk(n, (m) => {
          if (cfg.methodTypes.includes(m.type)) cls.methods.push({ name: nameOf(m), ...summarize(m, cfg) })
        })
      }
      model.classes.push(cls)
    }
    if (langKey === 'go' && n.type === 'method_declaration') {
      const recv = n.childForFieldName('receiver')
      const rt = recv ? recv.text.replace(/[()*]/g, '').split(/\s+/).pop() : null
      model.goMethods = model.goMethods || []
      model.goMethods.push({ receiver: rt, name: nameOf(n), ...summarize(n, cfg) })
    }
    if (cfg.functionTypes.includes(n.type) && !(langKey === 'python' && n.parent && (n.parent.type === 'block' && n.parent.parent && n.parent.parent.type === 'class_definition' || n.parent.type === 'decorated_definition' && n.parent.parent.parent && n.parent.parent.parent.type === 'class_definition'))) {
      model.functions.push({ name: nameOf(n), ...summarize(n, cfg) })
    }
  })
  if (langKey === 'go') {
    for (const m of model.goMethods || []) {
      const c = model.classes.find((x) => x.name === m.receiver)
      if (c) c.methods.push({ name: m.name, flow: m.flow, calls: m.calls })
    }
    delete model.goMethods
  }
  tree.delete()
  return model
}

module.exports = { LANGS, extract }
