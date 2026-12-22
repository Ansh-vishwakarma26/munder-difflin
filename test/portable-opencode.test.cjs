const test = require('node:test');
const assert = require('node:assert/strict');
const loadTs = require('./load-ts.cjs');
const { parsePortableModels, portableOpenCodeArgs, usesPortableOpenCode, portableOpenCode, portableSelectedModel } = loadTs('src/main/portableOpenCode.ts');

test('only actual model IDs are offered, including nested NVIDIA IDs', () => {
  const rows = parsePortableModels('nvidia/nvidia/nemotron-3.5-lightning-30b-a3b\r\nopenrouter/qwen/coder\nwarning: no auth\nfoo/bar;bad\nopenrouter/qwen/coder\n');
  assert.deepEqual(rows, [{label:'CLI default'}, {id:'nvidia/nvidia/nemotron-3.5-lightning-30b-a3b',label:'nvidia/nvidia/nemotron-3.5-lightning-30b-a3b'}, {id:'openrouter/qwen/coder',label:'openrouter/qwen/coder'}]);
});
test('v2 explicit models use supported mini mode and standalone; prompt is unchanged', () => {
  assert.deepEqual(portableOpenCodeArgs(['--model','nvidia/nvidia/super','--auto','--prompt','hello\nworld','--session','ses_1']), ['mini','--standalone','--model','nvidia/nvidia/super','--prompt','hello\nworld','--session','ses_1']);
});
test('CLI default keeps full terminal and requested auto mode; no shared daemon', () => {
  assert.deepEqual(portableOpenCodeArgs(['--auto','--prompt','hello']), ['--standalone','--auto','--prompt','hello']);
  assert.deepEqual(portableOpenCodeArgs(['--prompt','--model']), ['--standalone','--prompt','--model']);
  assert.equal(portableSelectedModel(['--prompt','--model']),undefined);
  assert.equal(portableSelectedModel(['mini','--model','nvidia/nvidia/super']),'nvidia/nvidia/super');
});
test('bad model and remote service arguments are rejected', () => {
  for (const args of [['--model'],['--model','bad;arg'],['--server','https://example.com']]) assert.throws(() => portableOpenCodeArgs(args));
});
test('only the bare command or designated portable binary is substituted', () => {
  const root='D:/OpenCodeV2';
  assert.equal(usesPortableOpenCode('opencode',root),true);
  assert.equal(usesPortableOpenCode('D:/OpenCodeV2/Start-OpenCode.cmd',root),true);
  assert.equal(usesPortableOpenCode('C:/Other/opencode.exe',root),false);
  assert.equal(usesPortableOpenCode('claude',root),false);
  assert.equal(portableOpenCode(undefined,'linux'),null);
});

const { openCodeMiniBox, openCodeStillPending } = loadTs('src/shared/providerAutomation.ts');
const miniWide = 'Build · Nemotron 3.5 Super VL 120B A12B · 7.2K (1%) · Nvidia · ctrl+p menu';
const miniNarrow = 'Build · Nemotron 3.5 Super VL 12… · 22.9K (2%) · 95% cache';
test('OpenCode mini idle composer is recognized separately from submitted transcript', () => {
  const screen = ['› hi', 'READY', 'Build · Nemotron 3.5 Super VL 120B A12B · 2.1s', '┃ ', '', miniWide, ''];
  assert.equal(openCodeMiniBox(screen), '');
  assert.equal(openCodeStillPending(screen, 'hi'), false);
  assert.equal(openCodeMiniBox(['┃ Ask anything, / for commands, @ for context…', '', miniWide]), '');
});
test('OpenCode mini narrow composer retains unsubmitted text and multiline drafts', () => {
  assert.equal(openCodeStillPending(['› hi', '┃ what can you do', miniNarrow], 'what can you do'), true);
  assert.equal(openCodeMiniBox(['┃ first line', '┃ second line', '', miniNarrow]), 'first line\nsecond line');
  assert.equal(openCodeMiniBox(['┃', miniNarrow]), '');
});
test('OpenCode mini busy or ambiguous screens never prove an empty editor', () => {
  for (const screen of [
    ['› hi', '┃', 'esc stop · Build · Nemotron'],
    ['┃', miniWide, 'Confirm tool permission?'],
    ['› hi', 'Build · Nemotron · 2.1s'],
    [miniWide],
    ['┃', 'Build · Nemotron · 2.1s']
  ]) assert.equal(openCodeMiniBox(screen), null);
});

test('OpenCode mini two sequential sends each obtain screen proof without extra Enter', async () => {
  const { typeAndSubmit, submitEncodingFor, openCodeStillPending } = loadTs('src/shared/providerAutomation.ts');
  for (const text of ['hi', 'what can you do']) {
    let time = 0, draft = '', presses = 0;
    const result = await typeAndSubmit({
      write: async (s) => { if (s === '\r') { presses++; draft = ''; } else draft += s; },
      screen: async () => ['› previous', '┃ ' + draft, '', miniWide],
      sleep: async (ms) => { time += ms; }, now: () => time,
      hookChannel: () => false, promptSeen: () => false, activitySeen: () => false,
      eventSeen: () => false, safeToType: async () => true, safeToPress: async () => true,
      stillPending: openCodeStillPending
    }, { text, encoding: submitEncodingFor('opencode', text, null), idle: true, openCodeMini: true });
    assert.equal(result.outcome, 'submitted');
    assert.equal(result.proof, 'screen');
    assert.equal(presses, 1);
  }
});
