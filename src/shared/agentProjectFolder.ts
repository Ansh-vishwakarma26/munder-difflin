/** A project change is a deliberate new session, never a file move or a resume
 * of a conversation tied to the old project. No running agent is interrupted. */
export interface FolderSwitchState {
  sleeping: boolean;
  running: boolean;
  starting: boolean;
  reserved: boolean;
  isolated: boolean;
  pendingWork: boolean;
  hasCard: boolean;
}

export function folderSwitchBlocker(state: FolderSwitchState): string | null {
  if (state.reserved) return 'The orchestrator, assistant and temporary agents cannot change folders here.';
  if (state.running || state.starting || !state.sleeping) return 'Wait for this agent to be sleeping before switching projects.';
  if (state.isolated) return 'This agent has its own Git worktree. Keep it intact and create a separate agent for the new project.';
  if (state.pendingWork) return 'Finish or reassign this agent’s tasks and queued messages before switching projects.';
  if (!state.hasCard) return 'This agent is not available in the current office roster.';
  return null;
}

/** User-picked project path remains the source of truth, even if a renderer
 * snapshot or a cached launch recipe still carries the previous directory. */
export function projectFolderOverride(agent: { projectFolder?: string; freshProjectSession?: boolean } | undefined): { cwd: string; fresh: boolean } | null {
  return typeof agent?.projectFolder === 'string' && agent.projectFolder ? { cwd: agent.projectFolder, fresh: agent.freshProjectSession === true } : null;
}
