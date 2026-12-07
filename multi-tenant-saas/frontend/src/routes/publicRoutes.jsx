// src/routes/publicRoutes.jsx
import { Route, Outlet } from "react-router-dom";
import LandingPage from "../components/LandingPage";
import PricingPage from "../components/PricingPage";
import FeaturesPage from "../components/FeaturesPage";
import Login from "../auth/login";
import Register from "../auth/register";
import ForgotPassword from "../auth/ForgotPassword";
import PublicNavbar from "../components/PublicNavbar";
import Footer from "../components/Footer";


export const PublicLayout = () => <><PublicNavbar/><Outlet/><Footer/></>;

export const publicRoutes = (
  <>
    <Route element={<PublicLayout/>}>
      <Route path="/" element={<LandingPage/>}/>
      <Route path="/pricing" element={<PricingPage/>}/>
      <Route path="/features" element={<FeaturesPage/>}/>
      <Route path="/login" element={<Login/>}/>
      <Route path="/register" element={<Register/>}/>
      <Route path="/forgot-password" element={<ForgotPassword/>}/>
    </Route>

  </>
);
