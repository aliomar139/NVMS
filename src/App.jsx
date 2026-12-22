import React, { Suspense, lazy } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { ThemeProvider } from './context/ThemeContext';
import { ScanProvider } from './context/ScanContext';
import { NotificationProvider } from './context/NotificationContext';
import { ToastProvider } from './context/ToastContext';
import Layout from './components/Layout';
import { PageSkeleton } from './components/ui/Skeleton';
const { canAccessFeature } = require('./shared/rbac');

const Dashboard = lazy(() => import('./pages/Dashboard'));
const PolicyManagement = lazy(() => import('./pages/PolicyManagement'));
const UserManagement = lazy(() => import('./pages/UserManagement'));
const ScanConfiguration = lazy(() => import('./pages/ScanConfiguration'));
const ShiftReports = lazy(() => import('./pages/ShiftReports'));
const ShiftReportsHistory = lazy(() => import('./pages/ShiftReportsHistory'));
const Landing = lazy(() => import('./pages/Landing'));
const Legal = lazy(() => import('./pages/Legal'));
const NotFound = lazy(() => import('./pages/NotFound'));
const Login = lazy(() => import('./pages/Login'));
const DeviceDiscovery = lazy(() => import('./pages/DeviceDiscovery'));
const DeviceDetails = lazy(() => import('./pages/DeviceDetails'));
const Account = lazy(() => import('./pages/Account'));
const ScansHistory = lazy(() => import('./pages/ScansHistory'));
const Settings = lazy(() => import('./pages/Settings'));
const AuditLogs = lazy(() => import('./pages/AuditLogs'));
const Toolchain = lazy(() => import('./pages/Toolchain'));
const ActivityCenter = lazy(() => import('./pages/ActivityCenter'));
const FindingsCenter = lazy(() => import('./pages/FindingsCenter'));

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
