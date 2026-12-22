import { execFile } from 'node:child_process';
import { statSync } from 'node:fs';
import { win32 } from 'node:path';
import type { CatalogModel } from '../shared/modelCatalogPayload';

export interface PortableOpenCode {
  root: string;
  executable: string;
  env: Record<string, string>;
}

/** This is an explicit portable installation opt-in, not a global PATH change.
 * All other providers and explicitly chosen different OpenCode binaries stay as they are.
 */
export function portableOpenCode(
  root = process.env.MD_OPENCODE_V2_ROOT,
  platform = process.platform
): PortableOpenCode | null {
  if (platform !== 'win32' || !root || !win32.isAbsolute(root)) return null;
  const resolved = win32.normalize(root);
  const executable = win32.join(resolved, 'opencode.exe');
  try { if (!statSync(executable).isFile()) return null; } catch { return null; }
  return {
    root: resolved,
    executable,
    env: {
      XDG_DATA_HOME: win32.join(resolved, 'data'),
      XDG_CONFIG_HOME: win32.join(resolved, 'config'),
      XDG_CACHE_HOME: win32.join(resolved, 'cache'),
      XDG_STATE_HOME: win32.join(resolved, 'state'),
      OPENCODE_DB: win32.join(resolved, 'data', 'opencode.db')
    }
  };
}

export function usesPortableOpenCode(command: string, root: string): boolean {
  const cmd = win32.normalize(command.trim()).toLowerCase();
  return cmd === 'opencode' || cmd === 'opencode.exe' ||
    cmd === win32.join(root, 'opencode.exe').toLowerCase() ||
    cmd === win32.join(root, 'Start-OpenCode.cmd').toLowerCase();
}

export function validModelId(id: string): boolean {
  return id.length <= 254 && /^[A-Za-z0-9][A-Za-z0-9_.-]*\/[A-Za-z0-9][A-Za-z0-9_.:/+\-]*(?:#[A-Za-z0-9_.-]+)?$/.test(id);
}

export function parsePortableModels(output: string): CatalogModel[] {
  const ids = [...new Set(output.split(/\r?\n/).map((s) => s.trim()).filter(validModelId))].slice(0, 1000);
  return [{ label: 'CLI default' }, ...ids.map((id) => ({ id, label: id }))];
}

/** V2's full-screen TUI has no --model; its minimal interactive CLI does.
 * Keep the prompt/session arguments as separate argv elements and use a private
 * server. The mini TUI does not advertise --auto, so do not pass that switch.
 */
export function portableOpenCodeArgs(input: string[]): string[] {
  let hasModel = input[0] === 'mini';
  let auto = false;
  const args: string[] = [];
  for (let i = 0; i < input.length; i++) {
    const arg = input[i];
    if (arg === '--standalone') continue;
    if (arg === 'mini' && args.length === 0) { hasModel = true; continue; }
    if (arg === '--auto') { auto = true; continue; }
    if (arg === '--server' || arg.startsWith('--server=')) throw new Error('Portable OpenCode uses a private local server.');
    if (arg === '--model' || arg === '-m') {
      const id = input[++i];
      if (!id || !validModelId(id)) throw new Error('Select a valid OpenCode provider/model ID.');
      hasModel = true;
      args.push('--model', id);
      continue;
    }
    if (arg.startsWith('--model=')) {
      const id = arg.slice(8);
      if (!validModelId(id)) throw new Error('Select a valid OpenCode provider/model ID.');
      hasModel = true;
      args.push('--model', id);
      continue;
    }
    args.push(arg);
    if (['--prompt','-p','--session','-s','--agent','--replay-limit'].includes(arg) && i + 1 < input.length) args.push(input[++i]);
  }
  return hasModel ? ['mini', '--standalone', ...args] : ['--standalone', ...(auto ? ['--auto'] : []), ...args];
}

/** Read a normalized --model option, skipping literal prompt/session values. */
export function portableSelectedModel(args: string[]): string | undefined {
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--model') return args[i + 1];
    if (['--prompt','-p','--session','-s','--agent','--replay-limit'].includes(args[i])) i++;
  }
  return undefined;
}

let cached: { root: string; at: number; models: CatalogModel[] } | undefined;
let pending: Promise<CatalogModel[] | null> | undefined;

/** Only list models, never call generation or read auth stores. The CLI uses
 * its own credential store. No shell and no renderer-controlled command.
 */
export async function portableOpenCodeModels(force = false): Promise<CatalogModel[] | null> {
  const oc = portableOpenCode();
  if (!oc) return null;
  if (!force && cached?.root === oc.root && Date.now() - cached.at < 30000) return cached.models;
  if (pending) return pending;
  pending = new Promise<CatalogModel[] | null>((resolve) => {
    execFile(oc.executable, ['models', '--standalone'], {
      cwd: oc.root, env: { ...process.env, ...oc.env }, windowsHide: true,
      timeout: 12000, maxBuffer: 512 * 1024
    }, (error, stdout) => {
      if (error) { resolve(null); return; }
      const models = parsePortableModels(stdout);
      if (models.length < 2) { resolve(null); return; }
      cached = { root: oc.root, at: Date.now(), models };
      resolve(models);
    });
  });
  try { return await pending; } finally { pending = undefined; }
}
