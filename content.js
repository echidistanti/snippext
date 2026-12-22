// Watches what is typed in the page and expands the combos in place.

const CANCELLED = Symbol();
const FIELD_TYPES = ['textarea', 'text', 'search', 'url', 'tel', 'email']; // never "password"

let state; // a promise, read at the first key press: most frames of a page never need it
chrome.storage.onChanged.addListener(() => (state = undefined));

async function loadState() {
  const [library, { enabled = true }] = await Promise.all([loadLibrary(), chrome.storage.local.get('enabled')]);
  const hosts = [location.hostname, ...Array.from(location.ancestorOrigins, (origin) => URL.parse(origin)?.hostname ?? '')];
  return { library, active: enabled && !isExcluded(hosts, library.excludedSites) };
}

// `beforeinput` and not `input`: a page can trigger a trusted `input` with execCommand and so read the combos one by one.
// For the same reason our own insertions do not come back here.
addEventListener('beforeinput', (e) => e.isTrusted && e.inputType === 'insertText' && check(e), true);
addEventListener('compositionend', (e) => e.isTrusted && check(e), true); // dead keys and input methods

async function check(event) {
  const target = event.composedPath()[0];
  state ??= loadState();
  await new Promise((resolve) => setTimeout(resolve)); // the character is not in the page yet
  const { library, active } = await state;
  if (!active || (library.waitForSpace && event.data !== ' ')) return;
  const caret = FIELD_TYPES.includes(target.type) ? fieldCaret(target) : target.isContentEditable && editorCaret(target, library);
  if (!caret) return;
  // the space goes away with the keyword (an email field already hides it; editors often write it as a no-break space)
  const typed = library.waitForSpace ? caret.typed.replace(/[ \u00A0]$/, '') : caret.typed;
  const combo = findCombo(library, typed);
  if (!combo) return;
  const env = { combos: library.combos, ask, clipboard: clipboardText, now: new Date(), answers: new Map() };
  try {
    await caret.replace(combo.keyword.length + caret.typed.length - typed.length, expandCombo(combo, env));
  } catch (e) {
    if (e !== CANCELLED) throw e;
  }
}

function ask(description) {
  const answer = prompt(description);
  if (answer === null) throw CANCELLED;
  return answer;
}

// The clipboard, through a paste that never reaches the page: this listener is registered before those of the page.
let onPaste;
addEventListener('paste', (e) => onPaste?.(e), true);

function clipboardText() {
  let text = '';
  onPaste = (e) => {
    text = e.clipboardData.getData('text/plain');
    e.preventDefault();
    e.stopImmediatePropagation();
  };
  document.execCommand('paste');
  onPaste = undefined;
  return text;
}

// execCommand is deprecated and has no replacement: it is the only insertion that keeps Ctrl+Z and that editors notice.
const insert = (text) => document.execCommand('insertText', false, text);

function fieldCaret(field) {
  if (/password/.test(field.autocomplete) || field.selectionStart !== field.selectionEnd) return;
  const end = field.selectionStart ?? field.value.length; // an email field does not tell where its caret is
  return {
    typed: field.value.slice(0, end),
    replace(length, { text, afterCaret }) {
      if (field.selectionStart === null) {
        const before = field.value.slice(0, -length);
        field.select();
        insert(before + text);
        return;
      }
      field.setSelectionRange(end - length, end);
      insert(text);
      if (afterCaret) field.setSelectionRange(field.selectionStart - afterCaret.length, field.selectionStart - afterCaret.length);
    },
  };
}

function editorCaret(editor, library) {
  const selection = editor.getRootNode().getSelection();
  let { focusNode: node, focusOffset: offset } = selection;
  if (!node || !selection.isCollapsed) return;
  if (node.nodeType !== Node.TEXT_NODE) {
    node = node.childNodes[offset - 1];
    while (node?.lastChild) node = node.lastChild;
    if (node?.nodeType !== Node.TEXT_NODE) return;
    offset = node.length;
  }

  // the text of the line can be split into many nodes: go back until there is enough of it for the longest keyword,
  // the character before it and the space after it
  const enough = 2 + Math.max(0, ...library.combos.map((c) => c.keyword.length));
  const block = blockOf(node);
  const walker = document.createTreeWalker(editor.getRootNode(), NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
  walker.currentNode = node;
  const parts = [{ node, text: node.data.slice(0, offset) }];
  let typed = parts[0].text;
  while (typed.length < enough) {
    const previous = walker.previousNode();
    if (!previous || previous === block || previous.nodeName === 'BR') break;
    if (previous.nodeType !== Node.TEXT_NODE) continue;
    if (blockOf(previous) !== block || !previous.parentElement.isContentEditable) break;
    parts.push({ node: previous, text: previous.data });
    typed = previous.data + typed;
  }

  return {
    typed,
    async replace(length, { text, afterCaret }) {
      let left = length;
      const first = parts.find((part) => (left -= part.text.length) <= 0);
      selection.setBaseAndExtent(first.node, -left, node, offset);
      await insertInto(node.parentElement, text);
      for (const _ of new Intl.Segmenter().segment(afterCaret)) selection.modify('move', 'backward', 'character');
    },
  };
}

/**
 * Lexical and Slate undo what they did not write, and WordPress does not see (nor save) the new lines. They get the text
 * as an event of their own, once they have noticed the selection.
 */
async function insertInto(element, text) {
  const framework = element.closest('[data-lexical-editor], [data-slate-editor]');
  const wordPress = text.includes('\n') && element.closest('.rich-text');
  if (!framework && !wordPress) return insert(text);
  const pause = () => new Promise((resolve) => setTimeout(resolve, 20));
  const data = new DataTransfer();
  data.setData('text/plain', text);
  const options = { bubbles: true, cancelable: true, composed: true };
  await pause();
  const ignored = framework
    ? framework.dispatchEvent(new InputEvent('beforeinput', { ...options, inputType: 'insertReplacementText', dataTransfer: data }))
    : wordPress.dispatchEvent(new ClipboardEvent('paste', { ...options, clipboardData: data }));
  if (ignored) insert(text);
  await pause();
}

function blockOf(node) {
  let element = node.parentElement;
  while (/^(inline|contents)$/.test(getComputedStyle(element).display) && element.parentElement) element = element.parentElement;
  return element;
}
