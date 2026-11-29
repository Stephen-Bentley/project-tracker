import api from './api';
import { Project } from '../types/projects';

export const getMyProjects = async (): Promise<Project[]> => {
  const res = await api.get<Project[]>('/projects/mine');
  return res.data;
};

export const getAllProjects = async (): Promise<Project[]> => {
  const res = await api.get<Project[]>('/projects');
  return res.data;
};

export const createProject = async (name: string, description?: string) => {
  const res = await api.post<Project>('/projects', { name, description });
  return res.data;
};

export const getProjectById = async (projectId: string): Promise<Project> => {
  const res = await api.get<Project>(`/projects/${projectId}`);
  return res.data;
};

export const addUserToProject = async (projectId: string, userId: string) => {
  await api.post(`/projects/${projectId}/users`, { userId });
};

export const removeUserFromProject = async (
  projectId: string,
  userId: string
) => {
  await api.delete(`/projects/${projectId}/users/${userId}`);
};

export interface DeletedProject {
  _id: string;
  name: string;
  deletedAt: string;
}

export const getDeletedProjects = async (): Promise<DeletedProject[]> => {
  const response = await api.get<DeletedProject[]>('/projects/deleted');
  return response.data;
};

export const deleteProject = async (id: string): Promise<DeletedProject> => {
  const response = await api.delete<DeletedProject>('/projects/' + id);
  return response.data;
};

export const restoreProject = async (id: string): Promise<Project> => {
  const response = await api.post<Project>('/projects/' + id + '/restore');
  return response.data;
};
