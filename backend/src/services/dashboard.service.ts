import { pool } from '../config/db';
import { ProjectService } from './project.service';
import { TaskService, TaskStatus } from './task.service';

const terminal: TaskStatus[] = ['completed'];
const active: TaskStatus[] = ['todo', 'in_progress', 'code_review'];
const labels: Record<TaskStatus, string> = {
  todo: 'To do',
  in_progress: 'In progress',
  code_review: 'Code review',
  completed: 'Completed',
  done: 'Code review',
};

export class DashboardService {
  static async getDashboard(
    userId: string,
    today = new Date().toISOString().slice(0, 10)
  ) {
    const projects = await ProjectService.getProjectsByMember(userId);
    const names = new Map(
      projects
        .filter(Boolean)
        .map((project: any) => [project!._id, project!.name])
    );
    const ids = [...names.keys()];
    if (!ids.length)
      return {
        summary: { waitingOnMe: 0, blocked: 0, inReview: 0, repliesNeeded: 0 },
        activeWork: [],
        readyForReview: [],
        recentProject: null,
        todaysFocus: [],
        watchList: [],
        overdueWork: [],
        recentUpdates: [],
        generatedAt: new Date().toISOString(),
      };
    const [rows, overdue, review, recentProject] = await Promise.all([
      pool.query(
        `SELECT t.id FROM tasks t JOIN projects p ON p.id = t.project_id
          WHERE p.deleted_at IS NULL AND t.project_id = ANY($1::varchar[]) AND t.assigned_to = $2
          ORDER BY t.updated_at DESC`,
        [ids, userId]
      ),
      pool.query<{
        id: string;
        title: string;
        project_id: string;
        due_date: string;
      }>(
        `SELECT t.id, t.title, t.project_id, to_char(t.due_date, 'YYYY-MM-DD') AS due_date
         FROM tasks t JOIN projects p ON p.id = t.project_id WHERE p.deleted_at IS NULL AND t.project_id = ANY($1::varchar[])
           AND t.due_date < $2::date AND t.status <> 'completed'
         ORDER BY t.due_date, t.id`,
        [ids, today]
      ),
      pool.query<{
        id: string;
        title: string;
        project_id: string;
        assignee: string | null;
        updated_at: Date;
      }>(
        `SELECT t.id, t.title, t.project_id, u.name AS assignee, t.updated_at
          FROM tasks t JOIN projects p ON p.id = t.project_id
          LEFT JOIN users u ON u.id = t.assigned_to
          WHERE p.deleted_at IS NULL AND t.project_id = ANY($1::varchar[]) AND t.status IN ('code_review', 'done')
          ORDER BY t.updated_at DESC, t.id`,
        [ids]
      ),
      pool.query<{ id: string; name: string }>(
        `SELECT p.id, p.name FROM projects p LEFT JOIN tasks t ON p.id = t.project_id
          WHERE p.deleted_at IS NULL AND p.id = ANY($1::varchar[]) GROUP BY p.id
          ORDER BY GREATEST(p.updated_at, MAX(t.updated_at)) DESC, p.id LIMIT 1`,
        [ids]
      ),
    ]);
    const hydrated = await Promise.all(
      rows.rows.map(async (row) => {
        try {
          return await TaskService.getTask(row.id);
        } catch (error) {
          if ((error as { status?: number }).status !== 404) throw error;
          return undefined;
        }
      })
    );
    const tasks = hydrated
      .filter((task) => task !== undefined)
      .filter((task) => !terminal.includes(task.status as TaskStatus))
      .map((task) => {
        const latestComment = task.comments[task.comments.length - 1];
        const latestActivity = task.activities[task.activities.length - 1];
        const latest: any =
          !latestActivity ||
          (latestComment &&
            new Date(latestComment.createdAt) >=
              new Date(latestActivity.createdAt))
            ? latestComment
            : latestActivity;
        const text = latest?.body || latest?.message;
        const repliesNeeded = Boolean(
          latestComment && latestComment.author?._id !== userId
        );
        const blocked = Boolean(text?.toLowerCase().includes('blocked'));
        const status = task.status === 'done' ? 'code_review' : task.status;
        const inReview = status === 'code_review';
        return {
          id: task._id,
          taskId: task._id,
          projectId: task.project,
          projectName: names.get(task.project) || '',
          title: task.title,
          status,
          updatedAt: new Date(task.updatedAt).toISOString(),
          latestUpdate: text,
          latestUpdateAt: latest?.createdAt,
          latestUpdateAuthor: (latest?.author || latest?.actor)?.name,
          waitingOnMe:
            active.includes(status as TaskStatus) &&
            (status === 'todo' || repliesNeeded || inReview || blocked),
          blocked,
          inReview,
          repliesNeeded,
          hasComments: Boolean(task.comments.length),
        };
      });
    const waitingOnMe = tasks.filter((t) => t.waitingOnMe),
      blocked = tasks.filter((t) => t.blocked),
      inReview = tasks.filter((t) => t.inReview),
      repliesNeeded = tasks.filter((t) => t.repliesNeeded);
    const focus = [...tasks].sort(
      (a, b) =>
        Number(b.blocked) - Number(a.blocked) ||
        Number(b.repliesNeeded) - Number(a.repliesNeeded) ||
        Number(b.inReview) - Number(a.inReview) ||
        b.updatedAt.localeCompare(a.updatedAt)
    );
    return {
      summary: {
        waitingOnMe: waitingOnMe.length,
        blocked: blocked.length,
        inReview: inReview.length,
        repliesNeeded: repliesNeeded.length,
      },
      activeWork: tasks,
      readyForReview: review.rows.map((task) => ({
        taskId: task.id,
        projectId: task.project_id,
        projectName: names.get(task.project_id) || '',
        title: task.title,
        assignee: task.assignee,
        updatedAt: new Date(task.updated_at).toISOString(),
      })),
      recentProject: recentProject.rows[0] ?? null,
      overdueWork: overdue.rows.map((task) => ({
        taskId: task.id,
        projectId: task.project_id,
        projectName: names.get(task.project_id) || '',
        title: task.title,
        dueDate: task.due_date,
      })),
      todaysFocus: focus.slice(0, 3).map((t) => ({
        taskId: t.id,
        projectId: t.projectId,
        label: t.blocked
          ? 'Unblock this task'
          : t.repliesNeeded
            ? 'Reply to the latest update'
            : t.inReview
              ? 'Move the review forward'
              : 'Keep active work moving',
        title: t.title,
        detail: `${t.projectName} · ${labels[t.status as TaskStatus]}`,
      })),
      watchList: tasks
        .filter((t) => t.blocked || t.repliesNeeded || t.hasComments)
        .slice(0, 4)
        .map((t) => ({
          taskId: t.id,
          projectId: t.projectId,
          title: t.title,
          reason: t.blocked
            ? 'Blocked signal found in recent activity.'
            : t.repliesNeeded
              ? 'The latest comment may need your response.'
              : 'This task has recent discussion.',
          severity: (t.blocked || t.repliesNeeded ? 'high' : 'medium') as
            'high' | 'medium',
        })),
      recentUpdates: tasks.slice(0, 6),
      generatedAt: new Date().toISOString(),
    };
  }
}
