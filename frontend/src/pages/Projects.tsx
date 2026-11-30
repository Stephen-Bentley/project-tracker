import React, { FormEvent, useEffect, useState } from 'react';
import { createProject, getMyProjects } from '../api/projects';
import { Project } from '../types/projects';
import ProjectCard from '../components/ProjectCard';
import { useNavigate } from 'react-router-dom';
import './ProjectBoard.css';
import './Projects.css';

const Projects: React.FC = () => {
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();
  const isAdmin = localStorage.getItem('role') === 'admin';
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (saving) return;
    if (!name.trim()) {
      setError('Project name is required.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const project = await createProject(
        name.trim(),
        description.trim() || undefined
      );
      navigate('/projects/' + project._id);
    } catch {
      setError('Could not create the project. Try again.');
    } finally {
      setSaving(false);
    }
  };

  useEffect(() => {
    const loadProjects = async () => {
      try {
        const data = await getMyProjects();
        setProjects(data);
      } catch (err) {
        console.error(err);
        alert('Failed to load projects');
      } finally {
        setLoading(false);
      }
    };

    loadProjects();
  }, []);

  if (loading) return <p style={{ padding: 24 }}>Loading projects...</p>;

  return (
    <main className="projects-page">
      <div className="projects-heading">
        <h1>My Projects</h1>
        {isAdmin && !creating && (
          <button
            className="task-save"
            type="button"
            onClick={() => setCreating(true)}
          >
            New project
          </button>
        )}
      </div>
      {isAdmin && creating && (
        <form
          className="task-details-form projects-create-form"
          onSubmit={submit}
        >
          <h2>New project</h2>
          <label>
            Project name
            <input
              autoFocus
              required
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          </label>
          <label>
            Description (optional)
            <textarea
              value={description}
              onChange={(event) => setDescription(event.target.value)}
            />
          </label>
          {error && <p role="alert">{error}</p>}
          <div className="task-modal-actions">
            <button
              className="task-cancel"
              type="button"
              disabled={saving}
              onClick={() => {
                setCreating(false);
                setError('');
              }}
            >
              Cancel
            </button>
            <button className="task-save" type="submit" disabled={saving}>
              {saving ? 'Creating...' : 'Create project'}
            </button>
          </div>
        </form>
      )}

      {projects.length === 0 && <p>No projects yet.</p>}

      <div className="projects-grid">
        {projects.map((project) => (
          <ProjectCard key={project._id} project={project} />
        ))}
      </div>
    </main>
  );
};

export default Projects;
