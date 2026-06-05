import { ProjectRef } from '../sln/SolutionModel';
import { ProjectData } from './ProjectModel';
import { VcxprojParser } from './VcxprojParser';

export class ProjectLoader {
  private cache = new Map<string, Promise<ProjectData>>();

  async load(ref: ProjectRef): Promise<ProjectData> {
    const existing = this.cache.get(ref.guid);
    if (existing) return existing;
    const promise = VcxprojParser.parse(ref.absolutePath, ref.guid, ref.name).catch((err) => {
      this.cache.delete(ref.guid);
      throw err;
    });
    this.cache.set(ref.guid, promise);
    return promise;
  }

  invalidate(guid: string): void {
    this.cache.delete(guid);
  }

  invalidateAll(): void {
    this.cache.clear();
  }

  isLoaded(guid: string): boolean {
    return this.cache.has(guid);
  }

  /** Returns already-loaded data without triggering load. */
  peek(guid: string): Promise<ProjectData> | undefined {
    return this.cache.get(guid);
  }
}
