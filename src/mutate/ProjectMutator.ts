/**
 * Write-operation interface for vcxproj/.filters editing.
 *
 * v1: stub. Future PRs will land an implementation that streams XML through
 * VcxprojParser, applies edits, and serializes back. Wiring through this single
 * interface means the rest of the extension does not need to change when write
 * operations land.
 */

export interface RenameOp {
  projectGuid: string;
  oldAbsolutePath: string;
  newAbsolutePath: string;
}

export interface DeleteOp {
  projectGuid: string;
  absolutePath: string;
}

export interface AddOp {
  projectGuid: string;
  absolutePath: string;
  filterPath: string | null;
  itemType: string;
}

export interface MoveOp {
  projectGuid: string;
  absolutePath: string;
  newFilterPath: string | null;
}

export interface IProjectMutator {
  rename(op: RenameOp): Promise<void>;
  delete(op: DeleteOp): Promise<void>;
  add(op: AddOp): Promise<void>;
  moveToFilter(op: MoveOp): Promise<void>;
}

export class NotImplementedMutator implements IProjectMutator {
  async rename(_op: RenameOp): Promise<void> {
    throw new Error('rename: not implemented in v1');
  }
  async delete(_op: DeleteOp): Promise<void> {
    throw new Error('delete: not implemented in v1');
  }
  async add(_op: AddOp): Promise<void> {
    throw new Error('add: not implemented in v1');
  }
  async moveToFilter(_op: MoveOp): Promise<void> {
    throw new Error('moveToFilter: not implemented in v1');
  }
}
