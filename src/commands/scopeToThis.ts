import { ScopeController } from '../tree/ScopeController';
import { TreeNode } from '../tree/TreeNode';

export function scopeToThis(scope: ScopeController, node: TreeNode | undefined): void {
  if (!node) return;
  if (node.kind !== 'project' && node.kind !== 'filter') return;
  scope.setScope(node.id);
}

export function clearScope(scope: ScopeController): void {
  scope.clear();
}
