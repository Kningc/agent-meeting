import { TEXT, t } from './text.js';

// How an agent looks and reads, wherever it appears.
const KNOWN = { codex: 'codex', claude: 'claude' };
const OTHERS = ['plum', 'ochre', 'steel', 'rose'];

// Each name keeps one colour for the whole meeting.
export function suitOf(name, names = []) {
  const known = KNOWN[name.toLowerCase()];
  if (known) return known;
  const others = names.filter((n) => !KNOWN[n.toLowerCase()]);
  return OTHERS[Math.max(0, others.indexOf(name)) % OTHERS.length];
}

export function elapsed(since) {
  const s = Math.max(0, Math.round((Date.now() - Date.parse(since)) / 1000));
  return t.elapsed(Math.floor(s / 60), s % 60);
}

// Names travel through invitations and @mentions, so they have no spaces.
export const toName = (text) => text.trim().replace(/\s+/g, '-');

// Works in any project: an agent without the tools is pointed to the guide that
// tells it how to add them to its own client. In the meeting's language, like
// everything else its agents read.
export const invitation = (room, name, origin = location.origin) => {
  const text = TEXT[room.lang];
  return text.invitation(room.id, name || text.namePlaceholder, `${origin}/install.md`);
};
