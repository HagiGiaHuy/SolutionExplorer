import * as fs from 'fs/promises';
import * as path from 'path';
import { ProjectRef, Solution, VCXPROJ_TYPE_GUID } from './SolutionModel';
import { resolveSlnRelative } from '../util/PathUtils';

const PROJECT_LINE = /^Project\("(\{[^}]+\})"\)\s*=\s*"([^"]+)",\s*"([^"]+)",\s*"(\{[^}]+\})"/;

export class SolutionParser {
  static async parseFile(slnPath: string): Promise<Solution> {
    const text = await fs.readFile(slnPath, 'utf8');
    return SolutionParser.parseText(slnPath, text);
  }

  static parseText(slnPath: string, text: string): Solution {
    const absolutePath = path.resolve(slnPath);
    const directory = path.dirname(absolutePath);
    const projects: ProjectRef[] = [];

    const lines = text.split(/\r?\n/);
    for (const line of lines) {
      const m = PROJECT_LINE.exec(line);
      if (!m) continue;
      const [, typeGuid, name, relativePath, guid] = m;
      if (typeGuid.toUpperCase() !== VCXPROJ_TYPE_GUID) continue;
      projects.push({
        guid: guid.toUpperCase(),
        typeGuid: typeGuid.toUpperCase(),
        name,
        relativePath,
        absolutePath: resolveSlnRelative(directory, relativePath)
      });
    }

    projects.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
    return { absolutePath, directory, projects };
  }
}
