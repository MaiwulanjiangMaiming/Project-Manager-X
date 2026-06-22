import { StorageData, Project, DATA_VERSION } from '../types';

export { DATA_VERSION };

type Migration = (data: StorageData) => StorageData;

type PartialProject = Partial<Project> & Pick<Project, 'id'>;

const migrations: Map<number, Migration> = new Map([
  [
    1,
    (data: StorageData): StorageData => {
      for (const project of data.projects as PartialProject[]) {
        if (project.lifecycle === undefined) {
          project.lifecycle = 'active';
        }
      }
      return data;
    },
  ],
  [
    2,
    (data: StorageData): StorageData => {
      for (const project of data.projects as PartialProject[]) {
        if (!Array.isArray(project.tags)) {
          project.tags = [];
        }
        const projectWithMilestones = project as PartialProject & { milestones?: unknown };
        if (!Array.isArray(projectWithMilestones.milestones)) {
          projectWithMilestones.milestones = [];
        }
      }
      return data;
    },
  ],
]);

export function runMigrations(data: StorageData, currentVersion: number): StorageData {
  let result = data;
  for (let v = currentVersion + 1; v <= DATA_VERSION; v++) {
    const migrate = migrations.get(v - 1);
    if (migrate) {
      result = migrate(result);
    }
  }
  return result;
}
