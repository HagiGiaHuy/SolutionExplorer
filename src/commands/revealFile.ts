import * as vscode from 'vscode';
import { SolutionTreeProvider } from '../tree/SolutionTreeProvider';
import { TreeNode } from '../tree/TreeNode';

export async function revealActiveFile(
  treeView: vscode.TreeView<TreeNode>,
  treeProvider: SolutionTreeProvider,
  uri?: vscode.Uri
): Promise<void> {
  const target = uri ?? vscode.window.activeTextEditor?.document.uri;
  if (!target || target.scheme !== 'file') {
    vscode.window.showInformationMessage('No file to reveal.');
    return;
  }
  if (!treeProvider.getCurrentSolution()) {
    vscode.window.showInformationMessage('No solution loaded.');
    return;
  }
  const node = await treeProvider.resolveFilePath(target.fsPath);
  if (!node) {
    vscode.window.showInformationMessage(
      `Solution Explorer: file not found in any project — ${target.fsPath}`
    );
    return;
  }
  await treeView.reveal(node, { select: true, focus: true, expand: 3 });
}
