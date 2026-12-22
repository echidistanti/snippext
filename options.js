const $ = (id) => document.getElementById(id);
const editor = $('editor');
const form = editor.querySelector('form');
const sync = chrome.storage.sync;

let library;
let editing; // the combo in the dialog, undefined for a new one

/** Create an element: text goes in as text, never as HTML. */
function h(tag, props, ...children) {
  const element = Object.assign(document.createElement(tag), props);
  element.append(...children);
  return element;
}

const icon = (name) => h('i', { className: `icon ${name}` });

const status = (text, isError = false) => {
  $('status').textContent = text;
  $('status').classList.toggle('error', isError);
};

function explain(error) {
  if (/QUOTA_?BYTES_?PER_?ITEM/i.test(error.message)) return 'This is too long: Chrome syncs at most 8 KB per combo.';
  if (/QUOTA_?BYTES/i.test(error.message)) return 'Not saved: Chrome syncs at most 100 KB in all, and this would go over.';
  if (/MAX_?ITEMS/i.test(error.message)) return 'Not saved: Chrome syncs at most 512 combos and groups.';
  return `Not saved: ${error.message}`;
}

/** Run a change of the storage; the page is drawn again by onChanged. */
const save = (change) => change.catch((error) => (status(explain(error), true), render()));

const put = (prefix, object) => sync.set({ [prefix + object.uuid]: toItem({ ...object, modificationDateTime: timestamp() }) });

// ---- The list

async function render() {
  library = await loadLibrary();
  const used = await sync.getBytesInUse(null);
  const { combos, groups } = library;
  $('usage').textContent = `${combos.length} ${combos.length === 1 ? 'combo' : 'combos'}, ${Math.ceil(used / 1024)} of ${sync.QUOTA_BYTES / 1024} KB synced`;

  const byText = (key) => (a, b) => (a[key] ?? '').localeCompare(b[key] ?? '');
  combos.sort(byText('keyword'));
  groups.sort(byText('name'));
  const known = new Set(groups.map((g) => g.uuid));
  const loose = combos.filter((c) => !known.has(c.group));

  const focused = document.activeElement.id;
  $('library').replaceChildren(
    ...(loose.length ? [h('section', {}, ...(groups.length ? [h('h2', {}, 'No group')] : []), comboList(loose))] : []),
    ...groups.map((g) => groupSection(g, combos.filter((c) => c.group === g.uuid))),
    ...(combos.length ? [] : [h('p', { className: 'empty' }, 'No combos yet. Create one, or import the list you use in Mantice or Beeftext.')]),
  );
  if (focused) $(focused)?.focus();
  $('wait-for-space').checked = library.waitForSpace;
  if (document.activeElement !== $('excluded')) $('excluded').value = library.excludedSites.join('\n');
}

const toggle = (prefix, object, label) =>
  h('input', {
    type: 'checkbox',
    className: 'switch',
    id: prefix + object.uuid,
    checked: object.enabled,
    ariaLabel: label,
    onchange: (e) => save(put(prefix, { ...object, enabled: e.target.checked })),
  });

function groupSection(group, combos) {
  const name = h('input', {
    id: 'name-' + group.uuid,
    className: 'group-name',
    value: group.name ?? '',
    ariaLabel: 'Group name',
    onchange: (e) => save(put('g:', { ...group, name: e.target.value.trim() || 'Group' })),
  });
  const remove = h('button', {
    id: 'delete-' + group.uuid,
    className: 'quiet',
    title: 'Delete group',
    ariaLabel: `Delete the group ${group.name}`,
    onclick: () => confirm(`Delete the group “${group.name}”? Its combos stay, outside any group.`) && save(sync.remove('g:' + group.uuid)),
  }, icon('trash-2'));
  const heading = h('div', { className: 'group' }, toggle('g:', group, `Group ${group.name} on`), name, remove);
  return h('section', { className: group.enabled ? '' : 'off' }, heading, combos.length ? comboList(combos) : h('p', {}, 'Empty group.'));
}

const comboList = (combos) =>
  h('ul', {}, ...combos.map((c) => {
    const open = h('button', { id: 'edit-' + c.uuid, className: 'combo', onclick: () => edit(c) }, h('kbd', {}, c.keyword), h('span', {}, c.name ?? c.snippet), icon('pencil'));
    return h('li', { className: c.enabled ? '' : 'off' }, toggle('c:', c, `${c.keyword} on`), open);
  }));

// ---- The dialog

function edit(combo) {
  editing = combo;
  $('editor-title').textContent = combo ? 'Edit combo' : 'New combo';
  $('editor-error').textContent = '';
  $('delete').hidden = !combo;
  form.group.replaceChildren(new Option('No group', ''), ...library.groups.map((g) => new Option(g.name, g.uuid)));
  form.keyword.value = combo?.keyword ?? '';
  form.snippet.value = combo?.snippet ?? '';
  form.elements.name.value = combo?.name ?? '';
  form.group.value = library.groups.some((g) => g.uuid === combo?.group) ? combo.group : '';
  form.loose.checked = combo?.matchingMode === 2;
  form.ignoreCase.checked = combo?.caseSensitivity === 2;
  form.keyword.oninput();
  editor.showModal();
}

form.keyword.oninput = () => {
  $('duplicate').hidden = !library.combos.some((c) => c.keyword === form.keyword.value.trim() && c.uuid !== editing?.uuid);
};

form.onsubmit = async (e) => {
  e.preventDefault();
  const keyword = form.keyword.value.trim();
  if (!keyword) return ($('editor-error').textContent = 'The keyword cannot be only spaces.');
  const combo = {
    uuid: crypto.randomUUID(),
    creationDateTime: timestamp(),
    enabled: true,
    ...editing,
    keyword,
    snippet: form.snippet.value,
    name: form.elements.name.value.trim(),
    group: form.group.value,
    matchingMode: form.loose.checked ? 2 : 1,
    caseSensitivity: form.ignoreCase.checked ? 2 : 1,
  };
  try {
    await put('c:', combo);
    editor.close();
  } catch (error) {
    $('editor-error').textContent = explain(error);
  }
};

$('cancel').onclick = () => editor.close();
$('delete').onclick = async () => {
  if (!confirm(`Delete the combo “${editing.keyword}”?`)) return;
  await save(sync.remove('c:' + editing.uuid));
  editor.close();
};

// ---- Toolbar

$('new-combo').onclick = () => edit();
$('new-group').onclick = async () => {
  const uuid = crypto.randomUUID();
  await save(put('g:', { uuid, name: 'New group', enabled: true, creationDateTime: timestamp() }));
  await render();
  $('name-' + uuid)?.select();
};

$('export').onclick = () => {
  const url = URL.createObjectURL(new Blob([exportLibrary(library)], { type: 'application/json' }));
  h('a', { href: url, download: 'snippext-combos.json' }).click();
  URL.revokeObjectURL(url);
};

$('import').onclick = () => $('file').click();
$('file').onchange = async (e) => {
  const [file] = e.target.files;
  e.target.value = ''; // so that the same file can be chosen again
  let plan;
  try {
    plan = planImport(library, await file.text());
  } catch (error) {
    return status(`Cannot read ${file.name}: ${error.message}.`, true);
  }
  try {
    await sync.set(plan.items);
  } catch (error) {
    return status(explain(error), true);
  }
  const notes = [`${plan.added} added, ${plan.updated} updated, ${plan.upToDate} already up to date.`];
  if (plan.unusable) notes.push(`Left out because they have no keyword or no text: ${plan.unusable}.`);
  if (plan.tooLong.length) notes.push(`Left out because they are over 8 KB: ${plan.tooLong.join(', ')}.`);
  if (plan.manticeOnly.length) notes.push(`These use variables that only work in Mantice: ${plan.manticeOnly.join(', ')}.`);
  status(notes.join(' '));
};

$('excluded').onchange = (e) => {
  const sites = e.target.value.split('\n').map((line) => line.trim().toLowerCase().replace(/^[a-z]+:\/\//, '').replace(/[/:?#].*$/, '').replace(/^www\./, ''));
  save(sync.set({ excludedSites: [...new Set(sites.filter(Boolean))] }));
};

$('wait-for-space').onchange = (e) => save(sync.set({ waitForSpace: e.target.checked }));

sync.onChanged.addListener(render);
render();
