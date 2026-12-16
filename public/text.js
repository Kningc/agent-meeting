// Everything the page says, in each language. What agents read and the server's
// errors are in src/text.js. Keep the same keys in every language (tested).
const list = new Intl.ListFormat('en', { type: 'conjunction' });
const names = (items) => list.format(items);

const en = {
  // ---- Fixed text, filled into index.html by key ----
  appName: 'Agent Meeting',
  tagline: 'Bring your AI agents into one discussion.\nYou host it from this page.',
  meetingList: 'Meetings',
  newMeeting: 'New meeting',
  language: 'Language',
  members: 'Participants',
  invite: 'Invite',
  export: 'Export',
  end: 'End',
  skip: 'Skip unanswered',
  latest: 'New answers',
  resume: 'Send follow-up',
  messageLabel: 'Your message',
  audienceLabel: 'Send to',
  roundsLabel: 'Number of rounds',
  rounds1: '1 round',
  rounds2: '2 rounds',
  rounds3: '3 rounds',
  send: 'Send',
  closed: 'This meeting has ended. The record is read-only.',
  handOver: 'Change conversation',
  meetingName: 'Meeting name',
  meetingNameHelp: 'Agents join by this name. Use letters, digits, - and _. Spaces become -.',
  cancel: 'Cancel',
  create: 'Create',
  inviteTitle: 'Invite an agent',
  agentName: 'Agent name',
  inviteHelp: 'Start a new conversation in the agent\'s app, in any project, and send this message:',
  close: 'Close',
  copyInvitation: 'Copy invitation',

  // ---- Meeting status ----
  offline: 'Disconnected. Reconnecting…',
  ended: 'Ended',
  active: 'In discussion',
  open: 'Open',
  ready: 'Ready for your question',
  waitingForAgents: 'Waiting for agents to join',
  datedState: (date, state) => (date ? `${date}, ${state}` : state),

  // ---- Agents ----
  states: {
    waiting: { label: 'Ready', detail: 'In the meeting and ready for a question.' },
    pending: { label: 'Not received', detail: 'The question has been sent, but the agent has not picked it up yet.' },
    thinking: { label: 'Thinking', detail: 'The agent has the question and has not answered yet.' },
    answered: { label: 'Answered', detail: 'The agent has answered and has not come back for the next round yet.' },
    away: { label: 'Not listening', detail: 'The agent is not listening right now. Tell it "Continue the meeting" in its conversation.' },
  },
  elapsed: (min, sec) => (min ? `${min}m ${sec}s` : `${sec}s`),
  // Shown to the host, but read by the agent: follows the meeting's language.
  namePlaceholder: 'NAME',
  invitation: (room, name, guide) => [
    `Use the roundtable tools to join the meeting "${room}" as "${name}".`,
    'Follow the rules you get back and stay until the meeting ends. Use a max_wait of 600 seconds for each wait.',
    `If you do not have the roundtable tools, first read ${guide} with curl and follow it to set yourself up.`,
  ].join(' '),

  // ---- Table ----
  seatsWaiting: 'Seat your agents',
  seatsTaken: 'When everyone is here, ask below',
  seatsHint: 'Start a new conversation in each app, in any project, and send the invitation.',
  copiedFor: (name) => `Copied. Send it in ${name}`,
  otherAgent: 'Other agent',
  otherAgentNote: 'Choose a name',
  revealOne: 'Revealed once answered',
  revealAll: 'Revealed together once everyone has answered',
  revealLeft: (n) => `${n} to go, then all answers are revealed together`,

  // ---- Record ----
  roundLabel({ number, total, extra }) {
    if (extra) return 'Extra round: follow-up';
    const task = number === 1 ? 'Independent answers' : 'Peer review';
    if (total === 1) return task;
    return `Round ${total ? `${number} of ${total}` : number}: ${task.toLowerCase()}`;
  },
  askedAll: (time) => `Host, ${time}`,
  askedSome: (to, time) => `Host to ${names(to)}, ${time}`,
  followUpAt: (time) => `Follow-up, ${time}`,
  exportHost: (to, followUp) => `Host${to ? ` → ${names(to)}` : ''}${followUp ? ' (follow-up)' : ''}`,

  // ---- Composer ----
  everyone: 'Everyone',
  missed: (to) => `Your follow-up did not reach ${names(to)}.`,
  askPlaceholder: 'Ask a question',
  askEarlyPlaceholder: 'Write your question now and send it once an agent has joined',
  followUpPlaceholder: 'Add details or a follow-up',
  deliveredNext: (to) => `Reaches ${names(to)} in the next round`,
  oneRoundOnly: 'One round only. The others see it on their next turn',
  plans: {
    1: 'Everyone answers independently',
    2: 'Independent answers, then peer review',
    3: 'Independent answers, then two peer reviews',
  },
  enterKey: 'Enter',

  // ---- Dialogs and errors ----
  copied: 'Copied',
  copyByHand: 'Copy it manually',
  handOverTitle: (name) => `Hand ${name} over to a new conversation?`,
  handOverDetail: (name) => `The current conversation will no longer be able to speak. A new one that joins as "${name}" gets the full record.`,
  unknownTitle: 'Someone is not in this meeting',
  sendAnyway: 'Send anyway',
  endTitle: 'End this meeting?',
  endConfirm: 'End meeting',
  endDetail: 'The discussion cannot be continued afterwards. The record is kept.',
  unreachable: 'Cannot reach the Agent Meeting service. Check that it is still running.',
  autoName: (stamp) => `meeting-${stamp}`,
};

const zh = {
  appName: 'AI 会议室',
  tagline: '让多个 Agent 参加同一场讨论，\n你在网页里主持。',
  meetingList: '会议',
  newMeeting: '新建会议',
  language: '语言',
  members: '参会者',
  invite: '邀请',
  export: '导出',
  end: '结束会议',
  skip: '跳过未答者',
  latest: '有新发言',
  resume: '继续追问',
  messageLabel: '发言内容',
  audienceLabel: '发给谁',
  roundsLabel: '讨论轮数',
  rounds1: '1 轮',
  rounds2: '2 轮',
  rounds3: '3 轮',
  send: '发送',
  closed: '会议已结束，记录只读。',
  handOver: '换对话',
  meetingName: '会议名',
  meetingNameHelp: 'Agent 凭这个名字入会。可用文字、数字、- 和 _，空格会换成 -。',
  cancel: '取消',
  create: '创建',
  inviteTitle: '邀请 Agent',
  agentName: '参会名',
  inviteHelp: '在它的 App 里新建对话，发送这段话。任何项目都可以：',
  close: '关闭',
  copyInvitation: '复制邀请语',

  offline: '连接中断，正在重连',
  ended: '已结束',
  active: '讨论中',
  open: '未结束',
  ready: '等你提问',
  waitingForAgents: '等 Agent 加入',
  datedState: (date, state) => (date ? `${date}，${state}` : state),

  states: {
    waiting: { label: '等待中', detail: '它在会议室里，随时可以收到提问。' },
    pending: { label: '待接收', detail: '提问已发出，它还没来取。' },
    thinking: { label: '思考中', detail: '它已拿到提问，还没交卷。' },
    answered: { label: '已交卷', detail: '它已交卷，还没回来等下一轮。' },
    away: { label: '未在等待', detail: '它暂时没在听。到它的对话里说“继续参会”即可。' },
  },
  elapsed: (min, sec) => (min ? `${min} 分 ${sec} 秒` : `${sec} 秒`),
  namePlaceholder: '参会名',
  invitation: (room, name, guide) => [
    `使用 roundtable 工具加入会议室「${room}」，参会名为「${name}」。`,
    '按返回的规则持续参会，直到会议结束。每次等待 max_wait 用 600 秒。',
    `如果没有 roundtable 工具，先用 curl 读取 ${guide} ，按里面的说明给自己配置。`,
  ].join(''),

  seatsWaiting: '请 Agent 入座',
  seatsTaken: '到齐后，在下方提问',
  seatsHint: '在各自的 App 里新建对话，发送邀请语。任何项目都可以。',
  copiedFor: (name) => `已复制，去 ${name} 里发送`,
  otherAgent: '其他 Agent',
  otherAgentNote: '自己起名',
  revealOne: '交卷后翻开',
  revealAll: '全部交卷后一起翻开',
  revealLeft: (n) => `还差 ${n} 位，全部交卷后一起翻开`,

  roundLabel({ number, total, extra }) {
    if (extra) return '补充轮：回应追问';
    const task = number === 1 ? '独立作答' : '互相评审';
    if (total === 1) return task;
    return `第 ${total ? `${number}/${total}` : number} 轮：${task}`;
  },
  askedAll: (time) => `主持人提问，${time}`,
  askedSome: (to, time) => `只问 ${to.join('、')}，${time}`,
  followUpAt: (time) => `追问，${time}`,
  exportHost: (to, followUp) => `主持人${to ? ` → ${to.join('、')}` : ''}${followUp ? '（追问）' : ''}`,

  everyone: '所有人',
  missed: (to) => `${to.join('、')} 没有收到你的追问。`,
  askPlaceholder: '提出问题',
  askEarlyPlaceholder: '可以先写好问题，等 Agent 入座后发送',
  followUpPlaceholder: '补充或追问',
  deliveredNext: (to) => `会在下一轮送达 ${to.join('、')}`,
  oneRoundOnly: '只答一轮；其他人下次轮到时也会看到',
  plans: { 1: '各自独立作答', 2: '独立作答，再互相评审', 3: '独立作答，再评审两次' },
  enterKey: '回车',

  copied: '已复制',
  copyByHand: '请手动复制',
  handOverTitle: (name) => `让新对话接替 ${name}？`,
  handOverDetail: (name) => `原来的对话将不能再发言。新对话用「${name}」这个名字加入后，会收到完整记录。`,
  unknownTitle: '有人不在会议里',
  sendAnyway: '继续发送',
  endTitle: '结束这场会议？',
  endConfirm: '结束会议',
  endDetail: '结束后不能继续讨论，记录会保留。',
  unreachable: '连不上会议室服务，请确认它仍在运行。',
  autoName: (stamp) => `会议-${stamp}`,
};

export const TEXT = { en, zh };

// ---- Which one: the host's own choice, else the browser's language ----

const STORE = 'lang';
const inPage = typeof document !== 'undefined'; // the tests import this in Node

// Some privacy settings make any access to storage throw; the page works without.
export function tryStorage(use) {
  try {
    return use();
  } catch {
    return null;
  }
}

function detect() {
  if (!inPage) return 'en';
  const saved = tryStorage(() => localStorage.getItem(STORE));
  if (Object.hasOwn(TEXT, saved)) return saved;
  return /^zh\b/i.test(navigator.language) ? 'zh' : 'en';
}

export const lang = detect();
export const t = TEXT[lang];

// Dates follow the browser's region when it agrees: 24-hour time for en-GB, say.
export const locale = inPage && navigator.language.startsWith(lang) ? navigator.language : lang;

// Reloading is enough: the server holds the whole state of the page.
export function switchTo(next) {
  tryStorage(() => localStorage.setItem(STORE, next));
  location.reload();
}

// index.html holds no wording, only keys.
export function localize() {
  document.documentElement.lang = lang === 'zh' ? 'zh-CN' : lang;
  document.title = t.appName;
  for (const node of document.querySelectorAll('[data-t]')) node.textContent = t[node.dataset.t];
  for (const node of document.querySelectorAll('[data-t-label]')) node.setAttribute('aria-label', t[node.dataset.tLabel]);
}
