# Research: making the no-network promise provable in Electron

Issue: elusive/diagrammable#39. Researched 2026-12-24.

## Method and limits

Sources used: the published npm tarballs of `electron@45.8.2` (its shipped `electron.d.ts`, generated from the official API docs) and `mermaid@13.0.0` (shipped `dist/`), the npm registry metadata, and this repo's own files.

The environment blocked `electronjs.org`, `mermaid.js.org`, `endoflife.date` and the Electron GitHub repo. So the CSP guidance, the Electron support policy and the packaging docs were NOT read at their source. Claims in "Needs verification" must be checked before publishing.

## Verified facts

### Versions
- Electron npm `latest` is 45.8.2. Stable branch tags 43-x-y, 44-x-y and 45-x-y exist, with 46 in alpha and beta (npm registry `dist-tags`, https://registry.npmjs.org/electron).
- Mermaid npm `latest` is 13.0.0, published 2026-12-16 (https://registry.npmjs.org/mermaid). Version 11.0.0 was published 2024-08-23 and 8.13.10 on 2022-01-22.
- This repo is far behind both. `package.json` pins `electron ^24.4.1` and `mermaid ^8.13.10`.

### Mermaid 13 securityLevel (from `mermaid@13.0.0/dist/mermaid.js`, `core/src/svg/url-policy.ts`)
- The accepted values are `strict` (the default), `loose` and `stricter`.
- `antiscript`, `sandbox` and `default` are retired. They are treated as `strict` with a warning ("is no longer supported and is treated as strict").
- An unknown value falls back to `strict`.
- `stricter` allows no URL schemes in links, so only relative links work. Image URLs are limited to inline `data:image/{png,jpeg,gif,webp}`.
- `loose` and `strict` allow `http`, `https` and `mailto` links by default. Image URLs may be `http` or `https` there. This is a way for a diagram to trigger a network fetch.
- Image labels are off by default (`imageLabels: false`). HTML in labels is not rendered unless an extension is used or `imageLabels: true` is set.
- `securityLevel`, `secure`, `linkSchemes` and `imageLabels` are in the list of settings that cannot be overridden by diagram-level directives (`secure` list in the defaults).
- Consequence: `securityLevel: 'stricter'` is the only setting where Mermaid itself cannot emit a remote URL. That is the setting to use for a no-network claim.

### Electron mechanisms (from `electron@45.8.2/electron.d.ts`)
- `session.webRequest.onBeforeRequest(filter, listener)` exists. It can cancel any request the session makes, so a cancel-all-non-`file:` rule is possible.
- `session.setProxy(config)` takes `mode: 'direct' | 'auto_detect' | 'pac_script' | 'fixed_servers' | 'system'` and `proxyRules`. The typings say it applies to that session only.
- `app.setProxy(config)` covers requests made without a Session, including internal runtime requests. It can only be called after `app` is ready.
- `session.enableNetworkEmulation({ offline: true })` and `disableNetworkEmulation()` exist. This is emulation, not proof.
- `session.setSpellCheckerDictionaryDownloadURL()` exists because by default Electron downloads hunspell dictionaries from the Chromium CDN. That is a default network call to disable or redirect.
- `crashReporter` has a `submitURL` option, so it is off unless `start` is called.
- The typings say `protocol` handlers still trigger `webRequest` handlers.

## This repo's current network surface (found by grep)
- `src/renderer/index.html` loads Font Awesome from `cdnjs.cloudflare.com`. This is a live remote request at startup.
- `src/renderer/src/constants.js` and `export-actions.jsx` use `https://mermaid.ink/img/`, which is a remote service used for export.
- `src/renderer/src/context/GlobalContext.jsx` sets `securityLevel: 'loose'`.
- `electron-builder.yml` has `publish: generic` with URL `https://example.com/auto-updates`. No `autoUpdater` or `electron-updater` use was found in `src/`, so no updater runs today, but the publish config should be removed from an offline variant.
- No CSP meta tag or `webRequest` handler exists in `src/`.

## What a defensible, publishable claim would need
1. Remove or bundle the CDN font and drop or gate the mermaid.ink export. Without this the claim is false today.
2. Set `securityLevel: 'stricter'` (needs Mermaid 13; v8 has different levels).
3. Add a CSP (e.g. `default-src 'self'; connect-src 'none'`) and a main-process `onBeforeRequest` that cancels non-`file:` requests, and log what it cancels.
4. Pin `proxyRules`/`mode` as defence in depth, and disable spellcheck dictionary download.
5. Prove it externally with a packet capture (Wireshark, `tcpdump`, or `strace -e trace=network`) of a cold start, an edit and an export on a clean machine. Publish the capture method with the claim.

Safe-to-publish wording: "With the offline build, the app blocks all non-local requests in-process and a packet capture of a full session shows no outbound traffic." Do NOT claim "no network calls" in the abstract. A capture proves one session, not all code paths, and OS-level traffic (DNS, OCSP, time sync) is outside the app.

## Needs verification before publishing
- Electron's supported-version policy (believed to be the latest three stable majors) was not read from electronjs.org. The registry suggests 43 to 45, but 46 is in beta, so confirm. Electron 24 in this repo is far outside any plausible supported window.
- That CSP `connect-src 'none'` plus `webRequest` covers every Chromium-internal request. Electron's security tutorial should be read for this.
- That Chromium's own background services (component updater, safe browsing, etc.) make no requests in Electron. The packet capture is the only real evidence here.
- Mermaid 13 behaviour was read from minified-adjacent dist code, not the docs at mermaid.js.org. Confirm the docs match.
