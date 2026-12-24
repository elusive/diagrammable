import { readFile } from 'node:fs/promises'

export class Repo extends EventTarget {
  #cache = new Map()
  static create(dir) { return new Repo(dir) }
  constructor(dir) { super(); this.dir = dir }
  async load(name) {
    if (this.#cache.has(name)) return this.#cache.get(name)
    for (const ext of ['.json', '.txt']) {
      try { const t = await readFile(this.dir + name + ext, 'utf8'); this.#cache.set(name, t); return t }
      catch (e) { continue }
    }
    switch (name) { case 'x': return null; default: return undefined }
  }
}

export function summarize(repo, names) {
  return Promise.all(names.map((n) => repo.load(n)))
}
const arrow = (a) => a + 1
