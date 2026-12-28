// The module list and hash routing: #/<page>/<detail>
export const PAGES = [
  { id: 'home', label: 'Dashboard', icon: 'layout-dashboard' },
  { id: 'grammar', label: 'Grammar', icon: 'book-open' },
  { id: 'quiz', label: 'Daily Quiz', icon: 'circle-help' },
  { id: 'conversations', label: 'Conversations', icon: 'messages-square' },
  { id: 'vocabulary', label: 'Vocabulary', icon: 'library' },
  { id: 'sentence-builder', label: 'Sentence Builder', icon: 'shuffle' },
  { id: 'common-mistakes', label: 'Common Mistakes', icon: 'triangle-alert' },
  { id: 'phrasal-verbs', label: 'Phrasal Verbs', icon: 'puzzle' },
  { id: 'idioms', label: 'Idioms', icon: 'quote' },
  { id: 'reading', label: 'Reading Practice', icon: 'book-text' },
  { id: 'settings', label: 'Settings', icon: 'settings' },
];

export function parseHash(hash) {
  const [page, detail] = hash.replace(/^#\/?/, '').split('/');
  return { page: PAGES.some((p) => p.id === page) ? page : 'home', detail: detail ? decodeURIComponent(detail) : null };
}

export const href = (page, detail) => `#/${page}${detail ? `/${encodeURIComponent(detail)}` : ''}`;

export const dashboardUrl = (page) => chrome.runtime.getURL(`dashboard/index.html${href(page)}`);
