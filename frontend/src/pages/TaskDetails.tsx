import React, { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { getProjectById } from '../api/projects';
import {
  addTaskComment,
  getTasksByProject,
  updateTaskDetails,
  uploadTaskImages,
} from '../api/tasks';
import TaskDetailsModal from '../components/TaskDetailsModal';
import { Project } from '../types/projects';
import { Task } from '../types/task';
import './TaskDetails.css';

interface Props {
  presentation?: 'board' | 'queue';
  onClose?: () => void;
  boardSavePending?: boolean;
  onBoardSaving?: (saving: boolean) => void;
  onChange?: (task: Task, board?: { projectId: string; tasks: Task[] }) => void;
}

const TaskDetails: React.FC<Props> = ({
  presentation,
  onClose,
  onChange,
  onBoardSaving,
  boardSavePending,
}) => {
  const { taskId, projectId } = useParams();
  const [data, setData] = useState<{ task: Task; project: Project }>();
  const [error, setError] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    const previousFocus = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    element.showModal();
    return () => {
      element.close();
      document.body.style.overflow = previousOverflow;
      requestAnimationFrame(() => {
        const replacement =
          presentation === 'board'
            ? (document.getElementById('board-task-' + taskId) ??
              document.getElementById('board-title'))
            : null;
        const target =
          previousFocus instanceof HTMLElement && previousFocus.isConnected
            ? previousFocus
            : replacement;
        target?.focus({ preventScroll: true });
      });
    };
  }, [presentation, taskId]);

  useEffect(() => {
    if (!taskId || !projectId) return;
    let current = true;
    setData(undefined);
    setError(false);
    Promise.all([getTasksByProject(projectId), getProjectById(projectId)])
      .then(([tasks, project]) => {
        if (!current) return;
        const task = tasks.find((item) => item._id === taskId);
        if (task) setData({ task, project });
        else setError(true);
      })
      .catch(() => {
        if (current) setError(true);
      });
    return () => {
      current = false;
    };
  }, [projectId, taskId]);

  const applyTask = async (task: Task, refreshBoard = false) => {
    setData((current) =>
      current?.task._id === task._id ? { ...current, task } : current
    );
    if (refreshBoard && presentation === 'board' && projectId) {
      const tasks = await getTasksByProject(projectId).catch(() => undefined);
      onChange?.(task, tasks ? { projectId, tasks } : undefined);
      return;
    }
    if (presentation !== 'board') onChange?.(task);
  };

  const content = data ? (
    <TaskDetailsModal
      key={data.task._id}
      task={data.task}
      members={data.project.members}
      saveDisabled={presentation === 'board' && boardSavePending}
      onSave={async (...fields) => {
        if (presentation === 'board' && boardSavePending) {
          throw new Error('Another task is being saved');
        }
        if (presentation === 'board') onBoardSaving?.(true);
        try {
          await applyTask(
            await updateTaskDetails(data.task._id, ...fields),
            true
          );
        } finally {
          if (presentation === 'board') onBoardSaving?.(false);
        }
      }}
      onUpload={async (files) =>
        applyTask(await uploadTaskImages(data.task._id, files))
      }
      onComment={async (body) =>
        applyTask(await addTaskComment(data.task._id, body))
      }
    />
  ) : (
    <p role="status">{error ? 'This task is unavailable.' : 'Loading task…'}</p>
  );

  if (presentation) {
    return (
      <dialog
        ref={dialog}
        className={'task-view-dialog task-view-dialog--' + presentation}
        aria-label="Task details"
        onCancel={(event) => {
          event.preventDefault();
          onClose?.();
        }}
      >
        <div className="task-view-nav">
          <button type="button" className="task-cancel" onClick={onClose}>
            {presentation === 'board' ? 'Back to board' : 'Back to dashboard'}
          </button>
        </div>
        {content}
      </dialog>
    );
  }

  return (
    <main className="task-view-page">
      <div className="task-view-nav">
        <Link to={'/projects/' + projectId}>
          Back to {data?.project.name || 'project'}
        </Link>
      </div>
      {content}
    </main>
  );
};

export default TaskDetails;
