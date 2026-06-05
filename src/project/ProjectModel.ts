export const FILE_ITEM_TYPES = new Set([
  'ClCompile',
  'ClInclude',
  'None',
  'Text',
  'Image',
  'ResourceCompile',
  'Midl',
  'CustomBuild',
  'Manifest',
  'Natvis',
  'Xml',
  'Font',
  'Media',
  'CopyFileToFolders',
  'MASM'
]);

export interface ProjectFile {
  absolutePath: string;
  fileName: string;
  filterPath: string | null;
  itemType: string;
}

export interface ProjectData {
  guid: string;
  name: string;
  projectPath: string;
  projectDir: string;
  filters: string[];
  files: ProjectFile[];
  loadedAt: number;
}
