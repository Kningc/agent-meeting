import { $, setText } from './dom.js';
import { invitation, toName } from './agents.js';
import { t } from './text.js';

for (const button of document.querySelectorAll('dialog [data-close]')) {
  button.onclick = () => button.closest('dialog').close();
}

export function confirmAction({ title, detail, action }) {
  const dialog = $('confirm-dialog');
  dialog.querySelector('h2').textContent = title;
  dialog.querySelector('form > p').textContent = detail;
  dialog.querySelector('[value=yes]').textContent = action;
  dialog.returnValue = '';
  dialog.showModal();
  return new Promise((resolve) => {
    dialog.addEventListener('close', () => resolve(dialog.returnValue === 'yes'), { once: true });
  });
}

// Stays open with the reason when the name is refused.
export function askName(suggestion, create) {
  const dialog = $('new-dialog');
  const input = $('new-name');
  const problem = dialog.querySelector('.problem');
  input.value = suggestion;
  problem.textContent = '';
  dialog.querySelector('form').onsubmit = async (e) => {
    e.preventDefault();
    try {
      await create(toName(input.value));
      dialog.close();
    } catch (err) {
      problem.textContent = err.message;
    }
  };
  dialog.showModal();
  input.select();
}

export async function copy(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false; // no permission: the text stays selectable in the dialog
  }
}

export function showInvite(room, name = '') {
  const dialog = $('invite-dialog');
  const input = $('invite-name');
  const submit = dialog.querySelector('.primary');
  const refresh = () => {
    const given = toName(input.value);
    setText($('invite-text'), invitation(room, given));
    submit.textContent = t.copyInvitation;
    submit.disabled = !given;
  };
  input.value = name;
  input.oninput = refresh;
  dialog.querySelector('form').onsubmit = async (e) => {
    e.preventDefault();
    if (await copy($('invite-text').textContent)) submit.textContent = t.copied;
    else {
      getSelection().selectAllChildren($('invite-text'));
      submit.textContent = t.copyByHand;
    }
  };
  refresh();
  dialog.showModal();
}
