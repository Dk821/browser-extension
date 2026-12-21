// Minimal Markdown renderer for AI replies. Builds DOM nodes only, so model output is never parsed as HTML.
import { el } from '../utils/helpers.js';

function inline(parent, text) {
  for (const part of text.split(/(`[^`]+`|\*\*[^*]+\*\*)/)) {
    if (!part) continue;
    if (/^`[^`]+`$/.test(part)) parent.append(el('code', null, part.slice(1, -1)));
    else if (/^\*\*[^*]+\*\*$/.test(part)) parent.append(el('strong', null, part.slice(2, -2)));
    else parent.append(part);
  }
  return parent;
}

export function markdown(source) {
  const root = el('div', 'md');
  let code = null;
  let list = null;
  for (const line of String(source).split(/\r?\n/)) {
    if (line.trim().startsWith('```')) {
      if (code) { root.append(el('pre', null, code.join('\n'))); code = null; } else code = [];
      list = null;
      continue;
    }
    if (code) { code.push(line); continue; }
    const item = line.match(/^\s*(?:([-*])|\d+\.)\s+(.*)/);
    if (item) {
      const tag = item[1] ? 'ul' : 'ol';
      if (!list || list.tagName.toLowerCase() !== tag) { list = el(tag); root.append(list); }
      list.append(inline(el('li'), item[2]));
      continue;
    }
    list = null;
    if (!line.trim()) continue;
    const head = line.match(/^#{1,6}\s+(.*)/);
    root.append(inline(el(head ? 'h3' : 'p'), head ? head[1] : line));
  }
  if (code) root.append(el('pre', null, code.join('\n')));
  return root;
}
