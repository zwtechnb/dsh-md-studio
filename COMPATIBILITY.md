# dsh-md-studio v1.4.0 — DSH 0.3.0-rc.2 Compatibility Verification

**Date**: 2026-12-16  
**Plugin Version**: 1.4.0  
**DSH Kernel**: 0.3.0-rc.2（Host `Runtime.getVersion()` 与 `@deepseek-ai/dsh/package.json` 一致）  
**Declared Support**: `^0.3.0-rc.2`（`>=0.3.0-rc.2 <0.4.0-0`）  
**Runtime**: Node.js 26.13.1（DSH 要求 `^24.22.3 || >=26.13.1`），Web profile  
**Client runtime**: React 19.3.1

## Version Range Policy

- 本版本的已验证基线是 **0.3.0-rc.2**；`engines.dsh` 的下限与已验证基线一致。
- 0.2.x 旧内核不在 1.4.0 的声明范围内；继续使用旧内核请保留 1.3.x。
- 0.3.0-rc.2 下，`engines.dsh` 单独决定插件是否加载。

## What Changed for DSH 0.3

- **Chat fences use the official slot.** `conversation.chat.markdown.fence` is a language-keyed HOC slot now. The plugin registers exact Mermaid layers (`mermaid`, `mermaidjs`, `mmd`) at `order: -100` and a wildcard layer for content-addressed SVG/TeX fences. Streaming fences return the official code block; settled fences render the plugin's Mermaid / SVG / KaTeX cards. Built-in `math`, `diff`, and `patch` layers keep their native path.
- **No double rendering.** The DOM fallback watcher now skips anything inside `[data-slot="conversation.chat.markdown.fence"]`, as well as cards created by other diagram plugins. It remains only for unlabeled legacy fences and Markdown views that never pass a `renderCode` delegate.
- **CodeBlock DOM.** The fallback reads the fence language from the DSH 0.3 CodeBlock header (unsupported languages show a localized placeholder and still fall back to content sniffing) instead of relying on removed `language-*` classes.
- **React / theme / Node.** Client and test runtime moved to React 19.3.1; the fence components read the slot `useTheme` standard prop and fall back to the DOM marker only when the prop is absent. `engines.node` is aligned with DSH 0.3.
- **Document preview.** The plugin still occupies `sidebar.right.tab.document` for the markdown key at priority `-100`; the official Markdown occupant yields.

## Verification Results

### Offline browser regression suite

`node test/browser.mjs` (real Chromium, network blocked) passed:

- Browser: Chrome `155.0.8059.84` (local build; Playwright Core driver)
- **0** page errors, **0** network requests
- Existing checks plus new checks: chat fence registration (3 Mermaid layers + wildcard), Mermaid fence, streaming fallback, SVG widget fence with meta title, reserved `math` passthrough, `tex` math card, DOM-marker theme rerender, `useTheme` standard-prop path, and slot-managed fence exclusion.
- Diagnostics at end: 11 documents, 56 diagrams, 8 widgets, 1 expected error fixture (invalid diagram isolation).

### Other automated suites

- `node test/runtime-route.mjs`: 7/7 checks passed (same-origin 200, cross-site 403, no-Sec-Fetch-Site allowed, HEAD no body, traversal 404, missing asset 404, POST 405).
- `node test/host-skills.mjs`: 8/8 checks passed.
- `skills/mds-diagram-design/scripts/check-svg-contrast.mjs --self-test`: bad fixtures rejected, palette fixtures accepted.

### Live DSH profile

Plugin installed as a local link in the running Web profile and activated:

- `dsh-md-studio@1.4.0`, source `link:/home/code/dsh/github/dsh-md-studio`, enabled and active; bundle entry has no compatibility error.
- Live Client inspect on the connected page:
  - `sidebar.right.tab.document` — `dsh-md-studio` occupant at key `@deepseek-ai/dsh-client-ui-sidebar-documentpreview/markdown`, priority `-100`, active; the stock markdown occupant reports `active: false`.
  - `conversation.chat.markdown.fence` — `dsh-md-studio` layers for `mermaid`, `mermaidjs`, and `mmd` (`id: dsh-md-studio/fence/mermaid`, `order: -100`, active) plus the wildcard layer (`id: dsh-md-studio/fence`, active). The existing `@linxin666/dsh-client-ui-diagrams` Mermaid layer and DSH's `math` / `diff` / `patch` / `action-card` layers remain registered alongside.
- Host verification: the plugin row `include:md-studio` composed; its system-prompt section and bundled `mds-diagram-design` skill provider are active (the live skills catalog lists `mds-diagram-design`).

### Visual verification limit

The authenticated Web GUI at `http://127.0.0.1:3080` returns 401 to an unauthenticated request, and this agent environment has no browser-control tool for the already-open authenticated page. The agent therefore did not capture a screenshot of the live GUI and did not obtain or reuse credentials. The user confirmed in the open session on 2026-12-16 that a live `mds-diagram` chat fence rendered as an SVG widget card, closing the visual-verification loop.

## Compatibility Matrix

| DSH Version | dsh-md-studio 1.4.0 | Notes |
|-------------|---------------------|-------|
| 0.2.2-rc.5  | Not declared | Verified with 1.3.x; 1.4.0 moves to the 0.3 client fence slot |
| 0.3.0-rc.2  | ✅ Verified | Declared minimum, offline browser suite + live slot inspect on 2026-12-16 |
| 0.3.0+ (0.3.x) | Declared | `^0.3.0-rc.2`; 0.3.0 final is expected to be compatible, not individually tested here |
| 0.4.0+ | ❌ Not supported | Outside the declared range |

## Upgrade Notes

- DSH 0.3.0-rc.2 rejects 1.3.17 with `incompatible-version`; install 1.4.0 or later.
- Restart/refresh DSH after the update. Host-side changes need a full Host restart; client changes arrive through the normal page load/HMR path.
- If another plugin also renders chat Mermaid, dsh-md-studio's explicit Mermaid layers are outermost (`order: -100`) and take precedence. Disable one of the two plugins if you prefer the other renderer.
