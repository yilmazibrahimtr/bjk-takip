(function (root) {
  'use strict';

  const key = 'tamga:tema:v1';
  const colors = { light: '#f1f3f9', dark: '#101426' };
  const valid = value => Object.hasOwn(colors, value);
  let theme = 'dark';
  try {
    const saved = root.localStorage.getItem(key);
    if (valid(saved)) theme = saved;
  } catch { }

  function apply() {
    const doc = root.document;
    if (!doc) return;
    doc.documentElement.dataset.theme = theme;
    doc.querySelector('meta[name="theme-color"]')?.setAttribute('content', colors[theme]);
    root.Android?.setAppearance?.(theme === 'light');
  }

  function set(value) {
    if (!valid(value)) return false;
    theme = value;
    apply();
    try { root.localStorage.setItem(key, theme); return true; }
    catch { return false; }
  }

  apply();
  root.TAMGA = root.TAMGA || {};
  root.TAMGA.theme = { get: () => theme, set };
})(typeof window !== 'undefined' ? window : globalThis);
