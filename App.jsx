import { Suspense, lazy, useEffect, useRef } from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { Provider, useDispatch, useSelector } from 'react-redux';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AnimatePresence } from 'framer-motion';

import { store } from './store/store';
import AppLayout from './components/layout/AppLayout';
import Loader from './components/common/Loader';
import ProtectedRoute from './components/auth/ProtectedRoute';
import { useServiceHours } from './hooks/useServiceHours';
import { syncServiceHours } from './store/slices/routeSlice';
import { setBusPositionsOffline } from './store/slices/trackingSlice';
import { mockBusPositions } from './utils/mockData';
import { useSocket } from './hooks/useSocket';

// Lazy load pages for code splitting
const HomePage = lazy(() => import('./pages/HomePage'));
const MapPage = lazy(() => import('./pages/MapPage'));
const RoutesPage = lazy(() => import('./pages/RoutesPage'));
const RouteDetailPage = lazy(() => import('./pages/RouteDetailPage'));
const TrackerPage = lazy(() => import('./pages/TrackerPage'));
const ProfilePage = lazy(() => import('./pages/ProfilePage'));
const NotificationsPage = lazy(() => import('./pages/NotificationsPage'));
const AdminPage = lazy(() => import('./pages/AdminPage'));
const BusFeePage = lazy(() => import('./pages/BusFeePage'));
const LoginPage = lazy(() => import('./pages/LoginPage'));
const RegisterPage = lazy(() => import('./pages/RegisterPage'));

const queryClient = new QueryClient();

/**
 * ServiceHoursSync
 * Inner component (inside Provider) that reads IST time every 30s
 * and syncs route active-state + bus positions to the Redux store.
 */
function ServiceHoursSync() {
  const dispatch = useDispatch();
  const { isActive } = useServiceHours();
  const prevActiveRef = useRef(null);

  useEffect(() => {
    // Only dispatch when the state actually changes to avoid unnecessary renders
    if (prevActiveRef.current !== isActive) {
      prevActiveRef.current = isActive;

      dispatch(syncServiceHours({ isServiceActive: isActive }));
      dispatch(setBusPositionsOffline({
        isServiceActive: isActive,
        mockPositions: mockBusPositions,
      }));
    }
  }, [isActive, dispatch]);

  return null; // purely logical, no UI
}

/**
 * SocketSync
 * Connects to Socket.io server and subscribes to all routes dynamically.
 */
function SocketSync() {
  const { routes } = useSelector((state) => state.routes);
  const { isConnected, subscribe } = useSocket();

  useEffect(() => {
    if (isConnected && routes && routes.length > 0) {
      routes.forEach((route) => {
        subscribe(route.id);
      });
    }
  }, [isConnected, routes, subscribe]);

  return null;
}

export default function App() {
  return (
    <Provider store={store}>
      <QueryClientProvider client={queryClient}>
        <BrowserRouter>
          {/* Wire real-time service hours into Redux store */}
          <ServiceHoursSync />
          {/* Synchronize live bus coordinates via WebSockets */}
          <SocketSync />

          <AppLayout>
            <AnimatePresence mode="wait">
              <Suspense fallback={<Loader variant="fullpage" />}>
                <Routes>
                  <Route path="/login" element={<LoginPage />} />
                  <Route path="/register" element={<RegisterPage />} />

                  {/* Protected Routes */}
                  <Route path="/" element={<ProtectedRoute><HomePage /></ProtectedRoute>} />
                  <Route path="/map" element={<ProtectedRoute><MapPage /></ProtectedRoute>} />
                  <Route path="/routes" element={<ProtectedRoute><RoutesPage /></ProtectedRoute>} />
                  <Route path="/routes/:id" element={<ProtectedRoute><RouteDetailPage /></ProtectedRoute>} />
                  <Route path="/track" element={<ProtectedRoute><TrackerPage /></ProtectedRoute>} />
                  <Route path="/profile" element={<ProtectedRoute><ProfilePage /></ProtectedRoute>} />
                  <Route path="/notifications" element={<ProtectedRoute><NotificationsPage /></ProtectedRoute>} />
                  <Route path="/admin" element={<ProtectedRoute adminOnly={true}><AdminPage /></ProtectedRoute>} />
                  <Route path="/fee" element={<ProtectedRoute><BusFeePage /></ProtectedRoute>} />
                </Routes>
              </Suspense>
            </AnimatePresence>
          </AppLayout>
        </BrowserRouter>
      </QueryClientProvider>
    </Provider>
  );
}
