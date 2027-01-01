import { Route, Routes } from "react-router";
import GuestRoute from "./components/GuestRoute";
import Layout from "./components/Layout";
import ProtectedRoute from "./components/ProtectedRoute";
import AddVehiclePage from "./pages/AddVehiclePage";
import EstimatesPage from "./pages/EstimatesPage";
import HomePage from "./pages/HomePage";
import LoginPage from "./pages/LoginPage";
import RegisterPage from "./pages/RegisterPage";
import SettingsPage from "./pages/SettingsPage";
import VehiclePage from "./pages/VehiclePage";
import VehiclesPage from "./pages/VehiclesPage";

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route path="/" element={<HomePage />} />
        <Route path="/estimates" element={<EstimatesPage />} />

        {/* Only for logged-out users: a logged-in user is sent on to /vehicles. */}
        <Route element={<GuestRoute />}>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
        </Route>

        {/* Need a login: logged-out users are sent to /login and brought back afterwards. */}
        <Route element={<ProtectedRoute />}>
          <Route path="/vehicles" element={<VehiclesPage />} />
          <Route path="/vehicles/new" element={<AddVehiclePage />} />
          <Route path="/vehicles/:id" element={<VehiclePage />} />
          <Route path="/settings" element={<SettingsPage />} />
        </Route>
      </Route>
    </Routes>
  );
}
