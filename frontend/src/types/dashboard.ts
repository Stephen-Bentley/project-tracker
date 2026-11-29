import { TaskStatus } from './task';

export interface DashboardTask {
  id: string;
  projectId: string;
  projectName: string;
  title: string;
  status: TaskStatus;
  updatedAt: string;
  latestUpdate?: string;
  latestUpdateAt?: string;
  latestUpdateAuthor?: string;
  waitingOnMe: boolean;
  blocked: boolean;
  inReview: boolean;
  repliesNeeded: boolean;
  hasComments: boolean;
}

export interface DashboardData {
  summary: {
    waitingOnMe: number;
    blocked: number;
    inReview: number;
    repliesNeeded: number;
  };
  activeWork: DashboardTask[];
  readyForReview?: Array<{
    taskId: string;
    projectId: string;
    projectName: string;
    title: string;
    assignee: string | null;
    updatedAt: string;
  }>;
  recentProject?: { id: string; name: string } | null;
  overdueWork?: Array<{
    taskId: string;
    projectId: string;
    projectName: string;
    title: string;
    dueDate: string;
  }>;
  todaysFocus: Array<{
    taskId: string;
    projectId: string;
    label: string;
    title: string;
    detail: string;
  }>;
  watchList: Array<{
    taskId: string;
    projectId: string;
    title: string;
    reason: string;
    severity: 'high' | 'medium';
  }>;
  projectOverview?: Array<{
    projectId: string;
    projectName: string;
    lastTaskUpdate: string | null;
    todo: number;
    inProgress: number;
    inReview: number;
  }>;
  recentUpdates: Array<
    Pick<
      DashboardTask,
      | 'id'
      | 'projectId'
      | 'projectName'
      | 'title'
      | 'updatedAt'
      | 'latestUpdate'
    >
  >;
  generatedAt: string;
}
