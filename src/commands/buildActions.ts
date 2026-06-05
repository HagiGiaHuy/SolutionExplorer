import * as vscode from 'vscode';
import * as path from 'path';
import { TreeNode } from '../tree/TreeNode';
import { SolutionTreeProvider } from '../tree/SolutionTreeProvider';

function getProjectPath(node: TreeNode, treeProvider: SolutionTreeProvider): string | undefined {
  return treeProvider.getCurrentSolution()?.projects.find((p) => p.guid === node.projectGuid)?.absolutePath;
}

function exe(settingKey: string, fallback: string): string | vscode.ShellQuotedString {
  const configured = vscode.workspace.getConfiguration('solutionExplorer').get<string>(settingKey);
  const resolved = configured?.trim() || fallback;
  // Only wrap in ShellQuotedString when the path contains spaces to keep the
  // command line readable in the terminal panel for the common (no-spaces) case.
  return resolved.includes(' ')
    ? { value: resolved, quoting: vscode.ShellQuoting.Strong }
    : resolved;
}

function runTask(
  name: string,
  command: string | vscode.ShellQuotedString,
  args: (string | vscode.ShellQuotedString)[]
): void {
  const task = new vscode.Task(
    { type: 'shell' },
    vscode.TaskScope.Workspace,
    name,
    'Solution Explorer',
    new vscode.ShellExecution(command, args)
  );
  task.presentationOptions = {
    reveal: vscode.TaskRevealKind.Always,
    panel: vscode.TaskPanelKind.Shared,
    clear: true
  };
  void vscode.tasks.executeTask(task);
}

export function compileFile(node: TreeNode | undefined, treeProvider: SolutionTreeProvider): void {
  if (!node || node.kind !== 'file' || !node.absolutePath) return;
  runTask(
    `Compile ${path.basename(node.absolutePath)}`,
    exe('clPath', 'cl.exe'),
    ['/c', { value: node.absolutePath, quoting: vscode.ShellQuoting.Strong }]
  );
}

export function buildProject(node: TreeNode | undefined, treeProvider: SolutionTreeProvider): void {
  if (!node || node.kind !== 'project') return;
  const projPath = getProjectPath(node, treeProvider);
  if (!projPath) {
    void vscode.window.showErrorMessage('Cannot find project path.');
    return;
  }
  runTask(
    `Build ${node.label}`,
    exe('devenvPath', 'devenv.com'),
    [{ value: projPath, quoting: vscode.ShellQuoting.Strong }, '/Build']
  );
}

export function rebuildProject(
  node: TreeNode | undefined,
  treeProvider: SolutionTreeProvider
): void {
  if (!node || node.kind !== 'project') return;
  const projPath = getProjectPath(node, treeProvider);
  if (!projPath) {
    void vscode.window.showErrorMessage('Cannot find project path.');
    return;
  }
  runTask(
    `Rebuild ${node.label}`,
    exe('devenvPath', 'devenv.com'),
    [{ value: projPath, quoting: vscode.ShellQuoting.Strong }, '/Rebuild']
  );
}
