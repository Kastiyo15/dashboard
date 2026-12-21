// Batch 3: tile sizes, reordering, reset layout, device display preferences and shell consistency.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const { harness, config, plain } = require('./harness-b3.cjs');
const expose = 'globalThis.apiTest = { mergeConfigs: __test.mergeConfigs };';
const tile = (id, extra = {}) => ({ id, name: id, sub: '', url: 'https://example.test/' + id, icon: 'grid', color: 'gold', data: '', art: '', open: '', ...extra });
const conf = (tiles, extra = {}) => ({ ...config(''), tiles, ...extra });
const boot = async (tiles, extra) => { const h = harness({ expose, online: false, settings: conf(tiles, extra) }); await h.settle(); return h; };
const ids = h => plain(h.app.store.state.tiles.map(t => t.id));
const sizes = h => plain(h.app.store.state.tiles.map(t => t.size));
const saved = h => JSON.parse(h.values.get('myspace.v1'));

test('saved setups without a size load as Auto and startup does not rewrite them', async () => {
  const settings = conf([tile('a'), tile('b')]);
  const h = harness({ expose, online: false, settings }); await h.settle();
  assert.deepEqual(sizes(h), ['', '']);
  assert.deepEqual(JSON.parse(h.values.get('myspace.v1')), settings);
});
test('sizes are validated: unknown values become Auto, imports with bad sizes are rejected', async () => {
  const h = await boot([tile('a', { size: 'l' }), tile('b', { size: 'huge' })]);
  assert.deepEqual(sizes(h), ['l', '']);
  assert.equal(h.app.store.normalizedConfig({ name: 'Max', tiles: [tile('a', { size: 'huge' })] }), null);
  const ok = h.app.store.normalizedConfig({ name: 'Max', tiles: [tile('a', { size: 's' }), tile('b')] });
  assert.deepEqual(plain(ok.tiles.map(t => t.size)), ['s', '']);
});
test('setSize persists a valid size and ignores an invalid one', async () => {
  const h = await boot([tile('a'), tile('b')]);
  assert.equal(h.app.tiles.setSize('b', 'm'), true);
  assert.equal(saved(h).tiles[1].size, 'm');
  assert.equal(saved(h).schemaVersion, 1);
  assert.equal(h.app.tiles.setSize('b', 'enormous'), false);
  assert.equal(saved(h).tiles[1].size, 'm');
});
test('tiles render with the effective size: explicit choice wins, Auto is wide only with live data', async () => {
  const h = await boot([tile('a'), tile('b', { size: 's' }), tile('c', { size: 'l' }), tile('d', { data: 'https://example.test/d.json' })]);
  h.app.tiles.renderApps();
  const sizes = h.get('#apps').children.filter(n => n.dataset && n.dataset.tileId).map(n => n.dataset.size);
  assert.deepEqual(plain(sizes), ['m', 's', 'l', 'l']);
});
test('reorderTiles accepts only a complete permutation of existing ids', async () => {
  const h = await boot([tile('a'), tile('b'), tile('c')]);
  for (const bad of [['a', 'b'], ['a', 'a', 'b'], ['a', 'b', 'x'], null, 'abc', ['a', 'b', 'c', 'c']]) assert.equal(h.app.tiles.reorderTiles(bad), false);
  assert.deepEqual(ids(h), ['a', 'b', 'c']);
  assert.equal(h.app.tiles.reorderTiles(['a', 'b', 'c']), false, 'unchanged order is not a write');
  assert.equal(h.app.tiles.reorderTiles(['c', 'a', 'b']), true);
  assert.deepEqual(ids(h), ['c', 'a', 'b']);
  assert.deepEqual(saved(h).tiles.map(t => t.id), ['c', 'a', 'b']);
});
test('reordering keeps every tile field, including size', async () => {
  const h = await boot([tile('a', { size: 's', sub: 'one' }), tile('b', { size: 'l', color: 'teal' })]);
  const before = plain(h.app.store.state.tiles);
  h.app.tiles.reorderTiles(['b', 'a']);
  assert.deepEqual(plain(h.app.store.state.tiles), [before[1], before[0]]);
});
test('an unsupported saved version blocks reordering and resizing', async () => {
  const h = harness({ expose, online: false, settings: { ...conf([tile('a'), tile('b')]), schemaVersion: 99 } }); await h.settle();
  assert.equal(h.app.tiles.reorderTiles(['b', 'a']), false);
  assert.equal(h.app.tiles.setSize('a', 's'), false);
  assert.equal(saved(h).schemaVersion, 99);
  assert.equal(h.app.tiles.resetLayout(), false);
});
test('size edits and other field edits on different devices merge without a conflict', async () => {
  const h = await boot([tile('a')]);
  const base = { name: 'Max', tiles: [tile('a', { size: '' })] };
  const local = { name: 'Max', tiles: [tile('a', { size: 'l' })] };
  const remote = { name: 'Max', tiles: [tile('a', { size: '', color: 'teal' })] };
  const m = h.a.mergeConfigs(base, local, remote);
  assert.equal(m.conflicts.length, 0);
  assert.equal(m.config.tiles[0].size, 'l'); assert.equal(m.config.tiles[0].color, 'teal');
  const clash = h.a.mergeConfigs(base, local, { name: 'Max', tiles: [tile('a', { size: 's' })] });
  assert.equal(clash.conflicts.length, 1); assert.match(JSON.stringify(clash.details), /tile size/);
});
test('reset layout clears sizes and display options, keeps apps and order, and saves a recovery copy first', async () => {
  const h = await boot([tile('a', { size: 's' }), tile('b', { size: 'l', name: 'Bee' }), tile('c')]);
  h.app.display.setCompact(true); h.app.display.setSidebar(true);
  assert.equal(h.app.tiles.resetLayout(), true);
  assert.deepEqual(ids(h), ['a', 'b', 'c']); assert.equal(h.app.store.state.tiles[1].name, 'Bee');
  assert.deepEqual(sizes(h), ['', '', '']);
  assert.deepEqual(plain(h.app.display.prefs), { compact: false, sidebar: 'open' });
  const copies = JSON.parse(h.values.get('myspace.setupbackups.v1'));
  assert.equal(copies.length, 1); assert.equal(copies[0].reason, 'Before layout reset');
  assert.deepEqual(copies[0].setup.tiles.map(t => t.size), ['s', 'l', '']);
});
test('reset layout with nothing to reset makes no setup write and no recovery copy', async () => {
  const h = await boot([tile('a'), tile('b')]);
  const before = h.values.get('myspace.v1'); h.app.display.setCompact(true);
  assert.equal(h.app.tiles.resetLayout(), true);
  assert.equal(h.values.get('myspace.v1'), before);
  assert.equal(h.values.get('myspace.setupbackups.v1'), undefined);
  assert.equal(h.app.display.prefs.compact, false);
});
test('display preferences live in their own key and never enter exports, setups or the sync payload', async () => {
  const h = await boot([tile('a')]);
  h.app.display.setCompact(true); h.app.display.setSidebar(true);
  assert.deepEqual(JSON.parse(h.values.get('myspace.ui.v1')), { compact: true, sidebar: 'collapsed' });
  assert.ok(!/compact|sidebar/i.test(h.app.settings.exportText()));
  assert.ok(!/compact|sidebar/i.test(h.values.get('myspace.v1')));
  const html = h.app.display; assert.equal(html.UIKEY, 'myspace.ui.v1');
});
test('display preferences are read back, and corrupt stored values fall back to defaults', async () => {
  const h = await boot([tile('a')]);
  h.values.set('myspace.ui.v1', JSON.stringify({ compact: 'yes', sidebar: 'sideways' })); h.app.display.reload();
  assert.deepEqual(plain(h.app.display.prefs), { compact: false, sidebar: 'open' });
  h.values.set('myspace.ui.v1', '{not json'); h.app.display.reload();
  assert.deepEqual(plain(h.app.display.prefs), { compact: false, sidebar: 'open' });
  h.values.set('myspace.ui.v1', JSON.stringify({ compact: true, sidebar: 'collapsed' })); h.app.display.reload();
  assert.deepEqual(plain(h.app.display.prefs), { compact: true, sidebar: 'collapsed' });
});
test('every script and stylesheet in index.html is precached by the service worker and exists', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8'), sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
  const local = [...html.matchAll(/(?:src|href)="((?:js|css)\/[^"]+)"/g)].map(m => m[1]);
  assert.ok(local.length >= 18);
  for (const f of local) { assert.ok(fs.existsSync(path.join(root, f)), f); assert.ok(sw.includes("'./" + f + "'"), 'not precached: ' + f); }
  const listed = [...sw.matchAll(/'\.\/((?:js|css)\/[^']+)'/g)].map(m => m[1]);
  for (const f of listed) assert.ok(local.includes(f), 'cached but not loaded: ' + f);
});
test('settings sections keep every control, once, in a matching panel', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const all = [...html.matchAll(/\sid="([^"]+)"/g)].map(m => m[1]);
  assert.equal(new Set(all).size, all.length, 'duplicate ids');
  const panel = name => { const i = html.indexOf('id="panel' + name + '"'); assert.ok(i > 0, name); const j = html.indexOf('class="set-panel"', i + 10); return html.slice(i, j > 0 ? j : html.indexOf('id="setDone"')); };
  const expectIn = { General: ['sName', 'sCompact', 'sSideCollapsed', 'sResetLayout', 'installBtn'], Weather: ['sSearch', 'useHere', 'sLoc'], Sync: ['syncForm', 'syncChoice', 'syncBackupList'], Backup: ['xferMake', 'xferImport', 'sData', 'setupFile', 'setupRecoveryList'] };
  for (const [name, controls] of Object.entries(expectIn)) for (const c of controls) assert.ok(panel(name).includes('id="' + c + '"'), c + ' missing from ' + name);
  for (const tab of ['general', 'weather', 'sync', 'backup']) assert.match(html, new RegExp('data-tab="' + tab + '"'));
});
