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

export const STATES = {
  waiting: { label: '等待中', detail: '它在会议室里，随时可以收到提问。' },
  pending: { label: '待接收', detail: '提问已发出，它还没来取。' },
  thinking: { label: '思考中', detail: '它已拿到提问，还没交卷。' },
  answered: { label: '已交卷', detail: '它已交卷，还没回来等下一轮。' },
  away: { label: '未在等待', detail: '它暂时没在听。到它的对话里说“继续参会”即可。' },
};

export function elapsed(since) {
  const s = Math.max(0, Math.round((Date.now() - Date.parse(since)) / 1000));
  return s < 60 ? `${s} 秒` : `${Math.floor(s / 60)} 分 ${s % 60} 秒`;
}

// The address does not give a model the tools, only its client can load them. It
// is there so that a missing tool is reported with something to check against.
export const invitation = (room, name, origin = location.origin) => [
  `使用 roundtable 工具加入会议室「${room}」，参会名为「${name}」。`,
  '按返回的规则持续参会，直到会议结束。每次等待 max_wait 用 600 秒。',
  `如果没有 roundtable 工具，不要用其他方式代替，直接告诉我：本对话没有加载 MCP 服务 ${origin}/mcp。`,
].join('');
