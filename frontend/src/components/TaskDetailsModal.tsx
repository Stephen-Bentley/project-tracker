import React, { FormEvent, useEffect, useRef, useState } from 'react';
import {
  Task,
  TaskSchedule,
  TaskStatus,
  changedTaskSchedule,
} from '../types/task';
import { User } from '../types';
import SecureImage from './SecureImage';
import TaskScheduleFields from './TaskScheduleFields';
import '../pages/ProjectBoard.css';

interface Props {
  task: Task;
  saveDisabled?: boolean;
  members: User[];
  onClose?: () => void;
  onSave: (
    title: string,
    description: string,
    assignedTo: string,
    status: TaskStatus,
    schedule: TaskSchedule
  ) => Promise<void>;
  onUpload: (files: File[]) => Promise<void>;
  onComment: (body: string) => Promise<void>;
}

const TaskDetailsModal: React.FC<Props> = ({
  task,
  saveDisabled,
  members,
  onClose,
  onSave,
  onUpload,
  onComment,
}) => {
  const [title, setTitle] = useState(task.title);
  const [description, setDescription] = useState(task.description || '');
  const taskAssignee =
    typeof task.assignedTo === 'object'
      ? task.assignedTo?._id || ''
      : task.assignedTo || '';
  const [assignedTo, setAssignedTo] = useState(taskAssignee);
  const [status, setStatus] = useState<TaskStatus>(task.status);
  const [schedule, setSchedule] = useState<TaskSchedule>({
    priority: task.priority,
    dueDate: task.dueDate,
  });
  const writing = useRef(false);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [message, setMessage] = useState('');
  const [commentBody, setCommentBody] = useState('');
  const [commenting, setCommenting] = useState(false);
  const busy = saving || uploading || commenting;

  useEffect(() => {
    setTitle(task.title);
    setDescription(task.description || '');
    setAssignedTo(taskAssignee);
    setStatus(task.status === 'done' ? 'code_review' : task.status);
    setSchedule({ priority: task.priority, dueDate: task.dueDate });
  }, [
    task.title,
    task.description,
    taskAssignee,
    task.status,
    task.priority,
    task.dueDate,
  ]);

  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (writing.current || saveDisabled) return;
    writing.current = true;
    setMessage('');
    setSaving(true);
    try {
      await onSave(
        title,
        description,
        assignedTo,
        status,
        changedTaskSchedule(schedule, task)
      );
      setMessage('Task saved.');
    } catch (error: any) {
      setMessage(error.response?.data?.message || 'Unable to save the task.');
    } finally {
      writing.current = false;
      setSaving(false);
    }
  };

  const upload = async (files: FileList | null) => {
    if (!files?.length || writing.current) return;
    writing.current = true;
    setMessage('');
    setUploading(true);
    try {
      await onUpload(Array.from(files));
      setMessage('Image uploaded.');
    } catch (error: any) {
      setMessage(error.response?.data?.message || 'Unable to upload image.');
    } finally {
      writing.current = false;
      setUploading(false);
    }
  };

  const addComment = async () => {
    if (!commentBody.trim() || writing.current) return;
    writing.current = true;
    setMessage('');
    setCommenting(true);
    try {
      await onComment(commentBody.trim());
      setCommentBody('');
      setMessage('Comment added.');
    } catch (error: any) {
      setMessage(error.response?.data?.message || 'Unable to add comment.');
    } finally {
      writing.current = false;
      setCommenting(false);
    }
  };

  const displayName = (value: User | string) =>
    typeof value === 'object' ? value.name : 'Unknown user';

  const formatDate = (value: string) =>
    new Date(value).toLocaleString([], {
      dateStyle: 'medium',
      timeStyle: 'short',
    });

  const renderComment = (text: string) =>
    text
      .split(/(https?:\/\/[^\s<>"']+[^\s<>"'.,;!?)\]])/gi)
      .map((part, index) =>
        index % 2 === 0 ? (
          part
        ) : (
          <a key={index} href={part} target="_blank" rel="noreferrer">
            {part}
          </a>
        )
      );

  const imageSlotsRemaining = 3 - (task.images?.length || 0);

  return (
    <section className="task-view-content" aria-label="Task">
      <h1>{task.title}</h1>
      {task.description && (
        <p className="task-view-description">{task.description}</p>
      )}
      <form className="task-details-form" onSubmit={save}>
        <label>
          Heading
          <input
            required
            value={title}
            onChange={(event) => setTitle(event.target.value)}
          />
        </label>
        <label>
          Edit description
          <textarea
            value={description}
            onChange={(event) => setDescription(event.target.value)}
          />
        </label>
        <label>
          Assignee
          <select
            value={assignedTo}
            onChange={(event) => setAssignedTo(event.target.value)}
          >
            <option value="">Unassigned</option>
            {members.map((member) => (
              <option key={member._id} value={member._id}>
                {member.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Status
          <select
            value={status}
            onChange={(event) => setStatus(event.target.value as TaskStatus)}
          >
            <option value="todo">To do</option>
            <option value="in_progress">In progress</option>
            <option value="code_review">Code review</option>
            <option value="completed">Completed</option>
          </select>
        </label>

        <TaskScheduleFields value={schedule} onChange={setSchedule} />

        <section
          className="task-history-section"
          aria-label="Comments and activity"
        >
          <div className="task-images-heading">
            <strong>Comments</strong>
            <span>{task.comments?.length || 0}</span>
          </div>
          <div className="task-comments-list">
            {task.comments?.length ? (
              task.comments.map((comment) => (
                <article className="task-comment" key={comment._id}>
                  <div className="task-history-meta">
                    <strong>{displayName(comment.author)}</strong>
                    <time dateTime={comment.createdAt}>
                      {formatDate(comment.createdAt)}
                    </time>
                  </div>
                  <p>{renderComment(comment.body)}</p>
                </article>
              ))
            ) : (
              <p className="task-history-empty">No comments yet.</p>
            )}
          </div>
          <div className="task-comment-form">
            <textarea
              aria-label="Add a comment"
              placeholder="Write a comment..."
              maxLength={2000}
              value={commentBody}
              onChange={(event) => setCommentBody(event.target.value)}
            />
            <button
              type="button"
              className="task-save"
              disabled={busy || !commentBody.trim()}
              onClick={() => void addComment()}
            >
              {commenting ? 'Adding...' : 'Add comment'}
            </button>
          </div>
        </section>
        <div className="task-images-section">
          <div className="task-images-heading">
            <strong>Images</strong>
            <span>{task.images?.length || 0}/3</span>
          </div>
          {task.images?.length > 0 && (
            <div className="task-image-grid">
              {task.images.map((image) => {
                return (
                  <SecureImage
                    key={image._id}
                    apiPath={'/tasks/' + task._id + '/images/' + image._id}
                    alt={image.filename}
                    openable
                  />
                );
              })}
            </div>
          )}
          {imageSlotsRemaining > 0 && (
            <label className="task-upload-control">
              <span>{uploading ? 'Uploading...' : 'Add images'}</span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                multiple
                disabled={busy}
                onChange={(event) => {
                  upload(event.target.files);
                  event.currentTarget.value = '';
                }}
              />
            </label>
          )}
          <small>JPG, PNG, WebP, or GIF — up to 3 MB each.</small>
        </div>
        <section className="task-history-section" aria-label="Activity history">
          <div className="task-images-heading">
            <strong>Activity history</strong>
            <span>{task.activities?.length || 0}</span>
          </div>
          <div className="task-activity-list">
            {task.activities?.length ? (
              [...task.activities].reverse().map((activity) => (
                <div className="task-activity" key={activity._id}>
                  <span className="task-activity-dot" aria-hidden="true" />
                  <div>
                    <p>{activity.message}</p>
                    <small>
                      {displayName(activity.actor)} ·{' '}
                      {formatDate(activity.createdAt)}
                    </small>
                  </div>
                </div>
              ))
            ) : (
              <p className="task-history-empty">No activity yet.</p>
            )}
          </div>
        </section>
        {message && (
          <p className="task-modal-message" role="status">
            {message}
          </p>
        )}
        <div className="task-modal-actions">
          {onClose && (
            <button type="button" className="task-cancel" onClick={onClose}>
              Close
            </button>
          )}
          <button className="task-save" disabled={busy || saveDisabled}>
            {saving ? 'Saving...' : 'Save changes'}
          </button>
        </div>
      </form>
    </section>
  );
};

export default TaskDetailsModal;
