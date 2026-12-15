// The green table is whatever is happening now: agents taking their seats before
// the first question, then cards lying face down until everyone has answered.
import { $, h, keyed, setText } from './dom.js';
import { STATES, elapsed, invitation, suitOf } from './agents.js';
import { copy, showInvite } from './dialogs.js';
import { roundLabel } from './transcript.js';

const USUAL = ['Codex', 'Claude'];

function seat(room, name) {
  const note = h('span', {}, '复制邀请语');
  return h('button', {
    class: 'seat',
    onclick: async () => {
      if (await copy(invitation(room.id, name))) note.textContent = `已复制，去 ${name} 里发送`;
      else showInvite(room.id, name);
    },
  }, h('b', {}, name), note);
}

const card = () => h('div', { class: 'card' }, h('b'), h('span'));

function stateText({ state, since }) {
  return since ? `${STATES[state].label} ${elapsed(since)}` : STATES[state].label;
}

// Before the first question: who is here, and empty seats that hand out invitations.
function lobbyView({ agents }) {
  const names = agents.map((a) => a.name);
  return {
    title: names.length ? '到齐后，在下方提问' : '请 Agent 入座',
    hint: '在各自的 App 里打开本项目文件夹，新建对话，发送邀请语。',
    items: [
      ...agents.map((a) => ({ kind: 'card', name: a.name, state: a.state, text: stateText(a) })),
      ...USUAL.filter((n) => !names.includes(n)).map((name) => ({ kind: 'seat', name })),
      { kind: 'other', name: '其他 Agent' },
    ],
  };
}

function roundHint({ expected, answered }) {
  if (expected.length === 1) return '交卷后翻开';
  if (!answered.length) return '全部交卷后一起翻开';
  return `还差 ${expected.length - answered.length} 位，全部交卷后一起翻开`;
}

function roundView({ agents, round }) {
  return {
    title: roundLabel(round),
    hint: roundHint(round),
    items: round.expected.map((name) => {
      const agent = round.answered.includes(name) ? { state: 'answered' } : agents.find((a) => a.name === name);
      return { kind: 'card', name, state: agent.state, text: stateText(agent) };
    }),
  };
}

const CREATE = {
  card,
  seat,
  other: (room, name) => h('button', { class: 'seat', onclick: () => showInvite(room.id) }, h('b', {}, name), h('span', {}, '自己起名')),
};

export function renderTable(room) {
  const lobby = !room.round && !room.messages.length && !room.ended;
  const table = $('table');
  table.hidden = !room.round && !lobby;
  if (table.hidden) return;
  const { title, hint, items } = lobby ? lobbyView(room) : roundView(room);
  table.classList.toggle('lobby', lobby);
  setText($('table-title'), title);
  setText($('table-hint'), hint);
  $('skip').hidden = lobby;

  const names = room.agents.map((a) => a.name);
  keyed($('cards'), items, {
    key: (i) => JSON.stringify([room.id, i.kind, i.name]),
    create: (i) => CREATE[i.kind](room, i.name),
    update(node, i) {
      if (i.kind !== 'card') return;
      node.dataset.suit = suitOf(i.name, names);
      node.dataset.state = i.state;
      setText(node.firstChild, i.name);
      setText(node.lastChild, i.text);
    },
  });
}
