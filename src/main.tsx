import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './auth/providers/AuthProvider';
import { AuthModalProvider } from './auth/providers/AuthModalProvider';
import { SubscriptionProvider } from './subscriptions/providers/SubscriptionProvider';
import { PublicRoute } from './auth/middleware/PublicRoute';
import { AdminRoute } from './admin/components/AdminRoute';
import { AdminLayout } from './admin/components/AdminLayout';
import { ErrorBoundary } from './admin/components/ErrorBoundary';
import { AdminLoginPage } from './admin/pages/AdminLoginPage';
import { LoginPage } from './auth/pages/LoginPage';
import { RegisterPage } from './auth/pages/RegisterPage';
import { ForgotPasswordPage } from './auth/pages/ForgotPasswordPage';
import { ResetPasswordPage } from './auth/pages/ResetPasswordPage';
import { PricingPage } from './subscriptions/pages/PricingPage';
import { BillingPage } from './subscriptions/pages/BillingPage';
import { DashboardPage } from './admin/pages/DashboardPage';
import { UsersPage } from './admin/pages/UsersPage';
import { UserDetailPage } from './admin/pages/UserDetailPage';
import { PaymentsPage } from './admin/pages/PaymentsPage';
import { RevenuePage } from './admin/pages/RevenuePage';
import { SubscriptionsPage } from './admin/pages/SubscriptionsPage';
import { SubscriptionDetailPage } from './admin/pages/SubscriptionDetailPage';
import { PromptsPage } from './admin/pages/PromptsPage';
import { FilesPage } from './admin/pages/FilesPage';
import { FeatureFlagsPage } from './admin/pages/FeatureFlagsPage';
import { AuditLogsPage } from './admin/pages/AuditLogsPage';
import { SystemHealthPage } from './admin/pages/SystemHealthPage';
import { UsagePage } from './admin/pages/UsagePage';
import { ConversationsPage } from './admin/pages/ConversationsPage';
import { ConversationDetailPage } from './admin/pages/ConversationDetailPage';
import { ThemeProvider } from './theme/ThemeProvider';
import { AppShell } from './shell/AppShell';
import { AgentScreen } from './screens/AgentScreen';
import { ProjectScreen } from './screens/ProjectScreen';
import { ArtifactsScreen } from './screens/ArtifactsScreen';
import { ExploreScreen } from './screens/ExploreScreen';
import { SettingsScreen } from './screens/SettingsScreen';
import { PrivacyScreen } from './screens/PrivacyScreen';
import { ConnectScreen } from './screens/ConnectScreen';
import { MemoryScreen } from './screens/MemoryScreen';
import { HistoryScreen } from './screens/HistoryScreen';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ThemeProvider>
    <BrowserRouter>
      <AuthProvider>
        <AuthModalProvider>
          <SubscriptionProvider>
            <Routes>
              <Route path="/login" element={<PublicRoute><LoginPage /></PublicRoute>} />
              <Route path="/register" element={<PublicRoute><RegisterPage /></PublicRoute>} />
              <Route path="/forgot-password" element={<PublicRoute><ForgotPasswordPage /></PublicRoute>} />
              <Route path="/reset-password" element={<ResetPasswordPage />} />
              <Route path="/pricing" element={<PricingPage />} />
              <Route path="/billing" element={<BillingPage />} />
              <Route element={<AppShell />}>
                <Route index element={<Navigate to="/agent" replace />} />
                <Route path="agent/project" element={<ProjectScreen />} />
                <Route path="agent/:threadId?" element={<AgentScreen />} />
                <Route path="humanize" element={<Navigate to="/agent" replace state={{ mode: 'humanize' }} />} />
                <Route path="artifacts" element={<ArtifactsScreen />} />
                <Route path="explore" element={<ExploreScreen />} />
                <Route path="research" element={<Navigate to="/explore" replace />} />
                <Route path="settings" element={<SettingsScreen />} />
                <Route path="settings/privacy" element={<PrivacyScreen />} />
                <Route path="history" element={<HistoryScreen />} />
                <Route path="companion" element={<Navigate to="/agent" replace />} />
                <Route path="chat" element={<Navigate to="/agent" replace />} />
                <Route path="connect" element={<ConnectScreen />} />
                <Route path="memory" element={<MemoryScreen />} />
              </Route>
              <Route path="/ops/login" element={<AdminLoginPage />} />
              <Route
                path="/ops"
                element={
                  <AdminRoute>
                    <ErrorBoundary>
                      <AdminLayout />
                    </ErrorBoundary>
                  </AdminRoute>
                }
              >
                <Route index element={<Navigate to="/ops/dashboard" replace />} />
                <Route path="dashboard" element={<DashboardPage />} />
                <Route path="users" element={<UsersPage />} />
                <Route path="users/:id" element={<UserDetailPage />} />
                <Route path="payments" element={<PaymentsPage />} />
                <Route path="revenue" element={<RevenuePage />} />
                <Route path="subscriptions" element={<SubscriptionsPage />} />
                <Route path="subscriptions/:id" element={<SubscriptionDetailPage />} />
                <Route path="usage" element={<UsagePage />} />
                <Route path="conversations" element={<ConversationsPage />} />
                <Route path="conversations/:id" element={<ConversationDetailPage />} />
                <Route path="prompts" element={<PromptsPage />} />
                <Route path="files" element={<FilesPage />} />
                <Route path="features" element={<FeatureFlagsPage />} />
                <Route path="audit" element={<AuditLogsPage />} />
                <Route path="health" element={<SystemHealthPage />} />
                <Route path="*" element={<Navigate to="/ops/dashboard" replace />} />
              </Route>
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </SubscriptionProvider>
        </AuthModalProvider>
      </AuthProvider>
    </BrowserRouter>
    </ThemeProvider>
  </StrictMode>
);
