export type NodeKind = 'project' | 'filter' | 'file';

export interface TreeNode {
  id: string;
  kind: NodeKind;
  label: string;
  parentId: string | null;
  projectGuid: string;
  filterPath?: string;
  absolutePath?: string;
}

export function projectNodeId(guid: string): string {
  return `proj:${guid}`;
}

export function filterNodeId(guid: string, filterPath: string): string {
  return `proj:${guid}:filter:${filterPath}`;
}

export function fileNodeId(guid: string, absolutePath: string): string {
  return `proj:${guid}:file:${absolutePath.toLowerCase()}`;
}
