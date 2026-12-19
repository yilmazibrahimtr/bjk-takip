(function (root) {
  'use strict';
  const key = 'tamga:tema:v1';
  const themes = {
    koz: ['dark', '#0f151c'], orhun: ['light', '#e3ddd3'],
    ultra: ['dark', '#0b0d23'], minimal: ['light', '#ffffff']
  };
  const normalize = v => v === 'dark' ? 'koz' : v === 'light' ? 'orhun' :
    typeof v === 'string' && Object.hasOwn(themes, v) ? v : null;
  let theme = 'koz';
  try { theme = normalize(root.localStorage.getItem(key)) || theme; } catch { }

  function apply(legacy) {
    const doc = root.document;
    if (!doc) return;
    const [mode, color] = themes[theme];
    doc.documentElement.dataset.theme = mode;
    doc.documentElement.dataset.palette = theme;
    const bar = legacy === 'light' ? '#f1f3f9' : legacy === 'dark' ? '#101113' : color;
    doc.querySelector('meta[name="theme-color"]')?.setAttribute('content', bar);
    root.Android?.setAppearance?.(mode === 'light');
  }

  function set(value) {
    const next = normalize(value);
    if (!next) return false;
    theme = next;
    apply(value);
    try { root.localStorage.setItem(key, theme); return true; }
    catch { return false; }
  }

  apply();
  root.TAMGA = root.TAMGA || {};
  root.TAMGA.theme = { get: () => themes[theme][0], palette: () => theme, set };
})(typeof window !== 'undefined' ? window : globalThis);
