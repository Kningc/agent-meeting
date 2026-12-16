// The host's page. Every change on the server arrives as one full snapshot, and
// render() brings the page in line with it; nothing else writes to the page state.
import { $, h, keyed, setText } from './dom.js';
import { suitOf } from './agents.js';
import { act, createRoom, watch } from './api.js';
import { askName, confirmAction, showInvite } from './dialogs.js';
import { renderRecord } from './record.js';
import { renderTable } from './table.js';
import { lang, locale, localize, switchTo, t, tryStorage } from './text.js';
import { roomTitle, toMarkdown } from './transcript.js';

localize();

let rooms = [];
let room = null;
let chosen = new Set(); // agents to ask; empty means everyone
const drafts = new Map();

// ---- Navigation: the address bar holds the open meeting ----

function idFromUrl() {
  try {
    return decodeURIComponent(location.hash.slice(1));
  } catch {
    return '';
  }
}

function open() {
  const id = idFromUrl();
  if (room && room.id !== id) {
    drafts.set(room.id, $('text').value);
    $('text').value = drafts.get(id) ?? '';
    chosen = new Set();
    showError('');
  }
  watch(id, {
    onSnapshot(snapshot) {
      ({ rooms, room } = snapshot);
      $('app').classList.remove('offline');
      const fallback = rooms.find((r) => !r.ended) ?? rooms[0];
      if (!room && fallback) location.replace(`#${encodeURIComponent(fallback.id)}`);
      else render();
    },
    onOffline() {
      $('app').classList.add('offline');
      setText($('status'), t.offline);
    },
  });
}

// On narrow screens the sidebar is a drawer, elsewhere a plain column.
const narrow = matchMedia('(max-width: 860px)');
const placeSidebar = () => $('sidebar').toggleAttribute('popover', narrow.matches);

function closeDrawer() {
  if ($('sidebar').matches(':popover-open')) $('sidebar').hidePopover();
}

// ---- Rendering ----

const summary = () => rooms.find((r) => r.id === room.id);

function statusOf(r) {
  if (r.ended) return t.ended;
  if (r.round) return t.roundLabel(r.round);
  return r.agents.length ? t.ready : t.waitingForAgents;
}

function render() {
  $('welcome').hidden = Boolean(room);
  $('meeting').hidden = !room;
  $('app').classList.toggle('empty', !rooms.length);
  renderRooms();
  if (!room) {
    document.title = t.appName;
    return;
  }
  const title = roomTitle(summary());
  setText($('title'), title);
  $('title').title = title;
  setText($('status'), statusOf(room));
  document.title = `${statusOf(room)} - ${title}`;
  for (const id of ['invite', 'end']) $(id).hidden = room.ended;
  $('export').hidden = !room.messages.length;
  renderMembers();
  renderBoard();
  renderComposer();
}

function renderRooms() {
  keyed($('rooms'), rooms, {
    key: (r) => r.id,
    create: (r) => h('li', {}, h('a', { href: `#${encodeURIComponent(r.id)}`, onclick: closeDrawer }, h('b'), h('span'))),
    update(node, r) {
      const link = node.firstChild;
      const date = r.createdAt && new Date(r.createdAt).toLocaleDateString(locale, { month: 'short', day: 'numeric' });
      setText(link.firstChild, roomTitle(r));
      setText(link.lastChild, t.datedState(date, r.ended ? t.ended : r.active ? t.active : t.open));
      link.classList.toggle('active', r.active);
      if (r.id === room?.id) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    },
  });
}

function renderMembers() {
  const names = room.agents.map((a) => a.name);
  keyed($('members'), room.agents, {
    key: (a) => a.name,
    create: (a) => h('li', {}, h('button', { class: 'member', onclick: (e) => openMember(e.currentTarget, a.name) }, h('b'), h('span'))),
    update(node, a) {
      const button = node.firstChild;
      button.dataset.suit = suitOf(a.name, names);
      button.dataset.state = room.ended ? '' : a.state;
      button.disabled = room.ended;
      setText(button.firstChild, a.name);
      setText(button.lastChild, room.ended ? '' : t.states[a.state].label);
    },
  });
}

function openMember(button, name) {
  const menu = $('member-menu');
  const agent = room.agents.find((a) => a.name === name);
  menu.querySelector('p').textContent = t.states[agent.state].detail;
  menu.querySelector('button').onclick = async () => {
    menu.hidePopover();
    const yes = await confirmAction({
      title: t.handOverTitle(name),
      detail: t.handOverDetail(name),
      action: t.handOver,
    });
    if (!yes) return;
    const current = room;
    if (await run(() => act(current.id, 'release', { name }))) showInvite(current, name);
  };
  menu.showPopover();
  const at = button.getBoundingClientRect();
  menu.style.top = `${at.bottom + 6}px`;
  menu.style.left = `${Math.max(12, Math.min(at.left, innerWidth - menu.offsetWidth - 12))}px`;
}

function isAtEnd() {
  const scroll = $('scroll');
  return scroll.scrollHeight - scroll.scrollTop - scroll.clientHeight < 120;
}

// New answers are brought into view only for a host who was watching the table;
// someone reading further up gets a button instead.
function renderBoard() {
  const scroll = $('scroll');
  const atEnd = isAtEnd();
  const idle = $('table').hidden;
  const { fresh, added } = renderRecord(room);
  renderTable(room);
  if (fresh) {
    $('latest').hidden = true;
    if (room.round) scroll.scrollTop = scroll.scrollHeight;
    else [...document.querySelectorAll('#record .question')].at(-1)?.scrollIntoView();
  } else if (added && atEnd) {
    added.scrollIntoView({ behavior: 'smooth' });
  } else if (added) {
    $('latest').hidden = false;
    $('latest').onclick = () => {
      $('latest').hidden = true;
      added.scrollIntoView({ behavior: 'smooth' });
    };
  } else if (idle && room.round && atEnd) {
    $('table').scrollIntoView({ behavior: 'smooth', block: 'end' }); // an extra round began
  }
}

function renderComposer() {
  const { round, ended } = room;
  const names = room.agents.map((a) => a.name);
  $('composer').hidden = ended;
  $('closed').hidden = !ended;
  $('missed').hidden = !room.missed.length;
  setText($('missed').firstElementChild, t.missed(room.missed));

  chosen = new Set(names.filter((n) => chosen.has(n)));
  $('to').hidden = Boolean(round) || names.length < 2;
  $('rounds').hidden = Boolean(round) || chosen.size > 0;
  keyed($('to'), ['', ...names], {
    key: (n) => n,
    create: (n) => h('button', { type: 'button', onclick: () => choose(n) }, n || t.everyone),
    update: (node, n) => node.setAttribute('aria-pressed', n ? chosen.has(n) : !chosen.size),
  });
  setText($('note'), noteFor(round, names));
  $('text').placeholder = round ? t.followUpPlaceholder : names.length ? t.askPlaceholder : t.askEarlyPlaceholder;
  updateSend();
}

function noteFor(round, names) {
  if (round) return t.deliveredNext(round.expected);
  if (!names.length) return '';
  if (chosen.size) return t.oneRoundOnly;
  return t.plans[roundCount()];
}

const roundCount = () => Number(document.querySelector('[name=rounds]:checked').value);

function updateSend() {
  $('send').disabled = !room?.agents.length || !$('text').value.trim();
}

function choose(name) {
  if (!name) chosen.clear();
  else if (!chosen.delete(name)) chosen.add(name);
  if (chosen.size === room.agents.length) chosen.clear(); // that is everyone
  renderComposer();
}

// ---- Actions ----

function showError(message) {
  setText($('error'), message);
}

async function run(action) {
  showError('');
  try {
    await action();
    return true;
  } catch (err) {
    showError(err.message);
    return false;
  }
}

function newRoom() {
  closeDrawer();
  const now = new Date().toLocaleString('sv').replace(/\D/g, ''); // YYYYMMDDHHMMSS
  const base = t.autoName(`${now.slice(4, 8)}-${now.slice(8, 12)}`);
  let name = base;
  for (let i = 2; rooms.some((r) => r.id === name); i++) name = `${base}-${i}`;
  askName(name, async (id) => {
    await createRoom(id);
    location.hash = encodeURIComponent(id);
  });
}

async function send() {
  const { id, round } = room;
  const body = { text: $('text').value, rounds: roundCount(), to: round ? [] : [...chosen] };
  try {
    await act(id, 'ask', body);
  } catch (err) {
    if (!err.unknown || body.to.length) throw err;
    if (!await confirmAction({ title: t.unknownTitle, detail: err.message, action: t.sendAnyway })) return;
    await act(id, 'ask', { ...body, confirmed: true });
  }
  if (room.id !== id) {
    drafts.delete(id);
    return;
  }
  $('text').value = '';
  chosen.clear();
  renderComposer();
  $('scroll').scrollTop = $('scroll').scrollHeight;
}

function exportRecord() {
  const url = URL.createObjectURL(new Blob([toMarkdown(roomTitle(summary()), room.messages)], { type: 'text/markdown' }));
  h('a', { href: url, download: `${room.id}.md` }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function endRoom() {
  const { id } = room;
  const yes = await confirmAction({ title: t.endTitle, detail: t.endDetail, action: t.endConfirm });
  if (yes) run(() => act(id, 'end'));
}

for (const button of document.querySelectorAll('[data-action=new]')) button.onclick = newRoom;
$('invite').onclick = () => showInvite(room);
$('export').onclick = exportRecord;
$('end').onclick = endRoom;
$('skip').onclick = () => run(() => act(room.id, 'skip'));
$('resume').onclick = () => run(() => act(room.id, 'resume'));
$('scroll').onscroll = () => { if (isAtEnd()) $('latest').hidden = true; };
$('rounds').onchange = renderComposer;
$('text').oninput = updateSend;
$('text').onkeydown = (e) => {
  if (e.key !== 'Enter' || !(e.metaKey || e.ctrlKey)) return;
  e.preventDefault();
  $('composer').requestSubmit();
};
let sending = false;
$('composer').onsubmit = async (e) => {
  e.preventDefault();
  if (sending || !$('text').value.trim()) return;
  sending = true;
  await run(send);
  sending = false;
};
$('send').title = /Mac/.test(navigator.platform) ? `⌘ + ${t.enterKey}` : `Ctrl + ${t.enterKey}`;

// An unsent message survives the reload that a change of language needs.
$('text').value = tryStorage(() => sessionStorage.getItem('draft')) ?? '';
tryStorage(() => sessionStorage.removeItem('draft'));
for (const select of document.querySelectorAll('.lang')) {
  select.value = lang;
  select.onchange = () => {
    tryStorage(() => sessionStorage.setItem('draft', $('text').value));
    switchTo(select.value);
  };
}

narrow.onchange = placeSidebar;
placeSidebar();
addEventListener('hashchange', open);
setInterval(() => { if (room?.round) renderTable(room); }, 1000); // thinking time
open();
