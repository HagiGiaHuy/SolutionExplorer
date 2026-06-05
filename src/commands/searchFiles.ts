import * as vscode from 'vscode';
import { FilterController } from '../tree/FilterController';

export async function searchFiles(filter: FilterController): Promise<void> {
  const input = vscode.window.createInputBox();
  input.title = 'Search Files in Solution';
  input.placeholder = 'space-separated tokens — all must match (e.g. "suzu common dlg cpp")';
  input.value = filter.query;
  input.onDidChangeValue((v) => filter.setQuery(v));
  input.onDidAccept(() => {
    filter.setQueryImmediate(input.value);
    input.hide();
  });
  input.onDidHide(() => input.dispose());
  input.show();
}

export function clearSearch(filter: FilterController): void {
  filter.setQueryImmediate('');
}
