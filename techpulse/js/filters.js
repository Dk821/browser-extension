// Client-side keyword filters and search. These are NOT official HN categories.

// [term, caseSensitive]. Terms match on word boundaries so "AI" doesn't match "said"/"Spain".
const AI_TERMS = [
  ['AI', true], ['A.I.', true], ['artificial intelligence'], ['machine learning'], ['deep learning'],
  ['neural net'], ['neural network'], ['LLM'], ['LLMs'], ['GPT'], ['ChatGPT'], ['OpenAI'], ['Anthropic'],
  ['Claude'], ['Gemini'], ['Llama'], ['Mistral'], ['DeepSeek'], ['Copilot'], ['diffusion model'],
  ['language model'], ['generative AI'], ['transformer model'], ['RAG', true], ['embeddings'],
  ['fine-tuning'], ['fine-tuned'], ['agentic'], ['prompt injection'], ['Stable Diffusion'], ['Hugging Face'], ['Midjourney'],
  ['computer vision'], ['reinforcement learning'],
];

const CODING_TERMS = [
  ['programming'], ['programmer'], ['developer'], ['compiler'], ['interpreter'], ['debugger'],
  ['debugging'], ['refactor'], ['codebase'], ['source code'], ['open-source code'], ['API'], ['SDK'],
  ['framework'], ['JavaScript'], ['TypeScript'], ['Python'], ['Rust', true], ['Golang'],
  ['Zig'], ['Kotlin'], ['Swift', true], ['Haskell'], ['Elixir'], ['Clojure'], ['OCaml'], ['Lisp'],
  ['Java', true], ['PHP'], ['Ruby', true], ['C++'], ['C#'], ['WebAssembly'], ['Wasm'], ['React'], ['Node.js'],
  ['Deno'], ['SQL'], ['SQLite'], ['PostgreSQL'], ['Postgres'], ['database'], ['Linux'], ['Linux kernel'],
  ['Docker'], ['Kubernetes'], ['regex'], ['syntax'], ['algorithm'], ['unit test'], 
  ['CSS'], ['HTML'], ['vim'], ['Neovim'], ['VS Code'], ['CLI'], ['shell script'], ['bash'],
  ['git', true], ['type system'], ['memory safety'], ['concurrency'], ['software engineer'],
];

const GITHUB_TERMS = [
  ['GitHub'], ['GitLab'], ['Codeberg'], ['open source'], ['open-source'], ['FOSS'], ['repository'],
  ['repo'], ['pull request'], ['maintainer'], ['MIT license'], ['GPL'], ['Apache license'],
  ['self-hosted'], ['self-host'],
];

const GITHUB_HOSTS = ['github.com', 'gitlab.com', 'codeberg.org', 'sr.ht'];

function escapeRe(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function compile(terms) {
  // Case-insensitive terms are grouped; case-sensitive ones get their own regex.
  const insens = [];
  const sens = [];
  for (const [term, cs] of terms) (cs ? sens : insens).push(escapeRe(term));
  const wrap = (list) => `(?<![\\w])(?:${list.join('|')})(?![\\w])`;
  const res = [];
  if (insens.length) res.push(new RegExp(wrap(insens), 'i'));
  if (sens.length) res.push(new RegExp(wrap(sens)));
  return (text) => res.some((re) => re.test(text));
}

const matchAI = compile(AI_TERMS);
const matchCoding = compile(CODING_TERMS);
const matchGitHub = compile(GITHUB_TERMS);

const matchers = {
  ai: (s) => matchAI(s.title),
  coding: (s) => matchCoding(s.title),
  github: (s) => matchGitHub(s.title) || GITHUB_HOSTS.some((h) => s.host === h || s.host.endsWith('.' + h)),
};

export function matchesCategory(category, story) {
  const m = matchers[category];
  return m ? m(story) : true;
}

export function filterByCategory(category, stories) {
  return matchers[category] ? stories.filter(matchers[category]) : stories;
}

/** Label for a card: Show HN / Ask HN by title prefix, then the first matching keyword category. */
export function labelFor(story) {
  if (/^show hn\b/i.test(story.title)) return 'Show HN';
  if (/^ask hn\b/i.test(story.title)) return 'Ask HN';
  if (matchers.ai(story)) return 'AI';
  if (matchers.github(story)) return 'GitHub';
  if (matchers.coding(story)) return 'Coding';
  return 'Tech';
}

/** Case-insensitive search over title and domain; every whitespace-separated word must match. */
export function searchStories(stories, query) {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return stories;
  return stories.filter((s) => {
    const hay = `${s.title} ${s.host}`.toLowerCase();
    return words.every((w) => hay.includes(w));
  });
}
