// utils.js — small helpers shared by the modules

export const $ = (id) => document.getElementById(id);
export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const DEG = 180 / Math.PI;

/** Number with a real minus sign; values that round to zero lose their sign. */
export function fmt(value, digits = 2) {
  const s = value.toFixed(digits);
  return Number(s) === 0 ? (0).toFixed(digits) : s.replace('-', '−');
}

export const signed = (value, digits = 2) => (Number(value.toFixed(digits)) > 0 ? '+' : '') + fmt(value, digits);

/** LaTeX as inline HTML, for use inside a template string. */
export const tex = (latex) => (window.katex ? window.katex.renderToString(latex, { throwOnError: false }) : latex);

/** Render LaTeX with KaTeX; plain source is shown if the library could not be loaded. */
export function renderTex(element, latex, displayMode = true) {
  if (window.katex) window.katex.render(latex, element, { displayMode, throwOnError: false });
  else element.textContent = latex;
}
