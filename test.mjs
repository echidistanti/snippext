// node test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

process.env.TZ = 'Europe/Rome';
const names = 'toLibrary, isExcluded, findCombo, expandCombo, formatDate, shiftDate, exportLibrary, planImport, timestamp';
const core = new Function(readFileSync(new URL('core.js', import.meta.url), 'utf8') + `; return { ${names} };`)();

const combo = (keyword, snippet, more) => ({ uuid: crypto.randomUUID(), keyword, snippet, matchingMode: 1, caseSensitivity: 0, enabled: true, ...more });
const find = (typed, combos, groups = []) => core.findCombo({ combos, groups }, typed)?.keyword;

// matching
assert.equal(find('sig', [combo('sig', 'x')]), 'sig');
assert.equal(find('ciao sig', [combo('sig', 'x')]), 'sig');
assert.equal(find('a\nsig', [combo('sig', 'x')]), 'sig');
assert.equal(find('desig', [combo('sig', 'x')]), undefined);
assert.equal(find('desig', [combo('sig', 'x', { matchingMode: 2 })]), 'sig');
assert.equal(find('SIG', [combo('sig', 'x')]), undefined);
assert.equal(find('SIG', [combo('sig', 'x', { caseSensitivity: 2 })]), 'sig');
assert.equal(find('sig', [combo('sig', 'x', { enabled: false })]), undefined);
assert.equal(find('@@@', [combo('@@', 'x', { matchingMode: 2 }), combo('@@@', 'y')]), '@@@');
assert.equal(find('sig', [combo('sig', 'x', { group: 'g' })], [{ uuid: 'g', enabled: false }]), undefined);
assert.ok(core.isExcluded(['mail.google.com'], ['google.com']) && !core.isExcluded(['notgoogle.com'], ['google.com']));

// variables
const expand = (snippet, { combos = [], clipboard = '', answers = [] } = {}) => {
  const asked = [];
  const env = { combos, clipboard: () => clipboard, now: new Date(2018, 0, 30, 9, 5, 7), answers: new Map(), ask: (d) => (asked.push(d), answers.shift()) };
  return { ...core.expandCombo(combo('me', snippet), env), asked };
};
assert.equal(expand('#{dateTime:yyyy-MM-dd}, #{combo:xxc}', { combos: [combo('xxc', 'Lausanne')] }).text, '2018-01-30, Lausanne');
assert.equal(expand('#{upper:a}[#{trim:b}]', { combos: [combo('a', 'x'), combo('b', ' y ')] }).text, 'X[y]');
assert.equal(expand('#{combo:a}', { combos: [combo('a', 'A#{combo:b}'), combo('b', 'B#{combo:a}')] }).text, 'AB#{combo:a}');
assert.equal(expand('#{combo:me} #{combo:nope} #{datetime} #{key:tab}').text, '#{combo:me} #{combo:nope} #{datetime} #{key:tab}');
assert.deepEqual(expand('#{input:Name} #{input:Name} #{input:a\\}b}', { answers: ['Ada', 'z'] }), { text: 'Ada Ada z', afterCaret: '', asked: ['Name', 'a}b'] });
assert.deepEqual(expand('a#{cursor}b\r\nc#{cursor}d'), { text: 'ab\ncd', afterCaret: 'b\ncd', asked: [] });
assert.deepEqual(expand('<#{clipboard}>', { clipboard: '#{cursor}$&\uE000' }), { text: '<#{cursor}$&>', afterCaret: '', asked: [] });
assert.equal(expand('#{dateTime:+1d-1y+2h:yyyy-MM-dd hh:mm:ss}').text, '2017-01-31 11:05:07');
assert.equal(expand("#{dateTime:'Week' ww}").text, 'Week 05');

// dates
const date = new Date(2018, 0, 29, 20, 35, 12, 120);
assert.equal(core.formatDate(date, 'yyyy-MM-dd, HH:mm:ss.zzz'), '2018-01-29, 20:35:12.120');
assert.equal(core.formatDate(date, 'd/M/yy h:m:s z'), '29/1/18 20:35:12 12');
assert.equal(core.formatDate(date, 'h:mm AP hh ap t'), '8:35 PM 08 pm +01:00');
assert.equal(core.formatDate(date, "'Year:' yyyy 'it''s' ''"), "Year: 2018 it's '");
for (const [day, week] of [['2018-02-07', '6'], ['2021-01-03', '53'], ['2024-12-30', '1'], ['2026-12-31', '53']]) {
  assert.equal(core.formatDate(new Date(day + 'T12:00'), 'w'), week, day);
}
assert.equal(core.timestamp(core.shiftDate(new Date(2020, 0, 31, 10), '+1M')), '2020-02-29T10:00:00.000');
assert.equal(core.timestamp(core.shiftDate(date, '+100000000000d+1d')), '2018-01-30T20:35:12.120');

// import and export
const older = '2026-01-01T10:00:00.000', newer = '2026-02-01T10:00:00.000';
const group = { uuid: crypto.randomUUID(), name: 'Work', enabled: true };
const mine = combo('sig', 'mine', { modificationDateTime: older, group: group.uuid });
const library = { combos: [mine], groups: [group] };
const file = (combos, groups = []) => JSON.stringify({ fileFormatVersion: 10, combos, groups });
const roundTrip = core.planImport({ combos: [], groups: [] }, '\uFEFF' + core.exportLibrary(library));
assert.deepEqual(core.toLibrary(roundTrip.items).combos[0], { ...mine, creationDateTime: roundTrip.items['c:' + mine.uuid].creationDateTime });
assert.equal(core.planImport(library, core.exportLibrary(library)).upToDate, 1);
let plan = core.planImport(library, file([combo('sig', 'theirs', { modificationDateTime: newer })]));
assert.deepEqual([plan.updated, plan.items['c:' + mine.uuid].snippet, plan.items['c:' + mine.uuid].group], [1, 'theirs', group.uuid]);
plan = core.planImport(library, file([combo('sig', 'old', { modificationDateTime: '2025-01-01T10:00:00.000' })]));
assert.deepEqual([plan.upToDate, plan.items], [1, {}]);
const otherId = crypto.randomUUID();
plan = core.planImport(library, file([combo('new', 'n', { group: `{${otherId}}` }), combo('', 'n'), null, combo('big', 'x'.repeat(9000)), combo('k', '#{key:tab}')], [{ uuid: `{${otherId}}`, name: 'Work' }]));
assert.deepEqual([plan.added, plan.unusable, plan.tooLong, plan.manticeOnly], [2, 2, ['big'], ['k']]);
assert.equal(Object.values(plan.items)[0].group, group.uuid);
assert.throws(() => core.planImport(library, '{"fileFormatVersion": 9, "combos": [], "groups": []}'), /not a combo list/);

console.log('ok');
