import * as vscode from 'vscode';
import * as fs from 'fs/promises';
import { ProjectLoader } from './project/ProjectLoader';
import { FileIndex } from './index/FileIndex';
import { FilterController } from './tree/FilterController';
import { ScopeController } from './tree/ScopeController';
import { SolutionTreeProvider } from './tree/SolutionTreeProvider';
import { TreeNode } from './tree/TreeNode';
import { SearchWebview } from './search/SearchWebview';
import { LAST_SOLUTION_KEY, loadSolutionPath, pickAndLoadSolution } from './commands/selectSolution';
import { revealActiveFile } from './commands/revealFile';
import { clearScope, scopeToThis } from './commands/scopeToThis';
import { clearSearch, searchFiles } from './commands/searchFiles';
import {
  copyPath,
  copyRelativePath,
  openFile,
  openInIntegratedTerminal,
  openToSide,
  revealInOS
} from './commands/contextActions';
import { buildProject, compileFile, rebuildProject } from './commands/buildActions';

export async function activate(context: vscode.ExtensionContext): Promise<void> {
  const loader = new ProjectLoader();
  const fileIndex = new FileIndex();
  const filter = new FilterController();
  const scope = new ScopeController();
  const treeProvider = new SolutionTreeProvider(loader, fileIndex, filter, scope);

  const treeView = vscode.window.createTreeView<TreeNode>('solutionExplorer.tree', {
    treeDataProvider: treeProvider,
    showCollapseAll: true,
    canSelectMany: false
  });

  const searchView = new SearchWebview(filter);

  context.subscriptions.push(
    treeView,
    filter,
    scope,
    searchView,
    vscode.window.registerWebviewViewProvider(SearchWebview.viewType, searchView),
    vscode.commands.registerCommand('solutionExplorer.search', () => searchFiles(filter)),
    vscode.commands.registerCommand('solutionExplorer.clearSearch', () => clearSearch(filter)),
    vscode.commands.registerCommand('solutionExplorer.selectSolution', () =>
      pickAndLoadSolution(context, treeProvider)
    ),
    vscode.commands.registerCommand('solutionExplorer.changeSolution', () =>
      pickAndLoadSolution(context, treeProvider)
    ),
    vscode.commands.registerCommand('solutionExplorer.refresh', () => {
      treeProvider.refresh();
    }),
    vscode.commands.registerCommand('solutionExplorer.revealFile', (uri?: vscode.Uri) =>
      revealActiveFile(treeView, treeProvider, uri instanceof vscode.Uri ? uri : undefined)
    ),
    vscode.commands.registerCommand('solutionExplorer.scopeToThis', (node?: TreeNode) =>
      scopeToThis(scope, node)
    ),
    vscode.commands.registerCommand('solutionExplorer.clearScope', () => clearScope(scope)),
    vscode.commands.registerCommand('solutionExplorer.openFile', (node?: TreeNode) => openFile(node)),
    vscode.commands.registerCommand('solutionExplorer.openToSide', (node?: TreeNode) => openToSide(node)),
    vscode.commands.registerCommand('solutionExplorer.revealInOS', (node?: TreeNode) =>
      revealInOS(node, treeProvider)
    ),
    vscode.commands.registerCommand('solutionExplorer.openInTerminal', (node?: TreeNode) =>
      openInIntegratedTerminal(node, treeProvider)
    ),
    vscode.commands.registerCommand('solutionExplorer.copyPath', (node?: TreeNode) =>
      copyPath(node, treeProvider)
    ),
    vscode.commands.registerCommand('solutionExplorer.copyRelativePath', (node?: TreeNode) =>
      copyRelativePath(node, treeProvider)
    ),
    vscode.commands.registerCommand('solutionExplorer.compileFile', (node?: TreeNode) =>
      compileFile(node, treeProvider)
    ),
    vscode.commands.registerCommand('solutionExplorer.buildProject', (node?: TreeNode) =>
      buildProject(node, treeProvider)
    ),
    vscode.commands.registerCommand('solutionExplorer.rebuildProject', (node?: TreeNode) =>
      rebuildProject(node, treeProvider)
    )
  );

  await vscode.commands.executeCommand('setContext', 'solutionExplorer.loaded', false);

  const last = context.workspaceState.get<string>(LAST_SOLUTION_KEY);
  if (last && (await fileExists(last))) {
    await loadSolutionPath(context, treeProvider, last);
  }
}

export function deactivate(): void {
  // nothing
}

async function fileExists(p: string): Promise<boolean> {
  try {
    await fs.access(p);
    return true;
  } catch {
    return false;
  }
}
