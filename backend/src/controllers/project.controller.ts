import { Response } from 'express';
import { AuthRequest } from '../middleware/auth.middleware';
import { ProjectService } from '../services/project.service';
import {
  createProjectSchema,
  addMemberSchema,
  removeMemberSchema,
  updateMembersSchema,
} from '../validators/project.validator';
import { validate } from '../middleware/validate.middleware';

export const createProject = async (req: AuthRequest, res: Response) => {
  const { name, description, addAutomationMember } = req.body;
  const project = await ProjectService.createProject(
    name,
    description,
    req.user!.userId,
    addAutomationMember
  );
  res.status(201).json(project);
};

export const getMyProjects = async (req: AuthRequest, res: Response) => {
  const userId = req.user!.userId;
  const [projects, counts] = await Promise.all([
    ProjectService.getProjectsByMember(userId),
    ProjectService.getProjectReviewCounts(userId),
  ]);
  res.json(
    projects
      .filter((project) => project !== undefined)
      .map((project) => ({
        ...project,
        reviewCount: counts.get(project._id) ?? 0,
      }))
  );
};

export const addUserToProject = async (req: AuthRequest, res: Response) => {
  const projectId = Array.isArray(req.params.projectId)
    ? req.params.projectId[0]
    : req.params.projectId;
  const userId = req.body.userId;
  const result = await ProjectService.addMember(projectId, userId);
  res.json(result);
};

export const removeUserFromProject = async (
  req: AuthRequest,
  res: Response
) => {
  const projectId = Array.isArray(req.params.projectId)
    ? req.params.projectId[0]
    : req.params.projectId;
  const userId = Array.isArray(req.params.userId)
    ? req.params.userId[0]
    : req.params.userId;
  const result = await ProjectService.removeMember(
    projectId,
    userId,
    req.user!.userId
  );
  res.json(result);
};

export const getProjectById = async (req: AuthRequest, res: Response) => {
  const projectId = Array.isArray(req.params.projectId)
    ? req.params.projectId[0]
    : req.params.projectId;
  const project = await ProjectService.getProjectById(
    projectId,
    req.user!.userId
  );
  res.json(project);
};

export const updateProjectMembers = async (req: AuthRequest, res: Response) => {
  const projectId = Array.isArray(req.params.projectId)
    ? req.params.projectId[0]
    : req.params.projectId;
  const { members } = req.body;
  const project = await ProjectService.updateMembers(
    projectId,
    members,
    req.user!.userId
  );
  res.json(project);
};

export const getAllProjects = async (req: AuthRequest, res: Response) => {
  if (req.user!.role !== 'admin') {
    return res.status(403).json({ message: 'Admin access only' });
  }
  const projects = await ProjectService.getAllProjects();
  res.json(projects);
};

export const getDeletedProjects = async (_req: AuthRequest, res: Response) => {
  res.json(await ProjectService.getDeletedProjects());
};

export const deleteProject = async (req: AuthRequest, res: Response) => {
  res.json(await ProjectService.deleteProject(String(req.params.projectId)));
};

export const restoreProject = async (req: AuthRequest, res: Response) => {
  res.json(await ProjectService.restoreProject(String(req.params.projectId)));
};
