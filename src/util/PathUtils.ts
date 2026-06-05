import * as path from 'path';

export function resolveSlnRelative(baseDir: string, relPath: string): string {
  const normalized = relPath.replace(/\\/g, path.sep).replace(/\//g, path.sep);
  return path.resolve(baseDir, normalized);
}

export function resolveProjectRelative(projectDir: string, relPath: string): string {
  const normalized = relPath.replace(/\\/g, path.sep).replace(/\//g, path.sep);
  return path.resolve(projectDir, normalized);
}

export function normalizeKey(absPath: string): string {
  return path.normalize(absPath).toLowerCase();
}

export function splitFilterPath(filterPath: string): string[] {
  if (!filterPath) return [];
  return filterPath.split('\\').filter((s) => s.length > 0);
}
