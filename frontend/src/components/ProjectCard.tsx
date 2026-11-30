import React from 'react';
import { Link } from 'react-router-dom';
import { Project } from '../types/projects';

interface Props {
  project: Project;
}

const ProjectCard: React.FC<Props> = ({ project }) => {
  return (
    <Link className="project-card" to={`/projects/${project._id}`}>
      <h3>{project.name}</h3>
      {project.description && <p>{project.description}</p>}
      <small>
        {project.members.length} members, {project.reviewCount ?? 0} in review
      </small>
    </Link>
  );
};

export default ProjectCard;
