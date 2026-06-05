import * as vscode from 'vscode';
import { SolutionParser } from '../sln/SolutionParser';
import { SolutionTreeProvider } from '../tree/SolutionTreeProvider';

export const LAST_SOLUTION_KEY = 'solutionExplorer.lastSolutionPath';

export async function pickAndLoadSolution(
  context: vscode.ExtensionContext,
  treeProvider: SolutionTreeProvider
): Promise<void> {
  const picked = await vscode.window.showOpenDialog({
    canSelectFiles: true,
    canSelectFolders: false,
    canSelectMany: false,
    openLabel: 'Open Solution',
    filters: { Solutions: ['sln'] }
  });
  if (!picked || picked.length === 0) return;
  await loadSolutionPath(context, treeProvider, picked[0].fsPath);
}

export async function loadSolutionPath(
  context: vscode.ExtensionContext,
  treeProvider: SolutionTreeProvider,
  slnPath: string
): Promise<void> {
  try {
    const sln = await SolutionParser.parseFile(slnPath);
    treeProvider.setSolution(sln);
    await context.workspaceState.update(LAST_SOLUTION_KEY, sln.absolutePath);
    await vscode.commands.executeCommand('setContext', 'solutionExplorer.loaded', true);
    vscode.window.setStatusBarMessage(
      `Solution Explorer: loaded ${sln.projects.length} projects`,
      3000
    );
  } catch (err) {
    vscode.window.showErrorMessage(`Failed to load solution: ${(err as Error).message}`);
  }
}
