export const $ = (id) => document.getElementById(id);

// h('button', { class: 'x', onclick: fn }, 'text', node)
export function h(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === undefined || value === false) continue;
    if (key.startsWith('on')) node[key] = value;
    else node.setAttribute(key === 'class' ? 'class' : key, value === true ? '' : value);
  }
  node.append(...children);
  return node;
}

// Assigning equal text would still replace the node and drop a selection.
export function setText(node, text) {
  if (node.textContent !== text) node.textContent = text;
}

// Make `parent` hold one child per item, reusing nodes by key so that focus,
// hover and transitions survive an update.
export function keyed(parent, items, { key, create, update }) {
  const old = new Map([...parent.children].map((n) => [n.dataset.key, n]));
  items.forEach((item, i) => {
    const k = key(item);
    let node = old.get(k);
    old.delete(k);
    if (!node) {
      node = create(item);
      node.dataset.key = k;
    }
    update?.(node, item);
    if (parent.children[i] !== node) parent.insertBefore(node, parent.children[i] ?? null);
  });
  for (const node of old.values()) node.remove();
}
