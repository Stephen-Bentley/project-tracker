import { pool } from '../config/db';
import { env } from '../config/env';
import {
  domainError,
  getProject,
  isProjectMember,
  newId,
  withActiveProject,
} from './postgres';

export class ProjectService {
  static async createProject(
    name: string,
    description: string,
    userId: string,
    addAutomationMember = true
  ) {
    const id = newId();
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(
        'INSERT INTO projects (id, name, description, created_by, created_at, updated_at) VALUES ($1, $2, $3, $4, NOW(), NOW())',
        [id, name.trim(), description?.trim() || null, userId]
      );
      await client.query(
        'INSERT INTO project_members (project_id, user_id) VALUES ($1, $2)',
        [id, userId]
      );
      if (addAutomationMember) {
        const automationUser = await client.query(
          'SELECT id FROM users WHERE email = $1',
          [env.MCP_AUTOMATION_EMAIL]
        );
        if (automationUser.rows[0] && automationUser.rows[0].id !== userId) {
          await client.query(
            'INSERT INTO project_members (project_id, user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING',
            [id, automationUser.rows[0].id]
          );
        }
      }
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
    return getProject(id);
  }
  static async getProjectsByMember(userId: string) {
    const result = await pool.query(
      `SELECT m.project_id FROM project_members m JOIN projects p ON p.id = m.project_id
        WHERE m.user_id = $1 AND p.deleted_at IS NULL ORDER BY m.project_id`,
      [userId]
    );
    const projects = await Promise.all(
      result.rows.map((row) => getProject(row.project_id))
    );
    return projects.filter((project) => project !== undefined);
  }
  static async getProjectReviewCounts(userId: string) {
    const { rows } = await pool.query(
      `SELECT t.project_id, COUNT(*)::int AS review_count
        FROM tasks t JOIN project_members m ON m.project_id = t.project_id
        JOIN projects p ON p.id = t.project_id AND p.deleted_at IS NULL
        WHERE m.user_id = $1 AND t.status IN ('code_review', 'done')
        GROUP BY t.project_id`,
      [userId]
    );
    return new Map<string, number>(
      rows.map((row) => [row.project_id, row.review_count])
    );
  }
  static async getDeletedProjects() {
    const { rows } = await pool.query<{
      id: string;
      name: string;
      deleted_at: Date;
    }>(
      'SELECT id, name, deleted_at FROM projects WHERE deleted_at IS NOT NULL ORDER BY deleted_at DESC, id'
    );
    return rows.map(({ id, name, deleted_at }) => ({
      _id: id,
      name,
      deletedAt: deleted_at,
    }));
  }

  static async deleteProject(projectId: string) {
    const result = await pool.query(
      'UPDATE projects SET deleted_at = NOW() WHERE id = $1 AND deleted_at IS NULL RETURNING id, name, deleted_at',
      [projectId]
    );
    const project = result.rows[0];
    if (!project) throw domainError('Active project not found', 404);
    return {
      _id: project.id,
      name: project.name,
      deletedAt: project.deleted_at,
    };
  }

  static async restoreProject(projectId: string) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const result = await client.query(
        'UPDATE projects SET deleted_at = NULL WHERE id = $1 AND deleted_at IS NOT NULL',
        [projectId]
      );
      if (!result.rowCount) throw domainError('Deleted project not found', 404);
      const project = await getProject(projectId, client);
      await client.query('COMMIT');
      return project;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  static async addMember(projectId: string, userId: string) {
    return withActiveProject(projectId, async (db) => {
      if (
        !(await db.query('SELECT 1 FROM users WHERE id = $1', [userId]))
          .rowCount
      )
        throw domainError('User not found', 404);
      try {
        await db.query(
          'INSERT INTO project_members (project_id, user_id) VALUES ($1, $2)',
          [projectId, userId]
        );
      } catch (error: any) {
        if (error?.code === '23505')
          throw domainError('User already in project', 409);
        throw error;
      }
      return { message: 'User added to project', projectId, userId };
    });
  }
  static async removeMember(
    projectId: string,
    userId: string,
    _currentUserId: string
  ) {
    return withActiveProject(projectId, async (db) => {
      const project = await getProject(projectId, db);
      if (!project) throw domainError('Project not found', 404);
      if (project.createdBy._id === userId)
        throw domainError('Cannot remove project creator');
      if (
        !(
          await db.query(
            'DELETE FROM project_members WHERE project_id = $1 AND user_id = $2',
            [projectId, userId]
          )
        ).rowCount
      )
        throw domainError('User not in project', 404);
      return { message: 'User removed from project' };
    });
  }
  static async getProjectById(projectId: string, userId: string) {
    const project = await getProject(projectId);
    if (!project) throw domainError('Project not found', 404);
    if (!(await isProjectMember(projectId, userId)))
      throw domainError('Not a project member', 403);
    return project;
  }
  static async updateMembers(
    projectId: string,
    members: string[],
    currentUserId: string
  ) {
    const project = await getProject(projectId);
    if (!project) throw domainError('Project not found', 404);
    if (project.createdBy._id !== currentUserId)
      throw domainError('Only project admin can update members', 403);
    const wanted = [...new Set([...members, project.createdBy._id])];
    if (
      (
        await pool.query('SELECT id FROM users WHERE id = ANY($1::varchar[])', [
          wanted,
        ])
      ).rows.length !== wanted.length
    )
      throw domainError('One or more users were not found');
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const active = await client.query(
        'SELECT id FROM projects WHERE id = $1 AND deleted_at IS NULL FOR NO KEY UPDATE',
        [projectId]
      );
      if (!active.rowCount) throw domainError('Project not found', 404);
      await client.query('DELETE FROM project_members WHERE project_id = $1', [
        projectId,
      ]);
      for (const userId of wanted)
        await client.query(
          'INSERT INTO project_members (project_id, user_id) VALUES ($1, $2)',
          [projectId, userId]
        );
      await client.query(
        'UPDATE projects SET updated_at = NOW() WHERE id = $1',
        [projectId]
      );
      const updated = await getProject(projectId, client);
      await client.query('COMMIT');
      return updated;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }
  static async getAllProjects() {
    const result = await pool.query(
      'SELECT id FROM projects WHERE deleted_at IS NULL ORDER BY created_at DESC'
    );
    const projects = await Promise.all(
      result.rows.map((row) => getProject(row.id))
    );
    return projects.filter((project) => project !== undefined);
  }
}
