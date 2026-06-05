import * as vscode from 'vscode';
import * as path from 'path';
import { Solution, ProjectRef } from '../sln/SolutionModel';
import { ProjectLoader } from '../project/ProjectLoader';
import { ProjectData, ProjectFile } from '../project/ProjectModel';
import { FileIndex } from '../index/FileIndex';
import { FilterController } from './FilterController';
import { ScopeController } from './ScopeController';
import { TreeNode, fileNodeId, filterNodeId, projectNodeId } from './TreeNode';

interface ProjectIndex {
  data: ProjectData;
  filterChildren: Map<string, string[]>; // parent filter path ('' = root) → child filter paths
  filesByFilter: Map<string, ProjectFile[]>; // filter path ('' = root) → files
  matchedFiles?: Set<string>;             // absPaths matching current filter query
  matchedFilters?: Set<string>;           // filter paths to keep visible
  hasMatch?: boolean;
}

export class SolutionTreeProvider implements vscode.TreeDataProvider<TreeNode> {
  private readonly _onDidChangeTreeData = new vscode.EventEmitter<TreeNode | undefined | void>();
  readonly onDidChangeTreeData = this._onDidChangeTreeData.event;

  private solution: Solution | null = null;
  private projectIndex = new Map<string, ProjectIndex>();
  private projectNodes = new Map<string, TreeNode>();
  private nodeById = new Map<string, TreeNode>();

  constructor(
    private readonly loader: ProjectLoader,
    private readonly fileIndex: FileIndex,
    private readonly filter: FilterController,
    private readonly scope: ScopeController
  ) {
    this.filter.onDidChange(() => this.applyFilterAndRefresh());
    this.scope.onDidChange(() => this._onDidChangeTreeData.fire());
  }

  setSolution(sln: Solution | null): void {
    this.solution = sln;
    this.projectIndex.clear();
    this.projectNodes.clear();
    this.nodeById.clear();
    this.fileIndex.clear();
    this.loader.invalidateAll();
    if (sln) {
      for (const p of sln.projects) {
        const node: TreeNode = {
          id: projectNodeId(p.guid),
          kind: 'project',
          label: p.name,
          parentId: null,
          projectGuid: p.guid
        };
        this.projectNodes.set(p.guid, node);
        this.nodeById.set(node.id, node);
      }
    }
    this._onDidChangeTreeData.fire();
  }

  getCurrentSolution(): Solution | null {
    return this.solution;
  }

  getTreeItem(node: TreeNode): vscode.TreeItem {
    const collapsibleState =
      node.kind === 'file'
        ? vscode.TreeItemCollapsibleState.None
        : this.shouldExpandByDefault(node)
        ? vscode.TreeItemCollapsibleState.Expanded
        : vscode.TreeItemCollapsibleState.Collapsed;
    const item = new vscode.TreeItem(node.label, collapsibleState);
    item.id = node.id;
    if (node.kind === 'file' && node.absolutePath) {
      const ext = path.extname(node.absolutePath).toLowerCase();
      item.contextValue = ext === '.cpp' || ext === '.cc' || ext === '.cxx' ? 'cppfile' : 'file';
    } else {
      item.contextValue = node.kind;
    }
    if (node.kind === 'file' && node.absolutePath) {
      item.resourceUri = vscode.Uri.file(node.absolutePath);
      item.command = {
        command: 'vscode.open',
        title: 'Open',
        arguments: [item.resourceUri]
      };
      item.tooltip = node.absolutePath;
    } else if (node.kind === 'project') {
      item.iconPath = new vscode.ThemeIcon('package');
      const ref = this.findProjectRef(node.projectGuid);
      if (ref) item.tooltip = ref.absolutePath;
    } else if (node.kind === 'filter') {
      item.iconPath = vscode.ThemeIcon.Folder;
    }
    return item;
  }

  async getChildren(element?: TreeNode): Promise<TreeNode[]> {
    if (!this.solution) return [];

    if (!element) {
      const scopedId = this.scope.scopedId;
      if (scopedId) {
        const node = this.nodeById.get(scopedId);
        if (node) return [node];
      }
      const projects = this.solution.projects.map((p) => this.projectNodes.get(p.guid)!).filter(Boolean);
      if (this.filter.isActive) {
        await this.ensureAllLoaded();
        return projects.filter((n) => this.projectIndex.get(n.projectGuid)?.hasMatch);
      }
      return projects;
    }

    if (element.kind === 'project') {
      const idx = await this.ensureProjectIndex(element.projectGuid);
      if (!idx) return [];
      return this.buildChildren(idx, element, '');
    }

    if (element.kind === 'filter') {
      const idx = this.projectIndex.get(element.projectGuid);
      if (!idx) return [];
      return this.buildChildren(idx, element, element.filterPath ?? '');
    }

    return [];
  }

  getParent(element: TreeNode): TreeNode | undefined {
    if (!element.parentId) return undefined;
    return this.nodeById.get(element.parentId);
  }

  /** Public: ensure a project is loaded, returns its index. */
  async ensureProjectIndex(guid: string): Promise<ProjectIndex | undefined> {
    const existing = this.projectIndex.get(guid);
    if (existing) return existing;
    const ref = this.findProjectRef(guid);
    if (!ref) return undefined;
    let data: ProjectData;
    try {
      data = await this.loader.load(ref);
    } catch (err) {
      vscode.window.showErrorMessage(`Failed to load project ${ref.name}: ${(err as Error).message}`);
      return undefined;
    }
    const idx = buildProjectIndex(data);
    this.projectIndex.set(guid, idx);
    this.fileIndex.addProject(data);
    if (this.filter.isActive) this.applyFilterToProject(idx);
    return idx;
  }

  /** Looks up a node by id, lazily ensuring its project is parsed if needed. */
  async resolveNodeId(id: string): Promise<TreeNode | undefined> {
    const cached = this.nodeById.get(id);
    if (cached) return cached;
    const guidMatch = /^proj:([^:]+)/.exec(id);
    if (!guidMatch) return undefined;
    const guid = guidMatch[1];
    await this.ensureProjectIndex(guid);
    return this.nodeById.get(id);
  }

  /** Returns the node for a given absolute file path, parsing the owning project on demand. */
  async resolveFilePath(absPath: string): Promise<TreeNode | undefined> {
    if (!this.solution) return undefined;

    const tryMaterialize = (): TreeNode | undefined => {
      const id = this.fileIndex.findNodeIdByPath(absPath);
      if (!id) return undefined;
      return this.materializeFileNode(id);
    };

    let node = tryMaterialize();
    if (node) return node;

    // Cheap heuristic: try projects whose directory is a prefix of the file path first.
    const lower = absPath.toLowerCase();
    const candidates = this.solution.projects.filter((p) =>
      lower.startsWith(path.dirname(p.absolutePath).toLowerCase() + path.sep)
    );
    for (const ref of candidates) {
      await this.ensureProjectIndex(ref.guid);
      node = tryMaterialize();
      if (node) return node;
    }

    // Fallback: a project may reference the file via a relative path that escapes its own
    // folder (shared headers, generated files, etc.). Load everything in parallel and re-check.
    await this.ensureAllLoaded();
    node = tryMaterialize();
    if (node) return node;

    // Final fallback: byte-for-byte path match failed (likely an unresolvable token like
    // $(SolutionDir) in the Include, a junction/symlink, or 8.3 name). Try filename match.
    const fileName = path.basename(absPath);
    const ids = this.fileIndex.findNodeIdsByBasename(fileName);
    if (ids.length === 0) return undefined;
    if (ids.length === 1) return this.materializeFileNode(ids[0]);
    const items = ids
      .map((nid) => this.materializeFileNode(nid))
      .filter((n): n is TreeNode => !!n)
      .map((n) => ({ label: n.label, description: n.absolutePath, node: n }));
    const picked = await vscode.window.showQuickPick(items, {
      placeHolder: `Multiple matches for ${fileName} — pick one`,
      matchOnDescription: true
    });
    return picked?.node;
  }

  /**
   * The FileIndex stores expected node ids (built deterministically from guid + absPath),
   * but the TreeNode objects are only created lazily by buildChildren() when a parent
   * expands. For reveal() to work, we must construct the file node and its ancestor
   * filter chain up front so getParent() can walk to the project root.
   */
  private materializeFileNode(fileId: string): TreeNode | undefined {
    const cached = this.nodeById.get(fileId);
    if (cached) return cached;
    const m = /^proj:([^:]+):file:(.+)$/.exec(fileId);
    if (!m) return undefined;
    const guid = m[1];
    const idx = this.projectIndex.get(guid);
    if (!idx) return undefined;
    const projectNode = this.projectNodes.get(guid);
    if (!projectNode) return undefined;
    const lowerPath = m[2];
    const file = idx.data.files.find((f) => f.absolutePath.toLowerCase() === lowerPath);
    if (!file) return undefined;

    let parent: TreeNode = projectNode;
    if (file.filterPath) {
      const parts = file.filterPath.split('\\');
      let acc = '';
      for (const seg of parts) {
        acc = acc ? acc + '\\' + seg : seg;
        const fid = filterNodeId(guid, acc);
        let fnode = this.nodeById.get(fid);
        if (!fnode) {
          fnode = {
            id: fid,
            kind: 'filter',
            label: seg,
            parentId: parent.id,
            projectGuid: guid,
            filterPath: acc
          };
          this.nodeById.set(fid, fnode);
        }
        parent = fnode;
      }
    }

    const node: TreeNode = {
      id: fileId,
      kind: 'file',
      label: file.fileName,
      parentId: parent.id,
      projectGuid: guid,
      absolutePath: file.absolutePath
    };
    this.nodeById.set(fileId, node);
    return node;
  }

  refresh(): void {
    this.setSolution(this.solution);
  }

  private shouldExpandByDefault(node: TreeNode): boolean {
    // When a filter query is active, expand matched ancestors so users can see results.
    if (!this.filter.isActive) return false;
    const idx = this.projectIndex.get(node.projectGuid);
    if (!idx) return false;
    if (node.kind === 'project') return !!idx.hasMatch;
    if (node.kind === 'filter' && node.filterPath != null) {
      return idx.matchedFilters?.has(node.filterPath) ?? false;
    }
    return false;
  }

  private buildChildren(idx: ProjectIndex, parent: TreeNode, filterPath: string): TreeNode[] {
    const out: TreeNode[] = [];
    const subFilters = idx.filterChildren.get(filterPath) ?? [];
    for (const fp of subFilters) {
      if (this.filter.isActive && !idx.matchedFilters?.has(fp)) continue;
      const id = filterNodeId(parent.projectGuid, fp);
      let node = this.nodeById.get(id);
      if (!node) {
        const lastSeg = fp.split('\\').pop()!;
        node = {
          id,
          kind: 'filter',
          label: lastSeg,
          parentId: parent.id,
          projectGuid: parent.projectGuid,
          filterPath: fp
        };
        this.nodeById.set(id, node);
      }
      out.push(node);
    }
    const files = idx.filesByFilter.get(filterPath) ?? [];
    for (const f of files) {
      if (this.filter.isActive && !idx.matchedFiles?.has(f.absolutePath)) continue;
      const id = fileNodeId(parent.projectGuid, f.absolutePath);
      let node = this.nodeById.get(id);
      if (!node) {
        node = {
          id,
          kind: 'file',
          label: f.fileName,
          parentId: parent.id,
          projectGuid: parent.projectGuid,
          absolutePath: f.absolutePath
        };
        this.nodeById.set(id, node);
      }
      out.push(node);
    }
    return out;
  }

  private findProjectRef(guid: string): ProjectRef | undefined {
    return this.solution?.projects.find((p) => p.guid === guid);
  }

  private applyFilterAndRefresh(): void {
    if (!this.filter.isActive) {
      for (const idx of this.projectIndex.values()) {
        idx.matchedFiles = undefined;
        idx.matchedFilters = undefined;
        idx.hasMatch = undefined;
      }
      this._onDidChangeTreeData.fire();
      return;
    }
    void this.runFilter();
  }

  private async runFilter(): Promise<void> {
    if (!this.solution) return;
    await this.ensureAllLoaded();
    for (const idx of this.projectIndex.values()) this.applyFilterToProject(idx);
    this._onDidChangeTreeData.fire();
  }

  private applyFilterToProject(idx: ProjectIndex): void {
    if (!this.filter.isActive) {
      idx.matchedFiles = undefined;
      idx.matchedFilters = undefined;
      idx.hasMatch = undefined;
      return;
    }
    const matchedFiles = new Set<string>();
    const matchedFilters = new Set<string>();
    for (const f of idx.data.files) {
      if (this.filter.matches(f.fileName)) {
        matchedFiles.add(f.absolutePath);
        if (f.filterPath) {
          const parts = f.filterPath.split('\\');
          for (let i = 1; i <= parts.length; i++) matchedFilters.add(parts.slice(0, i).join('\\'));
        }
      }
    }
    idx.matchedFiles = matchedFiles;
    idx.matchedFilters = matchedFilters;
    idx.hasMatch = matchedFiles.size > 0;
  }

  private allLoadedPromise: Promise<void> | null = null;
  private async ensureAllLoaded(): Promise<void> {
    if (!this.solution) return;
    if (this.allLoadedPromise) return this.allLoadedPromise;
    const projects = this.solution.projects;
    const missing = projects.filter((p) => !this.projectIndex.has(p.guid));
    if (missing.length === 0) return;
    const work = (async () => {
      await vscode.window.withProgress(
        {
          location: vscode.ProgressLocation.Window,
          title: `Indexing ${missing.length} projects...`
        },
        async (progress) => {
          let done = 0;
          const concurrency = 4;
          let cursor = 0;
          const workers: Promise<void>[] = [];
          for (let i = 0; i < concurrency; i++) {
            workers.push(
              (async () => {
                while (cursor < missing.length) {
                  const next = missing[cursor++];
                  if (!next) break;
                  await this.ensureProjectIndex(next.guid);
                  done++;
                  progress.report({ message: `${done}/${missing.length}` });
                }
              })()
            );
          }
          await Promise.all(workers);
        }
      );
    })();
    this.allLoadedPromise = work.finally(() => {
      this.allLoadedPromise = null;
    });
    return this.allLoadedPromise;
  }
}

function buildProjectIndex(data: ProjectData): ProjectIndex {
  const filterChildren = new Map<string, string[]>();
  const seen = new Set<string>();
  for (const fp of data.filters) {
    const parts = fp.split('\\');
    const parent = parts.slice(0, -1).join('\\');
    const key = parent;
    let arr = filterChildren.get(key);
    if (!arr) {
      arr = [];
      filterChildren.set(key, arr);
    }
    if (!seen.has(fp)) {
      arr.push(fp);
      seen.add(fp);
    }
  }
  for (const arr of filterChildren.values()) {
    arr.sort((a, b) => {
      const al = a.split('\\').pop() ?? a;
      const bl = b.split('\\').pop() ?? b;
      return al.localeCompare(bl, undefined, { sensitivity: 'base' });
    });
  }

  const filesByFilter = new Map<string, ProjectFile[]>();
  for (const f of data.files) {
    const key = f.filterPath ?? '';
    let arr = filesByFilter.get(key);
    if (!arr) {
      arr = [];
      filesByFilter.set(key, arr);
    }
    arr.push(f);
  }
  for (const arr of filesByFilter.values()) {
    arr.sort((a, b) => a.fileName.localeCompare(b.fileName, undefined, { sensitivity: 'base' }));
  }

  return { data, filterChildren, filesByFilter };
}
