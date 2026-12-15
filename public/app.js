// The host's page. Every change on the server arrives as one full snapshot, and
// render() brings the page in line with it; nothing else writes to the page state.
import { $, h, keyed, setText } from './dom.js';
import { STATES, suitOf } from './agents.js';
import { act, createRoom, watch } from './api.js';
import { askName, confirmAction, showInvite } from './dialogs.js';
import { renderRecord } from './record.js';
import { renderTable } from './table.js';
import { roomTitle, roundLabel, toMarkdown } from './transcript.js';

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
      setText($('status'), '连接中断，正在重连');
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
  if (r.ended) return '已结束';
  if (r.round) return roundLabel(r.round);
  return r.agents.length ? '等你提问' : '等 Agent 加入';
}

function render() {
  $('welcome').hidden = Boolean(room);
  $('meeting').hidden = !room;
  $('app').classList.toggle('empty', !rooms.length);
  renderRooms();
  if (!room) {
    document.title = 'AI 会议室';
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
      const date = r.createdAt && new Date(r.createdAt).toLocaleDateString('zh-CN', { month: 'long', day: 'numeric' });
      setText(link.firstChild, roomTitle(r));
      setText(link.lastChild, [date, r.ended ? '已结束' : r.active ? '讨论中' : '未结束'].filter(Boolean).join('，'));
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
      setText(button.lastChild, room.ended ? '' : STATES[a.state].label);
    },
  });
}

function openMember(button, name) {
  const menu = $('member-menu');
  const agent = room.agents.find((a) => a.name === name);
  menu.querySelector('p').textContent = STATES[agent.state].detail;
  menu.querySelector('button').onclick = async () => {
    menu.hidePopover();
    const yes = await confirmAction({
      title: `让新对话接替 ${name}？`,
      detail: `原来的对话将不能再发言。新对话用「${name}」这个名字加入后，会收到完整记录。`,
      action: '换对话',
    });
    if (!yes) return;
    const { id } = room;
    if (await run(() => act(id, 'release', { name }))) showInvite(id, name);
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
  setText($('missed').firstElementChild, `${room.missed.join('、')} 没有收到你的追问。`);

  chosen = new Set(names.filter((n) => chosen.has(n)));
  $('to').hidden = Boolean(round) || names.length < 2;
  $('rounds').hidden = Boolean(round) || chosen.size > 0;
  keyed($('to'), ['', ...names], {
    key: (n) => n,
    create: (n) => h('button', { type: 'button', onclick: () => choose(n) }, n || '所有人'),
    update: (node, n) => node.setAttribute('aria-pressed', n ? chosen.has(n) : !chosen.size),
  });
  setText($('note'), noteFor(round, names));
  $('text').placeholder = round ? '补充或追问' : names.length ? '提出问题' : '可以先写好问题，等 Agent 入座后发送';
  updateSend();
}

function noteFor(round, names) {
  if (round) return `会在下一轮送达 ${round.expected.join('、')}`;
  if (!names.length) return '';
  if (chosen.size) return '只答一轮；其他人下次轮到时也会看到';
  return { 1: '各自独立作答', 2: '独立作答，再互相评审', 3: '独立作答，再评审两次' }[roundCount()];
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
  const base = `会议-${now.slice(4, 8)}-${now.slice(8, 12)}`;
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
    if (!await confirmAction({ title: '有人不在会议里', detail: `${err.message}。`, action: '继续发送' })) return;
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
  const yes = await confirmAction({ title: '结束这场会议？', detail: '结束后不能继续讨论，记录会保留。', action: '结束会议' });
  if (yes) run(() => act(id, 'end'));
}

for (const button of document.querySelectorAll('[data-action=new]')) button.onclick = newRoom;
$('invite').onclick = () => showInvite(room.id);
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
$('send').title = /Mac/.test(navigator.platform) ? '⌘ + 回车' : 'Ctrl + 回车';

narrow.onchange = placeSidebar;
placeSidebar();
addEventListener('hashchange', open);
setInterval(() => { if (room?.round) renderTable(room); }, 1000); // thinking time
open();
