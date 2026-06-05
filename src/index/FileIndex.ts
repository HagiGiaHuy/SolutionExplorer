import { ProjectData } from '../project/ProjectModel';
import { fileNodeId } from '../tree/TreeNode';
import { normalizeKey } from '../util/PathUtils';

/** Maps absolute file path → tree node id, for O(1) reveal. */
export class FileIndex {
  private byPath = new Map<string, string>();
  private byProject = new Map<string, string[]>();
  private byBasename = new Map<string, Set<string>>();

  addProject(data: ProjectData): void {
    this.removeProject(data.guid);
    const ids: string[] = [];
    for (const f of data.files) {
      const id = fileNodeId(data.guid, f.absolutePath);
      this.byPath.set(normalizeKey(f.absolutePath), id);
      const baseKey = f.fileName.toLowerCase();
      let set = this.byBasename.get(baseKey);
      if (!set) {
        set = new Set();
        this.byBasename.set(baseKey, set);
      }
      set.add(id);
      ids.push(id);
    }
    this.byProject.set(data.guid, ids);
  }

  removeProject(guid: string): void {
    const ids = this.byProject.get(guid);
    if (!ids) return;
    for (const id of ids) {
      const key = idToPathKey(id);
      if (key && this.byPath.get(key) === id) this.byPath.delete(key);
      for (const set of this.byBasename.values()) set.delete(id);
    }
    this.byProject.delete(guid);
  }

  clear(): void {
    this.byPath.clear();
    this.byProject.clear();
    this.byBasename.clear();
  }

  findNodeIdByPath(absPath: string): string | undefined {
    return this.byPath.get(normalizeKey(absPath));
  }

  findNodeIdsByBasename(fileName: string): string[] {
    const set = this.byBasename.get(fileName.toLowerCase());
    return set ? Array.from(set) : [];
  }
}

function idToPathKey(id: string): string | null {
  const idx = id.indexOf(':file:');
  if (idx < 0) return null;
  return id.substring(idx + ':file:'.length);
}
