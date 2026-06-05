export const VCXPROJ_TYPE_GUID = '{8BC9CEB8-8B4A-11D0-8D11-00A0C91BC942}';
export const SOLUTION_FOLDER_TYPE_GUID = '{2150E333-8FDC-42A3-9474-1A3956D46DE8}';

export interface ProjectRef {
  guid: string;
  typeGuid: string;
  name: string;
  relativePath: string;
  absolutePath: string;
}

export interface Solution {
  absolutePath: string;
  directory: string;
  projects: ProjectRef[];
}
