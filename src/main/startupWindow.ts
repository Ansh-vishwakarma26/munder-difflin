import type { BrowserWindow } from 'electron';

/** Show a Windows startup window even if Chromium never signals ready-to-show.
 * The normal first-paint path remains preferred; the timeout is cancelled on
 * first reveal or close and cannot restore a window the person later hides.
 */
type StartupWindow = Pick<BrowserWindow, 'once' | 'isDestroyed' | 'isVisible' | 'show'>;
type RevealScheduler = (reveal: () => void) => () => void;

const scheduleReveal: RevealScheduler = (reveal) => {
  const timer = setTimeout(reveal, 5000);
  return () => clearTimeout(timer);
};

export function revealStartupWindow(
  win: StartupWindow,
  platform = process.platform,
  schedule = scheduleReveal
): void {
  let finished = false;
  let cancel: (() => void) | undefined;
  const reveal = () => {
    if (finished) return;
    finished = true;
    cancel?.();
    if (!win.isDestroyed() && !win.isVisible()) win.show();
  };
  win.once('ready-to-show', reveal);
  win.once('closed', () => {
    finished = true;
    cancel?.();
  });
  if (platform === 'win32') cancel = schedule(reveal);
}
