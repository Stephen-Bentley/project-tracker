import request from 'supertest';
import app from '../app';
import { ProjectService } from '../services/project.service';
import { TaskService } from '../services/task.service';
import { signToken } from '../utils/jwt';
import { createTestUser } from './fixtures';

test('admins can delete and restore a project with its task history', async () => {
  const admin = await createTestUser('Admin', 'delete-admin@test.com', 'admin');
  const member = await createTestUser('Member', 'delete-member@test.com');
  const project = (await ProjectService.createProject(
    'Recoverable',
    '',
    admin,
    false
  ))!;
  await ProjectService.addMember(project._id, member);
  const task = await TaskService.createTask(
    'Keep this task',
    undefined,
    project._id,
    member,
    'done',
    admin,
    { dueDate: '2000-01-01' }
  );
  await TaskService.addComment(task._id, 'Keep this comment', member);

  const otherProject = (await ProjectService.createProject(
    'Still active',
    '',
    member,
    false
  ))!;

  const endpoint = '/api/projects/' + project._id;
  const adminHeader = 'Bearer ' + signToken({ userId: admin, role: 'admin' });
  const memberHeader = 'Bearer ' + signToken({ userId: member, role: 'user' });
  const getDashboard = () =>
    request(app).get('/api/dashboard').set('Authorization', memberHeader);
  const activeDashboard = await getDashboard();
  expect(activeDashboard.status).toBe(200);
  expect(activeDashboard.body.projectOverview).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ projectId: project._id, inReview: 1 }),
    ])
  );
  expect(activeDashboard.body.recentUpdates).toMatchObject([
    { id: task._id, latestUpdate: 'Keep this comment' },
  ]);
  expect(activeDashboard.body.readyForReview).toMatchObject([
    { taskId: task._id },
  ]);
  expect(activeDashboard.body.overdueWork).toMatchObject([
    { taskId: task._id },
  ]);

  expect(
    (await request(app).delete(endpoint).set('Authorization', memberHeader))
      .status
  ).toBe(403);
  expect(
    (await request(app).delete(endpoint).set('Authorization', adminHeader))
      .status
  ).toBe(200);
  expect(
    (await request(app).get(endpoint).set('Authorization', memberHeader)).status
  ).toBe(404);
  expect(
    (
      await request(app)
        .get('/api/projects/deleted')
        .set('Authorization', memberHeader)
    ).status
  ).toBe(403);
  expect(
    (
      await request(app)
        .get('/api/projects/deleted')
        .set('Authorization', adminHeader)
    ).body
  ).toMatchObject([{ _id: project._id }]);
  expect(await ProjectService.getProjectsByMember(member)).toMatchObject([
    { _id: otherProject._id },
  ]);
  const deletedDashboard = await getDashboard();
  expect(deletedDashboard.status).toBe(200);
  expect(deletedDashboard.body).toMatchObject({
    activeWork: [],
    readyForReview: [],
    overdueWork: [],
    recentProject: { id: otherProject._id },
    projectOverview: [{ projectId: otherProject._id, lastTaskUpdate: null }],
    recentUpdates: [],
  });
  await expect(
    TaskService.assertMemberForTask(task._id, member)
  ).rejects.toMatchObject({ status: 404 });

  expect(
    (
      await request(app)
        .post(endpoint + '/restore')
        .set('Authorization', memberHeader)
    ).status
  ).toBe(403);
  const restored = await request(app)
    .post(endpoint + '/restore')
    .set('Authorization', adminHeader);
  expect(restored.status).toBe(200);
  expect(restored.body.members).toEqual(
    expect.arrayContaining([expect.objectContaining({ _id: member })])
  );
  const restoredDashboard = await getDashboard();
  expect(restoredDashboard.status).toBe(200);
  expect(restoredDashboard.body.readyForReview).toMatchObject([
    { taskId: task._id },
  ]);
  expect(restoredDashboard.body.overdueWork).toMatchObject([
    { taskId: task._id },
  ]);
  expect(restoredDashboard.body.projectOverview).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ projectId: project._id, inReview: 1 }),
    ])
  );
  expect(restoredDashboard.body.recentUpdates).toMatchObject([
    { id: task._id, latestUpdate: 'Keep this comment' },
  ]);
  expect((await TaskService.getTask(task._id)).comments).toMatchObject([
    { body: 'Keep this comment' },
  ]);
});
