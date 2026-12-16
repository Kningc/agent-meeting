// The green table is whatever is happening now: agents taking their seats before
// the first question, then cards lying face down until everyone has answered.
import { $, h, keyed, setText } from './dom.js';
import { elapsed, invitation, suitOf } from './agents.js';
import { copy, showInvite } from './dialogs.js';
import { t } from './text.js';

const USUAL = ['Codex', 'Claude'];

function seat(room, name) {
  const note = h('span', {}, t.copyInvitation);
  return h('button', {
    class: 'seat',
    onclick: async () => {
      if (await copy(invitation(room, name))) note.textContent = t.copiedFor(name);
      else showInvite(room, name);
    },
  }, h('b', {}, name), note);
}

const card = () => h('div', { class: 'card' }, h('b'), h('span'));

function stateText({ state, since }) {
  const { label } = t.states[state];
  return since ? `${label} ${elapsed(since)}` : label;
}

// Before the first question: who is here, and empty seats that hand out invitations.
function lobbyView({ agents }) {
  const names = agents.map((a) => a.name);
  return {
    title: names.length ? t.seatsTaken : t.seatsWaiting,
    hint: t.seatsHint,
    items: [
      ...agents.map((a) => ({ kind: 'card', name: a.name, state: a.state, text: stateText(a) })),
      ...USUAL.filter((n) => !names.includes(n)).map((name) => ({ kind: 'seat', name })),
      { kind: 'other', name: t.otherAgent },
    ],
  };
}

function roundHint({ expected, answered }) {
  if (expected.length === 1) return t.revealOne;
  if (!answered.length) return t.revealAll;
  return t.revealLeft(expected.length - answered.length);
}

function roundView({ agents, round }) {
  return {
    title: t.roundLabel(round),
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
  other: (room, name) => h('button', { class: 'seat', onclick: () => showInvite(room) }, h('b', {}, name), h('span', {}, t.otherAgentNote)),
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
