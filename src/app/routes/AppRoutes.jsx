import { lazy, memo, Suspense } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { INDIA_STATES_UTS } from '@/config/locations';

const AboutPage = lazy(() => import('@/features/marketing/pages/AboutPage'));
const AuthPage = lazy(() => import('@/features/auth/pages/AuthPage'));
const ContactPage = lazy(() => import('@/features/marketing/pages/ContactPage'));
const DashboardPage = lazy(() => import('@/features/admin/pages/DashboardPage'));
const HomePage = lazy(() => import('@/features/marketing/pages/HomePage'));
const ListingsPage = lazy(() => import('@/features/properties/pages/ListingsPage'));
const PricingPage = lazy(() => import('@/features/marketing/pages/PricingPage'));
const ProjectReport = lazy(() => import('@/features/marketing/pages/ProjectReport'));
const PropertyDetailPage = lazy(() => import('@/features/properties/pages/PropertyDetailPage'));

function AppRoutes(props) {
  const location = useLocation();
  const dashboardKey = `${props.user?.id || 'guest'}-${props.pricingConfig?.updatedAt || (props.pricingConfig?.plans?.length || 0)}`;

  return (
    <div className="route-container">
      <div className="route-view">
        <Suspense fallback={<main className="container page"><p className="message">Loading page...</p></main>}>
          <Routes location={location}>
            <Route path="/" element={<HomePage {...props} />} />
            <Route
              path="/auth"
              element={props.isAuthenticated ? <Navigate to="/dashboard" replace /> : <AuthPage {...props} />}
            />
            <Route path="/listings" element={<ListingsPage {...props} />} />
            <Route path="/property/:propertyId" element={<PropertyDetailPage {...props} />} />
            <Route path="/about" element={<AboutPage {...props} indiaStates={INDIA_STATES_UTS} />} />
            <Route path="/pricing" element={<PricingPage {...props} />} />
            <Route path="/contact" element={<ContactPage {...props} />} />
            <Route
              path="/dashboard"
              element={props.isAuthenticated ? <DashboardPage key={dashboardKey} {...props} /> : <Navigate to="/" replace />}
            />
            <Route path="/report" element={<ProjectReport />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </div>
    </div>
  );
}

export default memo(AppRoutes);
