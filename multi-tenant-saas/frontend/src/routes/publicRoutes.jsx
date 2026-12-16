// src/routes/publicRoutes.jsx
import { Route, Outlet, useLocation, Navigate } from "react-router-dom";
import { useAuth } from "../context/authContext";
import LandingPage from "../components/LandingPage";
import MobileWelcome from "../components/MobileWelcome";
import PricingPage from "../components/PricingPage";
import FeaturesPage from "../components/FeaturesPage";
import Login from "../auth/login";
import Register from "../auth/register";
import ForgotPassword from "../auth/ForgotPassword";
import PublicNavbar from "../components/PublicNavbar";
import Footer from "../components/Footer";

export const PublicLayout = () => {
  const location = useLocation();
  const { isAuthenticated, loading } = useAuth();
  if (loading) return null;
  if (isAuthenticated && ["/", "/login", "/register"].includes(location.pathname)) {
    return <Navigate to="/admin2" replace />;
  }
  const isHome = location.pathname === "/";
  const isAuth = location.pathname === "/login" || location.pathname === "/register";
  const layoutClass = isHome
    ? "public-layout public-layout--home"
    : isAuth
      ? "public-layout public-layout--auth"
      : "public-layout";

  return (
    <div className={layoutClass}>
      <PublicNavbar />
      <Outlet />
      <Footer />
    </div>
  );
};

export const publicRoutes = (
  <>
    <Route element={<PublicLayout />}>
      <Route
        path="/"
        element={
          <>
            <LandingPage />
            <MobileWelcome />
          </>
        }
      />
      <Route path="/pricing" element={<PricingPage />} />
      <Route path="/features" element={<FeaturesPage />} />
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />
    </Route>
  </>
);
