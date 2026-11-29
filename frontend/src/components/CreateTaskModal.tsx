import React, { FormEvent, useEffect, useRef, useState } from 'react';
import { User } from '../types';
import { TaskSchedule } from '../types/task';
import TaskScheduleFields from './TaskScheduleFields';

interface Props {
  members: User[];
  lane: string;
  onClose: () => void;
  onCreate: (
    title: string,
    description: string,
    assignedTo: string,
    schedule: TaskSchedule
  ) => Promise<void>;
}

const CreateTaskModal: React.FC<Props> = ({
  members,
  lane,
  onClose,
  onCreate,
}) => {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [assignedTo, setAssignedTo] = useState('');
  const [schedule, setSchedule] = useState<TaskSchedule>({});
  const [creating, setCreating] = useState(false);
  const [message, setMessage] = useState('');
  const dialog = useRef<HTMLDialogElement>(null);
  const titleField = useRef<HTMLInputElement>(null);
  const submitting = useRef(false);

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    titleField.current?.focus();
    return () => element?.close();
  }, []);

  const close = () => {
    dialog.current?.close();
    onClose();
  };

  const create = async (event: FormEvent) => {
    event.preventDefault();
    if (submitting.current) return;

    if (!title.trim()) {
      setMessage('Title is required.');
      return;
    }

    setMessage('');
    submitting.current = true;
    setCreating(true);

    try {
      await onCreate(title.trim(), description.trim(), assignedTo, schedule);
      close();
    } catch (error: any) {
      setMessage(error.response?.data?.message || 'Unable to create the task.');
    } finally {
      submitting.current = false;
      setCreating(false);
    }
  };

  return (
    <dialog
      className="task-modal create-task-dialog"
      ref={dialog}
      aria-labelledby="create-task-modal-title"
      onCancel={(event) => {
        event.preventDefault();
        if (!submitting.current) close();
      }}
    >
      <div className="task-modal-header">
        <div>
          <p>{lane}</p>
          <h2 id="create-task-modal-title">Create task</h2>
        </div>

        <button
          type="button"
          className="task-modal-close"
          onClick={close}
          disabled={creating}
          aria-label="Close create task modal"
        >
          ×
        </button>
      </div>

      <form className="task-details-form" onSubmit={create}>
        <label>
          Task title
          <input
            ref={titleField}
            required
            disabled={creating}
            value={title}
            placeholder="Task title"
            onChange={(event) => setTitle(event.target.value)}
          />
        </label>

        <details className="task-create-options">
          <summary>Optional details</summary>
          <div className="task-details-form">
            <label>
              Description
              <textarea
                value={description}
                placeholder="Description optional"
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

            <TaskScheduleFields value={schedule} onChange={setSchedule} />
          </div>
        </details>

        {message && (
          <p className="task-modal-message" role="alert">
            {message}
          </p>
        )}

        <div className="task-modal-actions">
          <button
            type="button"
            className="task-cancel"
            onClick={close}
            disabled={creating}
          >
            Cancel
          </button>

          <button type="submit" className="task-save" disabled={creating}>
            {creating ? 'Creating...' : 'Create task'}
          </button>
        </div>
      </form>
    </dialog>
  );
};

export default CreateTaskModal;
