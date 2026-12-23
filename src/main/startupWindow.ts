import type { BrowserWindow } from 'electron';

type StartupWindow = Pick<BrowserWindow, 'once' | 'isDestroyed' | 'isVisible' | 'isMinimized' | 'show'>;
type RevealScheduler = (reveal: () => void) => () => void;

const scheduleReveal: RevealScheduler = (reveal) => {
  const timer = setTimeout(reveal, 5000);
  return () => clearTimeout(timer);
};

/** Prefer the first paint. On Windows, a missed ready-to-show event must not
 * leave an otherwise running office window permanently invisible. Once it
 * has been shown or closed, the fallback must never bring it back.
 */
export function revealStartupWindow(
  win: StartupWindow,
  platform = process.platform,
  schedule = scheduleReveal
): void {
  if (platform !== 'win32') {
    win.once('ready-to-show', () => win.show());
    return;
  }
  let finished = false;
  let cancel: (() => void) | undefined;
  const finish = () => {
    if (finished) return;
    finished = true;
    cancel?.();
  };
  const reveal = () => {
    if (finished) return;
    finish();
    if (!win.isDestroyed() && !win.isVisible() && !win.isMinimized()) win.show();
  };
  win.once('ready-to-show', reveal);
  win.once('show', finish);
  win.once('closed', finish);
  cancel = schedule(reveal);
}
