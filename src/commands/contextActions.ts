import * as vscode from 'vscode';
import * as path from 'path';
import { TreeNode } from '../tree/TreeNode';
import { SolutionTreeProvider } from '../tree/SolutionTreeProvider';

function uriFor(node: TreeNode | undefined, treeProvider: SolutionTreeProvider): vscode.Uri | undefined {
  if (!node) return undefined;
  if (node.kind === 'file' && node.absolutePath) return vscode.Uri.file(node.absolutePath);
  if (node.kind === 'project') {
    const sln = treeProvider.getCurrentSolution();
    const ref = sln?.projects.find((p) => p.guid === node.projectGuid);
    if (ref) return vscode.Uri.file(path.dirname(ref.absolutePath));
  }
  if (node.kind === 'filter') {
    const sln = treeProvider.getCurrentSolution();
    const ref = sln?.projects.find((p) => p.guid === node.projectGuid);
    if (ref) return vscode.Uri.file(path.dirname(ref.absolutePath));
  }
  return undefined;
}

function fsPathFor(node: TreeNode | undefined, treeProvider: SolutionTreeProvider): string | undefined {
  if (!node) return undefined;
  if (node.kind === 'file' && node.absolutePath) return node.absolutePath;
  if (node.kind === 'project') {
    const sln = treeProvider.getCurrentSolution();
    const ref = sln?.projects.find((p) => p.guid === node.projectGuid);
    return ref?.absolutePath;
  }
  if (node.kind === 'filter' && node.filterPath) return node.filterPath;
  return undefined;
}

export async function openFile(node: TreeNode | undefined): Promise<void> {
  if (!node || node.kind !== 'file' || !node.absolutePath) return;
  await vscode.commands.executeCommand('vscode.open', vscode.Uri.file(node.absolutePath));
}

export async function openToSide(node: TreeNode | undefined): Promise<void> {
  if (!node || node.kind !== 'file' || !node.absolutePath) return;
  await vscode.commands.executeCommand('vscode.open', vscode.Uri.file(node.absolutePath), {
    viewColumn: vscode.ViewColumn.Beside
  });
}

export async function revealInOS(
  node: TreeNode | undefined,
  treeProvider: SolutionTreeProvider
): Promise<void> {
  const uri = uriFor(node, treeProvider);
  if (!uri) return;
  await vscode.commands.executeCommand('revealFileInOS', uri);
}

export async function openInIntegratedTerminal(
  node: TreeNode | undefined,
  treeProvider: SolutionTreeProvider
): Promise<void> {
  const uri = uriFor(node, treeProvider);
  if (!uri) return;
  await vscode.commands.executeCommand('openInIntegratedTerminal', uri);
}

export async function copyPath(
  node: TreeNode | undefined,
  treeProvider: SolutionTreeProvider
): Promise<void> {
  const p = fsPathFor(node, treeProvider);
  if (!p) return;
  await vscode.env.clipboard.writeText(p);
}

export async function copyRelativePath(
  node: TreeNode | undefined,
  treeProvider: SolutionTreeProvider
): Promise<void> {
  if (!node) return;
  if (node.kind === 'filter' && node.filterPath) {
    await vscode.env.clipboard.writeText(node.filterPath);
    return;
  }
  const p = fsPathFor(node, treeProvider);
  if (!p) return;
  const sln = treeProvider.getCurrentSolution();
  const root = sln?.directory ?? vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
  if (!root) {
    await vscode.env.clipboard.writeText(p);
    return;
  }
  await vscode.env.clipboard.writeText(path.relative(root, p));
}
