import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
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
                  <Layout />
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