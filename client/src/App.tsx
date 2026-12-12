import { lazy, Suspense } from "react";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
const Call = lazy(() => import("@/pages/Call"));
const NotFound = lazy(() => import("@/pages/NotFound"));
import { Route, Switch, Redirect } from "wouter";
import ErrorBoundary from "./components/ErrorBoundary";
import { ThemeProvider } from "./contexts/ThemeContext";
import { useAuth } from "./_core/hooks/useAuth";
import { AffixLoader } from "@/components/AffixLogoMark";
import DevelopedByFooter from "@/components/DevelopedByFooter";
const Home = lazy(() => import("./pages/Home"));
const Stays = lazy(() => import("./pages/Stays"));
const Rides = lazy(() => import("./pages/Rides"));
const Apparel = lazy(() => import("./pages/Apparel"));
const StayDetail = lazy(() => import("./pages/StayDetail"));
const RideDetail = lazy(() => import("./pages/RideDetail"));
const ApparelDetail = lazy(() => import("./pages/ApparelDetail"));
const Cart = lazy(() => import("./pages/Cart"));
const Checkout = lazy(() => import("./pages/Checkout"));
const Dashboard = lazy(() => import("./pages/Dashboard"));
const VendorDashboard = lazy(() => import("./pages/VendorDashboard"));
const HostDashboard = lazy(() => import("./pages/HostDashboard"));
const AdminPanel = lazy(() => import("./pages/AdminPanel"));
const Login = lazy(() => import("./pages/Login"));
const Register = lazy(() => import("./pages/Register"));
const ForgotPassword = lazy(() => import("./pages/ForgotPassword"));
const ResetPassword = lazy(() => import("./pages/ResetPassword"));
const CompleteAccount = lazy(() => import("./pages/CompleteAccount"));
const Invoice = lazy(() => import("./pages/Invoice"));
const Settings = lazy(() => import("./pages/Settings"));
const PaymentReturn = lazy(() => import("./pages/PaymentReturn"));
const OrderTracking = lazy(() => import("./pages/OrderTracking"));
const Referrals = lazy(() => import("./pages/Referrals"));
const Terms = lazy(() => import("./pages/Terms"));
const Privacy = lazy(() => import("./pages/Privacy"));
const Refund = lazy(() => import("./pages/Refund"));
const BookingMessages = lazy(() => import("./pages/BookingMessages"));
const AffixMatchPage = lazy(() => import("./pages/AffixMatchPage"));
const CollectionDetail = lazy(() => import("./pages/CollectionDetail"));

// Route guards — redirect before the target component even mounts
function RequireAuth({
  component: Component,
}: {
  component: React.ComponentType;
}) {
  const { user, loading } = useAuth();
  if (loading) return <AffixLoader label="Loading your account…" />;
  if (!user) return <Redirect to="/login" />;
  return <Component />;
}

function RequireAdmin({
  component: Component,
}: {
  component: React.ComponentType;
}) {
  const { user, loading } = useAuth();
  if (loading) return <AffixLoader label="Loading your account…" />;
  if (!user) return <Redirect to="/login" />;
  if (user.role !== "admin") return <Redirect to="/" />;
  return <Component />;
}

function RequireHost({
  component: Component,
}: {
  component: React.ComponentType;
}) {
  const { user, loading } = useAuth();
  if (loading) return <AffixLoader label="Loading your account…" />;
  if (!user) return <Redirect to="/login" />;
  if (user.role !== "host" && user.role !== "admin") return <Redirect to="/" />;
  return <Component />;
}

function Router() {
  return (
    <Switch>
      {/* Public */}
      <Route path="/" component={Home} />
      <Route path="/stays" component={Stays} />
      <Route path="/stays/:id" component={StayDetail} />
      <Route path="/rides" component={Rides} />
      <Route path="/rides/:id" component={RideDetail} />
      <Route path="/apparel" component={Apparel} />
      <Route path="/apparel/:id" component={ApparelDetail} />
      <Route path="/collections/:id" component={CollectionDetail} />
      <Route path="/cart" component={Cart} />
      <Route path="/call/:roomId" component={Call} />
      <Route path="/login" component={Login} />
      <Route path="/register" component={Register} />
      <Route path="/forgot-password" component={ForgotPassword} />
      <Route path="/reset-password" component={ResetPassword} />
      <Route path="/complete-account" component={CompleteAccount} />
      <Route path="/invoice/:token" component={Invoice} />
      <Route path="/terms" component={Terms} />
      <Route path="/privacy" component={Privacy} />
      <Route path="/refund" component={Refund} />

      {/* Authenticated */}
      <Route path="/dashboard">
        {() => <RequireAuth component={Dashboard} />}
      </Route>
      <Route path="/checkout">
        {() => <RequireAuth component={Checkout} />}
      </Route>
      <Route path="/settings">
        {() => <RequireAuth component={Settings} />}
      </Route>
      <Route path="/payment/return" component={PaymentReturn} />
      <Route path="/orders/:id">
        {() => <RequireAuth component={OrderTracking} />}
      </Route>
      <Route path="/referrals">
        {() => <RequireAuth component={Referrals} />}
      </Route>
      <Route path="/bookings/:id/messages">
        {() => <RequireAuth component={BookingMessages} />}
      </Route>
      <Route path="/match">
        {() => <RequireAuth component={AffixMatchPage} />}
      </Route>

      {/* Host only */}
      <Route path="/host">
        {() => <RequireHost component={HostDashboard} />}
      </Route>
      <Route path="/vendor-dashboard">
        {() => <RequireHost component={VendorDashboard} />}
      </Route>

      {/* Admin only */}
      <Route path="/admin">
        {() => <RequireAdmin component={AdminPanel} />}
      </Route>

      <Route path="/404" component={NotFound} />
      <Route component={NotFound} />
    </Switch>
  );
}

// NOTE: About Theme
// - First choose a default theme according to your design style (dark or light bg), than change color palette in index.css
//   to keep consistent foreground/background color across components
// - If you want to make theme switchable, pass `switchable` ThemeProvider and use `useTheme` hook

function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider
        defaultTheme="light"
        // switchable
      >
        <TooltipProvider>
          <Toaster />
          <Suspense fallback={<AffixLoader label="Loading Affix…" />}>
            <div className="flex min-h-screen flex-col">
              <div className="flex-1">
                <Router />
              </div>
              <DevelopedByFooter />
            </div>
          </Suspense>
        </TooltipProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}

export default App;
