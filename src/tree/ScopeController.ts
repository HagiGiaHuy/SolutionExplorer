import * as vscode from 'vscode';

export class ScopeController {
  private _scopedId: string | null = null;
  private readonly _onDidChange = new vscode.EventEmitter<void>();
  readonly onDidChange = this._onDidChange.event;

  get scopedId(): string | null {
    return this._scopedId;
  }

  setScope(nodeId: string | null): void {
    if (this._scopedId === nodeId) return;
    this._scopedId = nodeId;
    vscode.commands.executeCommand('setContext', 'solutionExplorer.scoped', nodeId !== null);
    this._onDidChange.fire();
  }

  clear(): void {
    this.setScope(null);
  }

  dispose(): void {
    this._onDidChange.dispose();
  }
}
