import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Dashboard from './Dashboard';
import { getDashboard } from '../api/dashboard';
import { DashboardData } from '../types/dashboard';

vi.mock('../api/dashboard', () => ({
  getDashboard: vi.fn(),
}));

const dashboardData: DashboardData = {
  summary: { waitingOnMe: 1, blocked: 0, inReview: 1, repliesNeeded: 1 },
  activeWork: [
    {
      id: 'task-1',
      projectId: 'project-1',
      projectName: 'Payments',
      title: 'Reply to review feedback',
      status: 'code_review',
      updatedAt: new Date().toISOString(),
      latestUpdate: 'Can you check this?',
      latestUpdateAuthor: 'Alex',
      waitingOnMe: true,
      blocked: false,
      inReview: true,
      repliesNeeded: true,
      hasComments: true,
    },
  ],
  todaysFocus: [],
  watchList: [],
  recentUpdates: [],
  generatedAt: new Date().toISOString(),
};

test('shows personal work and filters the task queue', async () => {
  vi.mocked(getDashboard).mockResolvedValue(dashboardData);

  render(
    <MemoryRouter>
      <Dashboard />
    </MemoryRouter>
  );

  expect(
    await screen.findByText('Reply to review feedback')
  ).toBeInTheDocument();
  expect(screen.getAllByText('Waiting on me')[0]).toBeInTheDocument();
  expect(screen.getByText('Payments')).toBeInTheDocument();

  fireEvent.change(screen.getByPlaceholderText('Search your tasks'), {
    target: { value: 'does not exist' },
  });

  await waitFor(() => {
    expect(
      screen.getByText('No active tasks match this view.')
    ).toBeInTheDocument();
  });
});

test('surfaces overdue tickets contributed by the project queue', async () => {
  vi.mocked(getDashboard).mockResolvedValue({
    ...dashboardData,
    overdueWork: [
      {
        taskId: 'overdue-1',
        projectId: 'project-1',
        projectName: 'Payments',
        title: 'Check expired invoice',
        dueDate: '2026-01-15',
      },
    ],
  });
  render(
    <MemoryRouter>
      <Dashboard />
    </MemoryRouter>
  );
  expect(
    await screen.findByRole('heading', { name: 'Overdue work' })
  ).toBeInTheDocument();
  expect(
    screen.getByRole('button', { name: /Check expired invoice/ })
  ).toBeInTheDocument();
});

test('shows unassigned work when Ready for review is selected', async () => {
  vi.mocked(getDashboard).mockResolvedValue({
    ...dashboardData,
    activeWork: [],
    readyForReview: [
      {
        taskId: 'review-1',
        projectId: 'project-1',
        projectName: 'Payments',
        title: 'Review handoff',
        assignee: null,
        updatedAt: new Date().toISOString(),
      },
    ],
  });
  render(
    <MemoryRouter>
      <Dashboard />
    </MemoryRouter>
  );
  fireEvent.click(
    await screen.findByRole('button', { name: /Ready for review/ })
  );
  expect(
    screen.getByRole('button', { name: /Payments.*Review handoff.*Unassigned/ })
  ).toBeInTheDocument();
});

test('shows links for project overview and recent activity when my queue is empty', async () => {
  const task = dashboardData.activeWork[0];
  vi.mocked(getDashboard).mockResolvedValue({
    ...dashboardData,
    activeWork: [],
    projectOverview: [
      {
        projectId: 'project-1',
        projectName: 'Payments',
        todo: 1,
        inProgress: 0,
        inReview: 1,
        lastTaskUpdate: null,
      },
    ],
    recentUpdates: [task],
  });
  render(
    <MemoryRouter>
      <Dashboard />
    </MemoryRouter>
  );
  const project = await screen.findByRole('link', {
    name: /Payments.*No task activity/,
  });
  expect(project).toHaveAttribute('href', '/projects/project-1');
  expect(
    screen.getByRole('button', { name: /Can you check this/ })
  ).toBeInTheDocument();
});
