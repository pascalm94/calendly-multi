import { createBrowserRouter, Navigate } from "react-router-dom";
import Layout from "../components/Layout";
import Login from "../pages/Login";
import AuthCallback from "../pages/AuthCallback";
import Dashboard from "../pages/Dashboard";
import Calendars from "../pages/Calendars";
import Availability from "../pages/Availability";
import PublicBooking from "../pages/PublicBooking";

export const router = createBrowserRouter([
  {
    path: "/",
    element: <Layout />,
    children: [
      { index: true, element: <Navigate to="/dashboard" replace /> },
      { path: "login", element: <Login /> },
      { path: "auth/callback", element: <AuthCallback /> },
      { path: "dashboard", element: <Dashboard /> },
      { path: "calendars", element: <Calendars /> },
      { path: "availability", element: <Availability /> },
      { path: "book/:username", element: <PublicBooking /> },
    ],
  },
]);
