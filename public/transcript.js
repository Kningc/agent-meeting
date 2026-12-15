// Turns the flat message list into what the page shows: questions, follow-ups,
// and rounds whose answers belong side by side. Pure, so it is tested in Node.
export const HOST = '主持人';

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

export function roundLabel({ number, total, extra }) {
  if (extra) return '补充轮：回应追问';
  const task = number === 1 ? '独立作答' : '互相评审';
  if (total === 1) return task;
  return `第 ${total ? `${number}/${total}` : number} 轮：${task}`;
}

// A name the page made up says nothing; the first question does.
export function roomTitle({ id, topic }) {
  return topic && /^会议-[\d-]+$/.test(id) ? topic : id;
}

export function toMarkdown(id, messages) {
  const parts = [`# ${id}`];
  for (const block of toBlocks(messages)) {
    if (block.type === 'round') {
      parts.push(`### ${roundLabel(block)}`, ...block.answers.flatMap((a) => [`**${a.from}**`, a.text]));
    } else {
      const to = block.message.to ? ` → ${block.message.to.join('、')}` : '';
      parts.push(`## ${HOST}${to}${block.type === 'follow-up' ? '（追问）' : ''}`, block.message.text);
    }
  }
  return `${parts.join('\n\n')}\n`;
}
