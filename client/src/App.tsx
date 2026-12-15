import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { lazy, Suspense } from "react";
const Admin = lazy(() => import("@/pages/Admin"));
import NotFound from "@/pages/NotFound";
import { Route, Switch } from "wouter";
import { CookieConsentModal } from "./components/CookieConsentModal";
import { DragonLoadingOverlay } from "./components/DragonLoadingOverlay";
import ErrorBoundary from "./components/ErrorBoundary";
import { ThemeProvider } from "./contexts/ThemeContext";
import AuthPage from "./pages/AuthPage";
import Home from "./pages/Home";

function Router() {
  return (
    <Switch>
      <Route path="/" component={Home} />
      <Route path="/login">{() => <AuthPage initialMode="login" />}</Route>
      <Route path="/register">{() => <AuthPage initialMode="signup" />}</Route>
      <Route path="/signup">{() => <AuthPage initialMode="signup" />}</Route>
      <Route path="/admin">{() => (
        <Suspense fallback={<div className="flex min-h-screen items-center justify-center text-sm font-medium text-slate-500">กำลังโหลดหน้าจัดการร้าน...</div>}>
          <Admin />
        </Suspense>
      )}</Route>
      <Route path="/404" component={NotFound} />
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider defaultTheme="light">
        <TooltipProvider>
          <Toaster position="bottom-right" toastOptions={{ style: { borderRadius: "16px", padding: "13px 16px", fontSize: "13.5px", fontWeight: 600, boxShadow: "0 14px 34px -10px rgba(15, 23, 42, 0.18)" } }} />
          <DragonLoadingOverlay />
          <CookieConsentModal />
          <Router />
        </TooltipProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}

export default App;
