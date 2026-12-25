import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { RouteXProvider } from './hooks/useRouteX';
import { AppLayout } from './components/layout/AppLayout';
import { OverviewPage } from './pages/OverviewPage';
import { RoutePlannerPage } from './pages/RoutePlannerPage';
import { VisualizerPage } from './pages/VisualizerPage';
import { PerformanceLabPage } from './pages/PerformanceLabPage';
import { NetworkExplorerPage } from './pages/NetworkExplorerPage';
import { HistoryPage } from './pages/HistoryPage';
import { SettingsPage } from './pages/SettingsPage';

export const App: React.FC = () => (
  <RouteXProvider>
    <BrowserRouter>
      <Routes>
        <Route element={<AppLayout />}>
          <Route index element={<OverviewPage />} />
          <Route path="planner" element={<RoutePlannerPage />} />
          <Route path="visualizer" element={<VisualizerPage />} />
          <Route path="performance" element={<PerformanceLabPage />} />
          <Route path="network" element={<NetworkExplorerPage />} />
          <Route path="history" element={<HistoryPage />} />
          <Route path="settings" element={<SettingsPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </BrowserRouter>
  </RouteXProvider>
);

export default App;
