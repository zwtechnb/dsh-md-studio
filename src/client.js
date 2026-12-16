import React, { useEffect, useRef, useState } from 'react';
import { classifyFence, diagnostics, mountDiagramCard, mountMathCard, mountMarkdown, mountWidgetCard, watchMermaid } from './renderer.js';
import css from './style.css';
import katexCss from 'katex/dist/katex.min.css';
import highlightCss from 'highlight.js/styles/github-dark.css';

export const name = 'dsh-md-studio';
// NOTE: do NOT declare 'sidebarRight' here. Third-party packages that declare it
// can get stuck in the loader's waitingFor state (service never resolves outside
// the built-in UI packages), which prevents the whole plugin from activating —
// observed as chat Mermaid/SVG rendering silently dying in the real GUI (v1.3.6/1.3.7).
export const inject = ['slots', 'theme'];
const MARKDOWN_KEY = '@deepseek-ai/dsh-client-ui-sidebar-documentpreview/markdown';
const FENCE_SLOT = 'conversation.chat.markdown.fence';
const MERMAID_KEYS = ['mermaid', 'mermaidjs', 'mmd'];
const VERSION = '1.4.0';

function darkMode() { return document.body.hasAttribute('data-ds-dark-theme') || document.documentElement.dataset.theme === 'dark'; }

function useDomDarkMode() {
  const [dark, setDark] = useState(darkMode);
  useEffect(() => {
    const observer = new MutationObserver(() => setDark(darkMode()));
    observer.observe(document.body, { attributes: true, attributeFilter: ['data-ds-dark-theme'] });
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => observer.disconnect();
  }, []);
  return dark;
}

/**
 * Mount one imperative renderer card in a React-owned leaf. The legacy
 * renderer builder owns everything inside the leaf; React only owns the host
 * element and disposes the card on unmount, source change, or theme change.
 */
function FenceHost({ kind, source, title, dark }) {
  const host = useRef(null);
  const themeKey = kind === 'diagram' ? dark : false;
  useEffect(() => {
    const node = host.current;
    if (!node) return undefined;
    let dispose;
    if (kind === 'diagram') dispose = mountDiagramCard(node, source, Boolean(themeKey));
    else if (kind === 'widget') dispose = mountWidgetCard(node, source, title);
    else if (kind === 'math') dispose = mountMathCard(node, source);
    return () => {
      if (typeof dispose === 'function') dispose();
      else node.replaceChildren();
    };
  }, [kind, source, title, themeKey]);
  return React.createElement('div', { ref: host, className: 'mds-fence-host', 'data-mds-fence': kind });
}

function ThemedFenceHost(props) {
  const dark = props.useTheme((snapshot) => snapshot.active.colorScheme === 'dark');
  return React.createElement(FenceHost, { kind: props.kind, source: props.source, title: props.title, dark });
}

function DomThemeFenceHost(props) {
  const dark = useDomDarkMode();
  return React.createElement(FenceHost, { kind: props.kind, source: props.source, title: props.title, dark });
}

function ThemeFenceHost(props) {
  return typeof props.useTheme === 'function'
    ? React.createElement(ThemedFenceHost, props)
    : React.createElement(DomThemeFenceHost, props);
}

/**
 * A `conversation.chat.markdown.fence` HOC layer. Streaming fences keep the
 * official code block; once settled, the same triage as the document preview
 * chooses a Mermaid card, an SVG widget, or a KaTeX card. Returning `children`
 * leaves every other fence (including DSH's own math/diff layers) untouched.
 */
function ChatFenceLayer(props) {
  const { lang, code, streaming, meta, children, useTheme } = props;
  if (streaming) return children;
  const kind = classifyFence(lang, code);
  if (kind === undefined) return children;
  return React.createElement(ThemeFenceHost, { kind, source: code, title: meta, useTheme });
}

export function MarkdownBody({ content, resourceAddress, useResource }) {
  const resource = useResource(resourceAddress);
  const absolutePath = resource.value?.absolutePath;
  const root = useRef(null);
  const dark = useDomDarkMode();
  const [source, setSource] = useState(false);
  useEffect(() => {
    if (!root.current || source || content.kind !== 'text') return;
    root.current.dataset.state = 'rendering';
    let view = null;
    const frame = requestAnimationFrame(() => {
      if (!root.current || source) return;
      view = mountMarkdown(root.current, content.text, { documentPath: absolutePath, dark, resourceAddress });
    });
    return () => {
      cancelAnimationFrame(frame);
      view?.dispose();
    };
  }, [content.kind, content.text, absolutePath, dark, source]);
  if (content.kind !== 'text') return React.createElement('p', null, '正在读取文档…');
  return React.createElement('section', { className: 'mds-native', 'data-md-studio': VERSION },
    React.createElement('div', { className: 'mds-document-tools' },
      React.createElement('span', null, 'Markdown Studio'),
      React.createElement('button', { type: 'button', onClick: () => setSource(!source), 'aria-pressed': source }, source ? '阅读文档' : '查看源码')),
    source ? React.createElement('pre', { className: 'mds-raw-document' }, content.text)
      : React.createElement('div', { ref: root, 'data-document-markdown': true, 'data-mds-root': true }));
}

export function apply(ctx) {
  ctx.effect(() => {
    const tag = document.createElement('style');
    tag.dataset.plugin = name; tag.textContent = `${css}\n${katexCss}\n${highlightCss}`;
    document.head.append(tag);
    diagnostics.active = true;
    // A read-only diagnostic snapshot, no paths or document content.
    const previous = Object.getOwnPropertyDescriptor(window, '__dshMdStudio');
    Object.defineProperty(window, '__dshMdStudio', { configurable: true, get: () => Object.freeze({ ...diagnostics }) });
    return () => {
      tag.remove(); diagnostics.active = false;
      if (previous) Object.defineProperty(window, '__dshMdStudio', previous);
      else delete window.__dshMdStudio;
    };
  }, 'Markdown Studio: local styles and lifetime');
  // v1.4: DSH 0.3 routes every language-bearing chat fence through the official
  // fence slot. The HOC layer above renders our cards; this DOM fallback is kept
  // only for unlabeled fences (DSH does not delegate those) and for Markdown
  // surfaces that never pass a `renderCode` delegate. Slot-managed fences are
  // excluded so the two paths can never double-render a block.
  ctx.effect(() => {
    if (typeof document === 'undefined' || !document.body) return;
    const watcher = watchMermaid(document.body, { getDark: darkMode });
    const themeObserver = new MutationObserver(() => watcher.rebuildAll());
    themeObserver.observe(document.body, { attributes: true, attributeFilter: ['data-ds-dark-theme'] });
    themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => { themeObserver.disconnect(); watcher.dispose(); };
  }, 'Markdown Studio: unlabeled fence fallback');
  // A wildcard layer catches content-addressed SVG/tex fences of any language.
  // Mermaid gets explicit layers with a lower order so this plugin's diagram
  // card stays deterministic even when another Mermaid fence layer is present.
  for (const key of MERMAID_KEYS) {
    ctx.slots.inject(FENCE_SLOT, () => ctx.slots.register({
      name: FENCE_SLOT,
      key,
      id: `${name}/fence/mermaid`,
      order: -100,
    }, ChatFenceLayer));
  }
  ctx.slots.inject(FENCE_SLOT, () => ctx.slots.register({
    name: FENCE_SLOT,
    id: `${name}/fence`,
  }, ChatFenceLayer));
  // This is DSH's native document body, not a second side panel or a turnTail override.
  ctx.slots.inject('sidebar.right.tab.document', () => ctx.slots.register({
    name: 'sidebar.right.tab.document', key: MARKDOWN_KEY, priority: -100,
  }, MarkdownBody));
}
