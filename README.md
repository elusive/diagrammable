![diagrammable logo](src/renderer/src/assets/diagrammable_title.png)

[![Electron CI](https://github.com/elusive/diagrammable/actions/workflows/electron.js.yml/badge.svg?branch=main)](https://github.com/elusive/diagrammable/actions/workflows/electron.js.yml)

# Diagrammable

A desktop editor for [Mermaid](https://mermaid.js.org/) diagrams. You write the diagram as text, see
it drawn beside the text, and export it as an image. Diagrams stay on your machine: the app makes no
network requests.

## The idea

Documents often outlive the tool that drew their diagrams. Diagrammable keeps a diagram as a short
text definition, so it can be diffed and versioned like code, and so the definition can travel with
the image (for example in its alt text) and be reopened and edited later.

## Privacy and security

- The app makes **no network requests**. Everything it needs (scripts, styles, icons, Mermaid) is
  bundled. The main process cancels and counts any request that is attempted, and the smoke test
  checks that a normal session blocks none.
- The window runs with Electron's sandbox and context isolation on, no Node.js in the page, and a
  strict content security policy. The only things the page can ask the main process for are
  listed in `src/preload/index.js`.
- Mermaid runs at its `strict` security level, and its output is sanitised before it is shown.
- Links open in your own browser, and only `http` and `https` links are passed on.

## Developing

You need Node.js 22.12 or newer (or 20.19+) and npm.

```bash
git clone https://github.com/elusive/diagrammable.git
cd diagrammable
npm install
npm run dev
```

| Command              | What it does                                                |
| -------------------- | ----------------------------------------------------------- |
| `npm run dev`        | Run the app with hot reload                                 |
| `npm start`          | Run the production build                                    |
| `npm run build`      | Build main, preload and renderer into `out/`                |
| `npm run lint`       | ESLint (reports problems, changes nothing)                  |
| `npm run lint:fix`   | ESLint with automatic fixes                                 |
| `npm run format`     | Format with Prettier (`format:check` only checks)           |
| `npm test`           | Unit and component tests (Vitest, Testing Library)          |
| `npm run test:e2e`   | Build, then launch the real app with Playwright and drive it |
| `npm run build:win`  | Build and package a Windows installer                       |

On a headless Linux machine run the smoke test as `xvfb-run npx playwright test` after a build.

### Layout

```
src/main/       Electron main process: window, network guard, external links
src/preload/    The narrow API exposed to the page (contextBridge)
src/shared/     Constants used by both (IPC channel names)
src/renderer/   React app (Vite), including the Mermaid wrapper in src/services
test/e2e/       Playwright smoke test against the built app
```

## Supported diagrams

Flowchart, sequence, class, state, entity relationship, Gantt, pie and user journey diagrams are
offered as starting points. Any diagram type the bundled Mermaid version supports can be typed in.
