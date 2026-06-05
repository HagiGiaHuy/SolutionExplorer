import * as vscode from 'vscode';
import { debounce } from '../util/Debounce';

export class FilterController {
  private _query = '';
  private _tokens: string[] = [];
  private _pendingQuery = '';
  private readonly _onDidChange = new vscode.EventEmitter<void>();
  readonly onDidChange = this._onDidChange.event;

  private flush = debounce(() => {
    if (this._query === this._pendingQuery) return;
    this._query = this._pendingQuery;
    this._tokens = tokenize(this._query);
    void vscode.commands.executeCommand(
      'setContext',
      'solutionExplorer.searchActive',
      this._tokens.length > 0
    );
    this._onDidChange.fire();
  }, 200);

  get query(): string {
    return this._query;
  }

  get tokens(): string[] {
    return this._tokens;
  }

  get isActive(): boolean {
    return this._tokens.length > 0;
  }

  setQuery(text: string): void {
    this._pendingQuery = text;
    if (tokenize(text).length === 0) {
      this.flush.cancel();
      if (this._tokens.length > 0) {
        this._query = '';
        this._tokens = [];
        void vscode.commands.executeCommand('setContext', 'solutionExplorer.searchActive', false);
        this._onDidChange.fire();
      }
      return;
    }
    this.flush();
  }

  /** Apply a query immediately without debounce (for explicit Search command). */
  setQueryImmediate(text: string): void {
    this.flush.cancel();
    this._pendingQuery = text;
    this._query = text;
    this._tokens = tokenize(text);
    void vscode.commands.executeCommand(
      'setContext',
      'solutionExplorer.searchActive',
      this._tokens.length > 0
    );
    this._onDidChange.fire();
  }

  /** A label matches when every token appears as a substring (case-insensitive, any order). */
  matches(label: string): boolean {
    if (this._tokens.length === 0) return true;
    const lower = label.toLowerCase();
    for (const t of this._tokens) {
      if (!lower.includes(t)) return false;
    }
    return true;
  }

  dispose(): void {
    this.flush.cancel();
    this._onDidChange.dispose();
  }
}

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .split(/\s+/)
    .filter((s) => s.length > 0);
}
