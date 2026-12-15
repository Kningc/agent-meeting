// Agent text can quote untrusted pages or files, so raw HTML and images are off
// and only http(s) links are clickable.
import MarkdownIt from './vendor/markdown-it.js';

const CJK = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}　-〿＀-￯“”‘’…—]/u;

const md = new MarkdownIt({ html: false, breaks: true, linkify: false }).disable('image');
md.validateLink = (url) => /^https?:\/\//i.test(url);

// CommonMark decides where emphasis ends from spaces, which Chinese text lacks:
// `**注意：**后面` would stay literal. Next to CJK, only whitespace blocks a `*` run.
md.inline.State = class extends md.inline.State {
  scanDelims(start, canSplitWord) {
    const result = super.scanDelims(start, canSplitWord);
    if (this.src[start] !== '*') return result;
    const prev = this.src[start - 1] ?? ' ';
    const next = this.src[start + result.length] ?? ' ';
    if (CJK.test(prev) || CJK.test(next)) {
      result.can_open = !/\s/.test(next);
      result.can_close = !/\s/.test(prev);
    }
    return result;
  }
};

const { rules } = md.renderer;
rules.link_open = (tokens, i, options, env, self) => {
  tokens[i].attrSet('target', '_blank');
  tokens[i].attrSet('rel', 'noopener noreferrer');
  return self.renderToken(tokens, i, options);
};
rules.table_open = () => '<div class="table"><table>\n';
rules.table_close = () => '</table></div>\n';

export const renderMarkdown = (text) => md.render(text);
