import { Navigate, Route, Routes } from 'react-router-dom';
import { ROLE_HOME, useAuth } from './auth.jsx';
import Layout from './components/Layout.jsx';
import Login from './pages/Login.jsx';
import Signup from './pages/Signup.jsx';
import Restaurants from './pages/customer/Restaurants.jsx';
import RestaurantDetail from './pages/customer/RestaurantDetail.jsx';
import Orders from './pages/customer/Orders.jsx';
import OrderDetail from './pages/customer/OrderDetail.jsx';
import Addresses from './pages/customer/Addresses.jsx';
import OwnerRestaurants from './pages/owner/OwnerRestaurants.jsx';
import OwnerOrders from './pages/owner/OwnerOrders.jsx';
import OwnerSettlements from './pages/owner/OwnerSettlements.jsx';
import RiderDeliveries from './pages/rider/RiderDeliveries.jsx';
import RiderSettlements from './pages/rider/RiderSettlements.jsx';
import AdminPricing from './pages/admin/AdminPricing.jsx';
import AdminGuarantees from './pages/admin/AdminGuarantees.jsx';
import AdminSettlements from './pages/admin/AdminSettlements.jsx';

function RequireRole({ role, children }) {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  if (user.role !== role) return <Navigate to={ROLE_HOME[user.role]} replace />;
  return children;
}

function Home() {
  const { user } = useAuth();
  if (user && user.role !== 'customer') return <Navigate to={ROLE_HOME[user.role]} replace />;
  return <Restaurants />;
}

export default function App() {
  const c = (el) => <RequireRole role="customer">{el}</RequireRole>;
  const o = (el) => <RequireRole role="owner">{el}</RequireRole>;
  const r = (el) => <RequireRole role="rider">{el}</RequireRole>;
  const a = (el) => <RequireRole role="admin">{el}</RequireRole>;
  return (
    <Layout>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/signup" element={<Signup />} />
        <Route path="/" element={<Home />} />
        <Route path="/restaurants/:id" element={<RestaurantDetail />} />
        <Route path="/orders" element={c(<Orders />)} />
        <Route path="/orders/:id" element={c(<OrderDetail />)} />
        <Route path="/addresses" element={c(<Addresses />)} />
        <Route path="/owner/restaurants" element={o(<OwnerRestaurants />)} />
        <Route path="/owner/orders" element={o(<OwnerOrders />)} />
        <Route path="/owner/settlements" element={o(<OwnerSettlements />)} />
        <Route path="/rider" element={r(<RiderDeliveries />)} />
        <Route path="/rider/settlements" element={r(<RiderSettlements />)} />
        <Route path="/admin/pricing" element={a(<AdminPricing />)} />
        <Route path="/admin/guarantees" element={a(<AdminGuarantees />)} />
        <Route path="/admin/settlements" element={a(<AdminSettlements />)} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Layout>
  );
}
