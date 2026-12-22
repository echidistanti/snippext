// The part without a user interface, ported from Mantice. A classic script, because content scripts cannot be modules:
// it is loaded before content.js, options.js and popup.js, and by test.mjs.

// ---- Storage: one synced item per combo ("c:<uuid>") and per group ("g:<uuid>"), with the field names of Mantice

const toItem = ({ uuid, ...fields }) => Object.fromEntries(Object.entries(fields).filter(([, v]) => v !== '' && v != null));

function toLibrary(items) {
  const list = (prefix) =>
    Object.entries(items).flatMap(([key, item]) => (key.startsWith(prefix) ? [{ ...item, uuid: key.slice(2) }] : []));
  return { combos: list('c:'), groups: list('g:'), excludedSites: items.excludedSites ?? [], waitForSpace: items.waitForSpace ?? false };
}

const loadLibrary = async () => toLibrary(await chrome.storage.sync.get(null));

const isExcluded = (hosts, sites) => sites.some((s) => hosts.some((h) => h === s || h.endsWith('.' + s)));

/** Local time without a zone, as Mantice writes it: 2026-12-22T19:50:00.000 */
function timestamp(date = new Date()) {
  return new Date(date - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 23);
}

// ---- Matching

const pickOne = (list) => list[Math.floor(Math.random() * list.length)];

function endsWithKeyword({ keyword, matchingMode, caseSensitivity }, typed) {
  const tail = typed.slice(-keyword.length);
  const before = typed.slice(0, -keyword.length);
  const same = caseSensitivity === 2 ? tail.toLowerCase() === keyword.toLowerCase() : tail === keyword;
  return same && (matchingMode === 2 || !before || /[\s\u200B]$/.test(before));
}

/** The combo to expand after `typed`: the longest keyword wins, combos that share it are picked at random. */
function findCombo({ combos, groups }, typed) {
  const off = new Set(groups.filter((g) => !g.enabled).map((g) => g.uuid));
  const found = combos.filter((c) => c.enabled && !off.has(c.group) && endsWithKeyword(c, typed));
  const longest = Math.max(...found.map((c) => c.keyword.length));
  return pickOne(found.filter((c) => c.keyword.length === longest));
}

// ---- Variables

// Stands for #{cursor}. It is removed from the text that comes from outside, and a copied "#{cursor}" stays plain text.
const CURSOR = '\uE000';
const VARIABLE = /#\{(.*?)(?<!\\)\}/g;
const MANTICE_ONLY = /#\{(key|shortcut|delay|envVar|powershell):/;

const outside = (text) => text.replaceAll(CURSOR, '');
const unescapeParam = (param) => param.replaceAll('\\\\', '\\').replaceAll('\\}', '}');

/**
 * `env`: { combos, ask(description), clipboard(), now, answers: new Map() }. To cancel, `ask` throws.
 * Unknown variables stay in the text as they are, as in Mantice.
 */
function evaluate(snippet, env, parents) {
  return snippet.replace(VARIABLE, (whole, inner) => {
    const [, name, param] = /^([^:]*):?(.*)$/s.exec(inner.replaceAll('\\}', '}'));
    if (!inner.includes(':')) {
      if (name === 'clipboard') return outside(env.clipboard());
      if (name === 'date' || name === 'time' || name === 'dateTime') return systemDate(env.now, name);
      return name.toLowerCase() === 'cursor' ? CURSOR : whole;
    }
    if (name === 'dateTime') {
      const [, shifts, format] = /^(?:((?:[+-]\d+[yMwdhmsz])+):)?(.*)$/s.exec(param);
      const date = shiftDate(env.now, shifts ?? '');
      return format ? formatDate(date, unescapeParam(format)) : systemDate(date, 'dateTime');
    }
    if (name === 'input') {
      if (!env.answers.has(param)) env.answers.set(param, outside(env.ask(unescapeParam(param))));
      return env.answers.get(param);
    }
    if (['combo', 'upper', 'lower', 'trim'].includes(name)) {
      const keyword = unescapeParam(param);
      const combo = pickOne(env.combos.filter((c) => c.keyword === keyword));
      if (!combo || parents.includes(keyword)) return whole;
      const text = evaluate(combo.snippet, env, [...parents, keyword]);
      return { combo: text, upper: text.toUpperCase(), lower: text.toLowerCase(), trim: text.trim() }[name];
    }
    return whole;
  });
}

/** The text to insert, and the part of it that goes after the caret. */
function expandCombo(combo, env) {
  const [head, ...rest] = evaluate(combo.snippet, env, [combo.keyword]).replace(/\r\n?/g, '\n').split(CURSOR);
  const afterCaret = rest.join('');
  return { text: head + afterCaret, afterCaret };
}

// ---- Dates, in the Qt formats of Beeftext and Mantice

function systemDate(date, kind) {
  const day = date.toLocaleDateString(undefined, { dateStyle: 'full' });
  const time = date.toLocaleTimeString(undefined, { timeStyle: 'medium' });
  return { date: day, time, dateTime: `${day} ${time}` }[kind];
}

function shiftDate(date, shifts) {
  let result = date;
  for (const [, amount, unit] of shifts.matchAll(/([+-]\d+)([yMwdhmsz])/g)) {
    const n = Number(amount);
    const d = new Date(result);
    if (unit === 'y' || unit === 'M') {
      const day = d.getDate();
      d.setMonth(d.getMonth() + (unit === 'y' ? 12 * n : n));
      if (d.getDate() !== day) d.setDate(0); // 31 January + 1 month is the last day of February
    } else if (unit === 'w' || unit === 'd') d.setDate(d.getDate() + (unit === 'w' ? 7 * n : n));
    else d.setTime(d.getTime() + n * { h: 3_600_000, m: 60_000, s: 1000, z: 1 }[unit]);
    if (!isNaN(d)) result = d; // a shift out of the range of dates is ignored
  }
  return result;
}

function isoWeek(date) {
  const thursday = new Date(date.getFullYear(), date.getMonth(), date.getDate() + 3 - ((date.getDay() + 6) % 7));
  const newYear = new Date(thursday.getFullYear(), 0, 1);
  return 1 + Math.floor(Math.round((thursday - newYear) / 86_400_000) / 7);
}

function formatDate(date, format) {
  const pad = (n, width = 2) => String(n).padStart(width, '0');
  const name = (options) => date.toLocaleDateString(undefined, options);
  const ampm = /a/i.test(format.replace(/'[^']*'?/g, ''));
  const hour = ampm ? date.getHours() % 12 || 12 : date.getHours();
  const half = date.getHours() < 12 ? 'AM' : 'PM';
  const offset = -date.getTimezoneOffset();
  const values = {
    d: () => date.getDate(),
    dd: () => pad(date.getDate()),
    ddd: () => name({ weekday: 'short' }),
    dddd: () => name({ weekday: 'long' }),
    M: () => date.getMonth() + 1,
    MM: () => pad(date.getMonth() + 1),
    MMM: () => name({ month: 'short' }),
    MMMM: () => name({ month: 'long' }),
    yy: () => pad(date.getFullYear() % 100),
    yyyy: () => pad(date.getFullYear(), 4),
    h: () => hour,
    hh: () => pad(hour),
    H: () => date.getHours(),
    HH: () => pad(date.getHours()),
    m: () => date.getMinutes(),
    mm: () => pad(date.getMinutes()),
    s: () => date.getSeconds(),
    ss: () => pad(date.getSeconds()),
    z: () => pad(date.getMilliseconds(), 3).replace(/0+$/, '') || '0',
    zzz: () => pad(date.getMilliseconds(), 3),
    w: () => isoWeek(date),
    ww: () => pad(isoWeek(date)),
  };
  const tokens = /''|'((?:[^']|'')*)'?|d{1,4}|M{1,4}|yyyy|yy|hh?|HH?|mm?|ss?|zzz|z|ww?|t+|[aA][pP]?|./gs;
  return format.replace(tokens, (token, quoted) => {
    if (token === "''") return "'";
    if (quoted !== undefined) return quoted.replaceAll("''", "'");
    if (token[0] === 't') return (offset < 0 ? '-' : '+') + pad(Math.floor(Math.abs(offset) / 60)) + ':' + pad(Math.abs(offset) % 60);
    if (/^a/i.test(token)) return token[0] === 'A' ? half : half.toLowerCase();
    return values[token]?.() ?? token;
  });
}

// ---- Import and export, in the combo list format of Mantice and Beeftext

const FILE_FORMAT_VERSION = 10;

const bareUuid = (uuid) => /^\{?([0-9a-f-]{36})\}?$/i.exec(uuid)?.[1].toLowerCase();
const string = (value) => (typeof value === 'string' ? value : '');
const dateOr = (value, fallback) => (isNaN(Date.parse(value)) ? fallback : value);

function exportLibrary({ combos, groups }) {
  const braces = (uuid) => `{${uuid}}`;
  const known = new Set(groups.map((g) => g.uuid));
  return JSON.stringify(
    {
      fileFormatVersion: FILE_FORMAT_VERSION,
      combos: combos.map((c) => ({ ...c, uuid: braces(c.uuid), group: known.has(c.group) ? braces(c.group) : undefined })),
      groups: groups.map((g) => ({ ...g, uuid: braces(g.uuid) })),
    },
    null,
    2,
  );
}

/**
 * The items to store to import a combo list. A combo already here, with the same id or the same keyword, is replaced
 * only by a more recent one.
 */
function planImport(library, text) {
  const file = JSON.parse(text.replace(/^\uFEFF/, ''));
  if (file?.fileFormatVersion !== FILE_FORMAT_VERSION || !Array.isArray(file.combos) || !Array.isArray(file.groups)) {
    throw new Error('not a combo list of Mantice or of the latest Beeftext');
  }
  const plan = { items: {}, added: 0, updated: 0, upToDate: 0, unusable: 0, tooLong: [], manticeOnly: [] };
  const now = timestamp();
  const dates = (o) => ({ creationDateTime: dateOr(o.creationDateTime, now), modificationDateTime: dateOr(o.modificationDateTime, now) });

  const groupIds = new Map();
  for (const g of file.groups) {
    const uuid = bareUuid(g?.uuid);
    if (!uuid) continue;
    const known = library.groups.find((x) => x.uuid === uuid) ?? library.groups.find((x) => x.name === g.name);
    groupIds.set(uuid, known?.uuid ?? uuid);
    if (!known) {
      const { name, description, enabled } = g;
      plan.items['g:' + uuid] = toItem({ name: string(name), description: string(description), enabled: enabled !== false, ...dates(g) });
    }
  }

  const byId = new Map(library.combos.map((c) => [c.uuid, c]));
  const byKeyword = new Map(library.combos.map((c) => [c.keyword, c]));
  for (const c of file.combos) {
    if (!string(c?.keyword) || !string(c.snippet)) {
      plan.unusable++;
      continue;
    }
    const uuid = bareUuid(c.uuid) ?? crypto.randomUUID();
    const known = byId.get(uuid) ?? byKeyword.get(c.keyword);
    if (known) byKeyword.delete(known.keyword); // a second combo of the file with this keyword is a new one
    if (known && !(Date.parse(c.modificationDateTime) > Date.parse(known.modificationDateTime))) {
      plan.upToDate++;
      continue;
    }
    const key = 'c:' + (known?.uuid ?? uuid);
    const item = toItem({
      name: string(c.name),
      keyword: c.keyword,
      snippet: c.snippet,
      description: string(c.description),
      matchingMode: [0, 1, 2].includes(c.matchingMode) ? c.matchingMode : 1,
      caseSensitivity: [0, 1, 2].includes(c.caseSensitivity) ? c.caseSensitivity : 0,
      enabled: c.enabled !== false,
      group: groupIds.get(bareUuid(c.group)) ?? known?.group,
      ...dates(c),
    });
    if (new TextEncoder().encode(key + JSON.stringify(item)).length > 8192) {
      plan.tooLong.push(c.keyword); // over chrome.storage.sync.QUOTA_BYTES_PER_ITEM the whole import would be refused
      continue;
    }
    plan.items[key] = item;
    plan[known ? 'updated' : 'added']++;
    if (MANTICE_ONLY.test(c.snippet)) plan.manticeOnly.push(c.keyword);
  }
  return plan;
}
