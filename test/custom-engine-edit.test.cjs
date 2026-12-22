const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const loadTs = require('./load-ts.cjs');
const { customEngineCommand, tokenizeCommand } = loadTs('src/shared/commandLine.ts');

test('custom engine command preserves explicitly chosen executable and flags', () => {
  const command = '"D:/My Tools/agent.exe" --model example';
  assert.equal(customEngineCommand('  ' + command + '  '), command);
  assert.deepEqual(tokenizeCommand(customEngineCommand(command)), ['D:/My Tools/agent.exe', '--model', 'example']);
  assert.equal(customEngineCommand('opencode'), 'opencode');
});
test('custom engine cannot silently use a blank or directory command', () => {
  for (const value of ['', '   ', '""', '.', '.. --flag']) assert.equal(customEngineCommand(value), null);
});
test('edit screen saves the custom command, exposes its field, and blocks simultaneous folder and engine changes', () => {
  const src = fs.readFileSync(path.resolve(__dirname, '../src/renderer/src/components/EditAgentModal.tsx'), 'utf8');
  assert.match(src, /provider === 'custom' && \(\s*<Row label="Command">/);
  assert.match(src, /value=\{customCommand\}/);
  assert.match(src, /if \(provider === 'custom' && !custom\)/);
  assert.match(src, /const command = custom \?\?/);
  assert.match(src, /provider === 'custom' && customCommand.trim\(\) !== agent.command/);
  assert.match(src, /if \(engineEdited\) \{ setSaving\(false\); setFolderError/);
});
