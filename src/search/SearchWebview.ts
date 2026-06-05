import * as vscode from 'vscode';
import { FilterController } from '../tree/FilterController';

export class SearchWebview implements vscode.WebviewViewProvider {
  public static readonly viewType = 'solutionExplorer.search';

  private view?: vscode.WebviewView;
  private readonly disposables: vscode.Disposable[] = [];

  constructor(private readonly filter: FilterController) {
    this.disposables.push(
      filter.onDidChange(() => {
        this.view?.webview.postMessage({ type: 'set', text: this.filter.query });
      })
    );
  }

  resolveWebviewView(view: vscode.WebviewView): void {
    this.view = view;
    view.webview.options = { enableScripts: true };
    view.webview.html = this.html();
    view.webview.onDidReceiveMessage((msg) => {
      if (!msg) return;
      if (msg.type === 'filter' && typeof msg.text === 'string') {
        this.filter.setQuery(msg.text);
      } else if (msg.type === 'ready') {
        view.webview.postMessage({ type: 'set', text: this.filter.query });
      }
    });
  }

  dispose(): void {
    for (const d of this.disposables) d.dispose();
  }

  private html(): string {
    return /* html */ `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<style>
  html, body {
    margin: 0;
    padding: 0;
    font-family: var(--vscode-font-family);
    background: transparent;
    overflow: hidden;
  }
  body { padding: 2px 4px; }
  .row { display: flex; align-items: center; gap: 2px; }
  input {
    flex: 1;
    background: var(--vscode-input-background);
    color: var(--vscode-input-foreground);
    border: 1px solid var(--vscode-input-border, transparent);
    padding: 2px 6px;
    outline: none;
    font-size: var(--vscode-font-size);
    height: 22px;
    box-sizing: border-box;
  }
  input:focus { border-color: var(--vscode-focusBorder); }
  button {
    background: transparent;
    color: var(--vscode-icon-foreground);
    border: none;
    cursor: pointer;
    padding: 0 4px;
    height: 22px;
    line-height: 22px;
  }
  button:hover { background: var(--vscode-toolbar-hoverBackground); }
</style>
</head>
<body>
<div class="row">
  <input id="q" type="text" placeholder="Search files (space-separated tokens)" spellcheck="false" />
  <button id="clr" title="Clear">✕</button>
</div>
<script>
  const vscode = acquireVsCodeApi();
  const q = document.getElementById('q');
  const clr = document.getElementById('clr');
  let suppress = false;
  function send() { if (!suppress) vscode.postMessage({ type: 'filter', text: q.value }); }
  q.addEventListener('input', send);
  clr.addEventListener('click', () => { q.value = ''; send(); q.focus(); });
  window.addEventListener('message', (e) => {
    const m = e.data;
    if (m && m.type === 'set' && typeof m.text === 'string' && m.text !== q.value) {
      suppress = true;
      q.value = m.text;
      suppress = false;
    }
  });
  vscode.postMessage({ type: 'ready' });
</script>
</body>
</html>`;
  }
}
