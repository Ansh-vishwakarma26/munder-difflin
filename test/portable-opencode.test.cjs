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
