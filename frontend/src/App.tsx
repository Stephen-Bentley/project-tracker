import React, { useEffect, useState } from 'react';
import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
  useLocation,
  useNavigate,
  matchPath,
} from 'react-router-dom';
import { Task } from './types/task';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import Projects from './pages/Projects';
import ProjectBoard from './pages/ProjectBoard';
import TaskDetails from './pages/TaskDetails';
import AdminProjectsPage from './pages/AdminProjects';
import Navigation from './components/Navigation';
import Profile from './pages/Profile';

const Workspace: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const [updatedTask, setUpdatedTask] = useState<Task>();
  const [taskSavePending, setTaskSavePending] = useState(false);
  const [updatedBoard, setUpdatedBoard] = useState<{
    projectId: string;
    tasks: Task[];
  }>();
  const opener = matchPath(
    '/projects/:projectId/task/:taskId',
    location.pathname
  )
    ? location.state?.taskOpener
    : undefined;
  const [darkMode, setDarkMode] = useState(
    () => localStorage.getItem('theme') === 'dark'
  );
  // Grab token and role from localStorage
  const token = localStorage.getItem('token');
  const role = localStorage.getItem('role'); // 'admin' or 'user'
  const isAuthenticated = !!token;

  useEffect(() => {
    document.documentElement.dataset.theme = darkMode ? 'dark' : 'light';
    localStorage.setItem('theme', darkMode ? 'dark' : 'light');
  }, [darkMode]);

  return (
    <>
      {isAuthenticated && <Navigation isAdmin={role === 'admin'} />}
      <Routes location={opener ?? location}>
        {/* Login Page */}
        <Route
          path="/login"
          element={isAuthenticated ? <Navigate to="/" /> : <Login />}
        />

        {/* Dashboard */}
        <Route
          path="/"
          element={
            isAuthenticated ? (
              <Dashboard updatedTask={updatedTask} />
            ) : (
              <Navigate to="/login" />
            )
          }
        />

        {/* User Projects Page */}
        <Route
          path="/projects"
          element={isAuthenticated ? <Projects /> : <Navigate to="/login" />}
        />

        {/* Project Board (tasks, kanban, etc.) */}
        <Route
          path="/projects/:projectId"
          element={
            isAuthenticated ? (
              <ProjectBoard
                updatedTask={updatedTask}
                updatedBoard={updatedBoard}
                taskSavePending={taskSavePending}
              />
            ) : (
              <Navigate to="/login" />
            )
          }
        />

        {/* Individual Task Details */}
        <Route
          path="/projects/:projectId/task/:taskId"
          element={isAuthenticated ? <TaskDetails /> : <Navigate to="/login" />}
        />

        <Route
          path="/profile"
          element={
            isAuthenticated ? (
              <Profile darkMode={darkMode} onThemeChange={setDarkMode} />
            ) : (
              <Navigate to="/login" />
            )
          }
        />

        {/* Admin Projects Page */}
        {role === 'admin' && (
          <Route
            path="/admin/projects"
            element={
              isAuthenticated ? <AdminProjectsPage /> : <Navigate to="/login" />
            }
          />
        )}

        {/* Fallback: redirect unknown routes to dashboard */}
        <Route path="*" element={<Navigate to="/" />} />
      </Routes>
      {isAuthenticated && opener && (
        <Routes>
          <Route
            path="/projects/:projectId/task/:taskId"
            element={
              <TaskDetails
                presentation={opener.pathname === '/' ? 'queue' : 'board'}
                onClose={() => navigate(-1)}
                onBoardSaving={setTaskSavePending}
                boardSavePending={taskSavePending}
                onChange={(task, board) => {
                  setUpdatedTask(task);
                  setUpdatedBoard(board);
                }}
              />
            }
          />
        </Routes>
      )}
    </>
  );
};

export default function App() {
  return (
    <BrowserRouter>
      <Workspace />
    </BrowserRouter>
  );
}
