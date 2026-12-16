// The written record. Blocks are only ever appended, and existing nodes are left
// alone, so selecting text in a running meeting works.
import { $, h } from './dom.js';
import { suitOf } from './agents.js';
import { renderMarkdown } from './markdown.js';
import { locale, t } from './text.js';
import { toBlocks } from './transcript.js';

let shown = { room: null, count: 0 };

function prose(text, cls = '') {
  const node = h('div', { class: `prose ${cls}` });
  node.innerHTML = renderMarkdown(text); // escapes raw HTML, see markdown.js
  return node;
}

const clock = (at) => new Date(at).toLocaleTimeString(locale, { timeStyle: 'short' });

const views = {
  question({ message: m }) {
    const brief = m.text.length <= 60 && !m.text.includes('\n');
    return h('section', { class: 'question' },
      h('p', { class: 'meta' }, m.to ? t.askedSome(m.to, clock(m.at)) : t.askedAll(clock(m.at))),
      prose(m.text, brief ? 'brief' : ''));
  },
  'follow-up'({ message: m }) {
    return h('section', { class: 'follow-up' }, h('p', { class: 'meta' }, t.followUpAt(clock(m.at))), prose(m.text));
  },
  round(block, names) {
    return h('section', { class: 'round' },
      h('h2', { class: 'meta' }, t.roundLabel(block)),
      h('div', { class: 'answers' }, ...block.answers.map((a) => h('article', { 'data-suit': suitOf(a.from, names) },
        h('h3', {}, a.from), prose(a.text)))));
  },
};

// Returns the first new node when something was added to a record already on screen.
export function renderRecord(room) {
  const record = $('record');
  const blocks = toBlocks(room.messages);
  const fresh = shown.room !== room.id || blocks.length < shown.count;
  if (fresh) {
    record.replaceChildren();
    shown = { room: room.id, count: 0 };
  }
  const names = room.agents.map((a) => a.name);
  const added = blocks.slice(shown.count).map((b) => views[b.type](b, names));
  if (!fresh) {
    for (const node of added) node.classList.add('new'); // turns the cards over
  }
  record.append(...added);
  shown.count = blocks.length;
  return { fresh, added: added[0] };
}
