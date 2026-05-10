import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { ThemeProvider } from './context/ThemeContext';
import { ScanProvider } from './context/ScanContext';
import { NotificationProvider } from './context/NotificationContext';
import Layout from './components/Layout';
import Dashboard from './pages/Dashboard';
import PolicyManagement from './pages/PolicyManagement';
import UserManagement from './pages/UserManagement';
import ScanConfiguration from './pages/ScanConfiguration';
import ShiftReports from './pages/ShiftReports';
import ShiftReportsHistory from './pages/ShiftReportsHistory';
import Login from './pages/Login';
import DeviceDiscovery from './pages/DeviceDiscovery';
import DeviceDetails from './pages/DeviceDetails';
import Account from './pages/Account';
import ScansHistory from './pages/ScansHistory';
import Settings from './pages/Settings';
import NetworkMap from './pages/NetworkMap';
import AuditLogs from './pages/AuditLogs';
import Toolchain from './pages/Toolchain';

function ProtectedRoute({ children }) {
  const token = localStorage.getItem('token');
  return token ? children : <Navigate to="/login" replace />;
}

function PublicOnlyRoute({ children }) {
  const token = localStorage.getItem('token');
  return token ? <Navigate to="/dashboard" replace /> : children;
}

function AdminOnlyRoute({ children }) {
  const user = JSON.parse(localStorage.getItem('user') || '{}');
  return user.role === 'admin' ? children : <Navigate to="/dashboard" replace />;
}

function EnvironmentReadyRoute({ children }) {
  const location = useLocation();
  const user = JSON.parse(localStorage.getItem('user') || '{}');
  const setupRequired = user.environment_setup_required === true && user.environment_setup_completed !== true;
  const allowedFirstUsePaths = ['/toolchain'];

  if (setupRequired && !allowedFirstUsePaths.includes(location.pathname)) {
    return <Navigate to="/toolchain" replace state={{ firstUseRequired: true }} />;
  }

  return children;
}

function App() {
  return (
    <ThemeProvider>
      <NotificationProvider>
        <ScanProvider>
          <Router>
            <Routes>
              {/* ... routes ... */}
              <Route path="/login" element={
                <PublicOnlyRoute>
                  <Login />
                </PublicOnlyRoute>
              } />

              <Route path="/" element={
                <ProtectedRoute>
                  <EnvironmentReadyRoute>
                    <Layout />
                  </EnvironmentReadyRoute>
                </ProtectedRoute>
              }>
                <Route index element={<Navigate to="/dashboard" replace />} />
                <Route path="dashboard" element={<Dashboard />} />
                <Route path="discovery" element={<DeviceDiscovery />} />
                <Route path="discovery/:id" element={<DeviceDetails />} />
                <Route path="policies" element={
                  <AdminOnlyRoute>
                    <PolicyManagement />
                  </AdminOnlyRoute>
                } />
                <Route path="users" element={
                  <AdminOnlyRoute>
                    <UserManagement />
                  </AdminOnlyRoute>
                } />
                <Route path="scans" element={<ScanConfiguration />} />
                <Route path="scans-history" element={<ScansHistory />} />
                <Route path="reports" element={<ShiftReports />} />
                <Route path="reports-history" element={<ShiftReportsHistory />} />
                <Route path="settings" element={<Settings />} />
                <Route path="network" element={<NetworkMap />} />
                <Route path="logs" element={<AuditLogs />} />
                <Route path="toolchain" element={<Toolchain />} />
                <Route path="account" element={<Account />} />
              </Route>

              <Route path="*" element={<Navigate to="/login" replace />} />
            </Routes>
          </Router>
        </ScanProvider>
      </NotificationProvider>
    </ThemeProvider>
  );
}

export default App;
