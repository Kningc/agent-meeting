// Turns the flat message list into what the page shows: questions, follow-ups,
// and rounds whose answers belong side by side. Pure, so it is tested in Node.
import { t } from './text.js';

export const HOST = '主持人'; // an identifier in saved messages, see src/rooms.js

export function toBlocks(messages) {
  const blocks = [];
  let guess = 0; // round number for records saved before messages carried one
  for (const m of messages) {
    const last = blocks.at(-1);
    if (m.from === HOST) {
      if (!m.followUp) guess = 0;
      blocks.push({ type: m.followUp ? 'follow-up' : 'question', message: m });
      continue;
    }
    const sameRound = last?.type === 'round'
      && last.number === (m.round?.number ?? last.number)
      && !last.answers.some((a) => a.from === m.from);
    if (sameRound) {
      last.answers.push(m);
      continue;
    }
    guess += 1;
    blocks.push({ type: 'round', number: guess, ...m.round, answers: [m] });
  }
  return blocks;
}

// A name the page made up, in any language, says nothing; the first question does.
export function roomTitle({ id, topic }) {
  return topic && /^(会议|meeting)-[\d-]+$/.test(id) ? topic : id;
}

export function toMarkdown(id, messages, text = t) {
  const parts = [`# ${id}`];
  for (const block of toBlocks(messages)) {
    if (block.type === 'round') {
      parts.push(`### ${text.roundLabel(block)}`, ...block.answers.flatMap((a) => [`**${a.from}**`, a.text]));
    } else {
      parts.push(`## ${text.exportHost(block.message.to, block.type === 'follow-up')}`, block.message.text);
    }
  }
  return `${parts.join('\n\n')}\n`;
}
