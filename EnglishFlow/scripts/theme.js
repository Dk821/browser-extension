// The chosen theme is mirrored in localStorage so pages can apply it before first paint.
const MIRROR = 'englishflow.theme';

export function applyTheme(theme) {
  const system = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  if (theme) localStorage.setItem(MIRROR, theme);
  document.documentElement.dataset.theme = theme || system;
  return document.documentElement.dataset.theme;
}

export const applySavedTheme = () => applyTheme(localStorage.getItem(MIRROR));
