import * as fs from 'fs';
import * as fsp from 'fs/promises';
import * as path from 'path';
import * as sax from 'sax';
import { FILE_ITEM_TYPES, ProjectFile, ProjectData } from './ProjectModel';
import { resolveProjectRelative } from '../util/PathUtils';

interface RawItem {
  itemType: string;
  include: string;
  filter: string | null;
}

interface ParseResult {
  items: RawItem[];
  filterDeclarations: string[];
}

function streamParse(filePath: string): Promise<ParseResult> {
  return new Promise((resolve, reject) => {
    const items: RawItem[] = [];
    const filterDeclarations: string[] = [];

    let currentItem: RawItem | null = null;
    let captureFilterText = false;
    let filterText = '';
    let elementStack: string[] = [];

    const parser = sax.createStream(true, {
      trim: true,
      xmlns: false,
      position: false
    });

    parser.on('opentag', (node) => {
      const name = node.name;
      elementStack.push(name);

      if (name === 'Filter') {
        if (currentItem) {
          captureFilterText = true;
          filterText = '';
        } else {
          const include = node.attributes['Include'];
          if (typeof include === 'string' && include.length > 0) {
            filterDeclarations.push(include);
          }
        }
        return;
      }

      if (FILE_ITEM_TYPES.has(name) && !currentItem) {
        const include = node.attributes['Include'];
        if (typeof include === 'string' && include.length > 0) {
          currentItem = { itemType: name, include, filter: null };
        }
      }
    });

    parser.on('text', (text) => {
      if (captureFilterText) filterText += text;
    });

    parser.on('cdata', (text) => {
      if (captureFilterText) filterText += text;
    });

    parser.on('closetag', (name) => {
      elementStack.pop();
      if (name === 'Filter' && captureFilterText) {
        captureFilterText = false;
        if (currentItem) {
          currentItem.filter = filterText.trim() || null;
        }
        return;
      }
      if (currentItem && currentItem.itemType === name) {
        items.push(currentItem);
        currentItem = null;
      }
    });

    parser.on('error', (err) => {
      parser.removeAllListeners();
      reject(err);
    });

    parser.on('end', () => {
      resolve({ items, filterDeclarations });
    });

    fs.createReadStream(filePath, { encoding: 'utf8' })
      .on('error', reject)
      .pipe(parser);
  });
}

export class VcxprojParser {
  static async parse(projectPath: string, projectGuid: string, projectName: string): Promise<ProjectData> {
    const projectDir = path.dirname(projectPath);
    const filtersPath = projectPath + '.filters';
    const filtersExist = await fileExists(filtersPath);

    const [vcxResult, filtersResult] = await Promise.all([
      streamParse(projectPath).catch(() => ({ items: [], filterDeclarations: [] }) as ParseResult),
      filtersExist
        ? streamParse(filtersPath).catch(() => ({ items: [], filterDeclarations: [] }) as ParseResult)
        : Promise.resolve<ParseResult>({ items: [], filterDeclarations: [] })
    ]);

    const filterByInclude = new Map<string, string | null>();
    for (const it of filtersResult.items) {
      filterByInclude.set(normalizeIncludeKey(it.include), it.filter);
    }

    const seen = new Set<string>();
    const files: ProjectFile[] = [];
    for (const it of vcxResult.items) {
      const key = normalizeIncludeKey(it.include);
      if (seen.has(key)) continue;
      seen.add(key);
      const filterPath = filterByInclude.get(key) ?? null;
      const absolutePath = resolveProjectRelative(projectDir, it.include);
      files.push({
        absolutePath,
        fileName: path.basename(absolutePath),
        filterPath,
        itemType: it.itemType
      });
    }

    const filterSet = new Set<string>();
    for (const decl of filtersResult.filterDeclarations) {
      addFilterAndAncestors(decl, filterSet);
    }
    for (const f of files) {
      if (f.filterPath) addFilterAndAncestors(f.filterPath, filterSet);
    }

    return {
      guid: projectGuid,
      name: projectName,
      projectPath,
      projectDir,
      filters: Array.from(filterSet).sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' })),
      files,
      loadedAt: Date.now()
    };
  }
}

function addFilterAndAncestors(filterPath: string, into: Set<string>): void {
  const parts = filterPath.split('\\').filter((s) => s.length > 0);
  for (let i = 1; i <= parts.length; i++) {
    into.add(parts.slice(0, i).join('\\'));
  }
}

function normalizeIncludeKey(s: string): string {
  return s.replace(/\//g, '\\').toLowerCase();
}

async function fileExists(p: string): Promise<boolean> {
  try {
    await fsp.access(p);
    return true;
  } catch {
    return false;
  }
}
