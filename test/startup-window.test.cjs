const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const loadTs = require('./load-ts.cjs');
const { revealStartupWindow } = loadTs('src/main/startupWindow.ts');

function fixture(platform = 'win32') {
  const win = new EventEmitter();
  let callback;
  let cancels = 0, shows = 0, visible = false, destroyed = false;
  win.show = () => { shows++; visible = true; };
  win.isVisible = () => visible;
  win.isDestroyed = () => destroyed;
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
    destroy: () => { destroyed = true; }
  };
}

test('Windows reveals a hidden startup window if ready-to-show never arrives', () => {
  const f = fixture();
  assert.equal(f.scheduled(), true);
  f.fire();
  assert.deepEqual(f.counts(), { shows: 1, cancels: 1 });
  f.win.emit('ready-to-show');
  assert.equal(f.counts().shows, 1);
});

test('normal first paint wins and a later fallback never restores a hidden window', () => {
  const f = fixture();
  f.win.emit('ready-to-show');
  f.hide();
  f.fire();
  assert.deepEqual(f.counts(), { shows: 1, cancels: 1 });
});

test('closing or destroying the window prevents a delayed reveal', () => {
  const f = fixture();
  f.win.emit('closed');
  f.fire();
  assert.deepEqual(f.counts(), { shows: 0, cancels: 1 });
  const g = fixture();
  g.destroy();
  g.fire();
  assert.deepEqual(g.counts(), { shows: 0, cancels: 1 });
});

test('non-Windows retains normal first-paint behavior', () => {
  const f = fixture('darwin');
  assert.equal(f.scheduled(), false);
  f.win.emit('ready-to-show');
  assert.deepEqual(f.counts(), { shows: 1, cancels: 0 });
});
