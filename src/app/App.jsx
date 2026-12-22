import React, { Suspense, lazy } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { ThemeProvider } from '../ui/ThemeContext';
import { ScanProvider } from '../features/scans/ScanContext';
import { NotificationProvider } from './NotificationContext';
import { ToastProvider } from '../ui/ToastContext';
import Layout from './Layout';
import { PageSkeleton } from '../ui/Skeleton';
import { canAccessFeature } from '../../shared/rbac.js';

const Dashboard = lazy(() => import('../features/overview/Dashboard'));
const PolicyManagement = lazy(() => import('../features/policies/PolicyManagement'));
const UserManagement = lazy(() => import('../features/people/UserManagement'));
const ScanConfiguration = lazy(() => import('../features/scans/ScanConfiguration'));
const ShiftReports = lazy(() => import('../features/reports/ShiftReports'));
const ShiftReportsHistory = lazy(() => import('../features/reports/ShiftReportsHistory'));
const Landing = lazy(() => import('../features/landing/Landing'));
const Legal = lazy(() => import('../features/landing/Legal'));
const NotFound = lazy(() => import('../features/landing/NotFound'));
const Login = lazy(() => import('../features/auth/Login'));
const DeviceDiscovery = lazy(() => import('../features/devices/DeviceDiscovery'));
const DeviceDetails = lazy(() => import('../features/devices/DeviceDetails'));
const Account = lazy(() => import('../features/settings/Account'));
const ScansHistory = lazy(() => import('../features/scans/ScansHistory'));
const Settings = lazy(() => import('../features/settings/Settings'));
const AuditLogs = lazy(() => import('../features/activity/AuditLogs'));
const Toolchain = lazy(() => import('../features/tools/Toolchain'));
const ActivityCenter = lazy(() => import('../features/activity/ActivityCenter'));
const FindingsCenter = lazy(() => import('../features/findings/FindingsCenter'));

const RouteFallback = () => (
  <PageSkeleton rows={4} />
);

const LazyPage = ({ children }) => (
  <Suspense fallback={<RouteFallback />}>
    {children}
  </Suspense>
);

// No app skeleton here: it would flash a dashboard at visitors.
const PublicPage = ({ children }) => <Suspense fallback={null}>{children}</Suspense>;

function ProtectedRoute({ children }) {
  const token = localStorage.getItem('token');
  return token ? children : <Navigate to="/login" replace />;
}

function PublicOnlyRoute({ children }) {
  const token = localStorage.getItem('token');
  return token ? <Navigate to="/dashboard" replace /> : children;
}

function FeatureRoute({ feature, children }) {
  const user = JSON.parse(localStorage.getItem('user') || '{}');
  if (feature === 'toolchain' && user.environment_setup_required === true && user.environment_setup_completed !== true) {
    return children;
  }
  return canAccessFeature(user, feature) ? children : <Navigate to="/dashboard" replace />;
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
        <ToastProvider>
          <ScanProvider>
            <Router>
              <Routes>
                <Route path="/" element={<PublicOnlyRoute><PublicPage><Landing /></PublicPage></PublicOnlyRoute>} />
                <Route path="/privacy" element={<PublicPage><Legal page="privacy" /></PublicPage>} />
                <Route path="/terms" element={<PublicPage><Legal page="terms" /></PublicPage>} />
                <Route path="/login" element={
                  <PublicOnlyRoute>
                    <LazyPage>
                      <Login />
                    </LazyPage>
                  </PublicOnlyRoute>
                } />

                <Route element={
                  <ProtectedRoute>
                    <EnvironmentReadyRoute>
                      <Layout />
                    </EnvironmentReadyRoute>
                  </ProtectedRoute>
                }>
                  <Route path="dashboard" element={<LazyPage><Dashboard /></LazyPage>} />
                  <Route path="discovery" element={<LazyPage><DeviceDiscovery /></LazyPage>} />
                  <Route path="discovery/:id" element={<LazyPage><DeviceDetails /></LazyPage>} />
                  <Route path="policies" element={
                    <FeatureRoute feature="policyView">
                      <LazyPage><PolicyManagement /></LazyPage>
                    </FeatureRoute>
                  } />
                  <Route path="users" element={
                    <FeatureRoute feature="userManagement">
                      <LazyPage><UserManagement /></LazyPage>
                    </FeatureRoute>
                  } />
                  <Route path="scans" element={<LazyPage><ScanConfiguration /></LazyPage>} />
                  <Route path="scans-history" element={<LazyPage><ScansHistory /></LazyPage>} />
                  <Route path="findings" element={<LazyPage><FindingsCenter /></LazyPage>} />
                  <Route path="reports" element={<LazyPage><ShiftReports /></LazyPage>} />
                  <Route path="reports-history" element={<LazyPage><ShiftReportsHistory /></LazyPage>} />
                  <Route path="settings" element={<LazyPage><Settings /></LazyPage>} />
                  <Route path="logs" element={<FeatureRoute feature="auditLogs"><LazyPage><AuditLogs /></LazyPage></FeatureRoute>} />
                  <Route path="activity" element={<FeatureRoute feature="activityCenter"><LazyPage><ActivityCenter /></LazyPage></FeatureRoute>} />
                  <Route path="toolchain" element={<FeatureRoute feature="toolchain"><LazyPage><Toolchain /></LazyPage></FeatureRoute>} />
                  <Route path="account" element={<LazyPage><Account /></LazyPage>} />
                </Route>

                <Route path="*" element={<PublicPage><NotFound /></PublicPage>} />
              </Routes>
            </Router>
          </ScanProvider>
        </ToastProvider>
      </NotificationProvider>
    </ThemeProvider>
  );
}

export default App;
