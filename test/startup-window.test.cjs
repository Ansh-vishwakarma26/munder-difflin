'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const loadTs = require('./load-ts.cjs');
const { revealStartupWindow } = loadTs('src/main/startupWindow.ts');

function fixture(platform = 'win32') {
  const win = new EventEmitter();
  let callback;
  let cancels = 0, shows = 0, visible = false, destroyed = false, minimized = false;
  win.show = () => { shows++; visible = true; win.emit('show'); };
  win.isVisible = () => visible;
  win.isDestroyed = () => destroyed;
  win.isMinimized = () => minimized;
  revealStartupWindow(win, platform, (fn) => {
    callback = fn;
    return () => { cancels++; };
  });
  return {
    win,
    fire: () => callback?.(),
    counts: () => ({ shows, cancels }),
    scheduled: () => !!callback,
    hide: () => { visible = false; },
    minimize: () => { minimized = true; },
    destroy: () => { destroyed = true; }
  };
}

test('Windows reveals a hidden startup window even without a first-paint event', () => {
  const f = fixture();
  assert.equal(f.scheduled(), true);
  f.fire();
  assert.deepEqual(f.counts(), { shows: 1, cancels: 1 });
  f.win.emit('ready-to-show');
  assert.equal(f.counts().shows, 1);
});

test('normal first paint wins and late fallback never restores a hidden window', () => {
  const f = fixture();
  f.win.emit('ready-to-show');
  f.hide();
  f.fire();
  assert.deepEqual(f.counts(), { shows: 1, cancels: 1 });
});

test('a window shown through another path and then hidden stays hidden', () => {
  const f = fixture();
  f.win.show();
  f.hide();
  f.fire();
  f.win.emit('ready-to-show');
  assert.deepEqual(f.counts(), { shows: 1, cancels: 1 });
});

test('a minimized startup window is not raised by a late event', () => {
  const f = fixture();
  f.minimize();
  f.fire();
  assert.deepEqual(f.counts(), { shows: 0, cancels: 1 });
});

test('closing or destroying a window prevents a delayed reveal', () => {
  const f = fixture();
  f.win.emit('closed');
  f.fire();
  assert.deepEqual(f.counts(), { shows: 0, cancels: 1 });
  const g = fixture();
  g.destroy();
  g.fire();
  assert.deepEqual(g.counts(), { shows: 0, cancels: 1 });
});

for (const platform of ['darwin', 'linux']) {
  test(`${platform} preserves normal first-paint behaviour`, () => {
    const f = fixture(platform);
    assert.equal(f.scheduled(), false);
    f.win.emit('ready-to-show');
    assert.deepEqual(f.counts(), { shows: 1, cancels: 0 });
  });
}
