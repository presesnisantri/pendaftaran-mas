import * as React from "react";
import { Loader2 } from "lucide-react";
import { apiJson } from "@/lib/api";
import { RegisterPage } from "@/pages/RegisterPage";
import { ProofPage } from "@/pages/ProofPage";
import { EditRegistrationPage } from "@/pages/EditRegistrationPage";
import { AsramaRecapPage } from "@/pages/AsramaRecapPage";
import { AdminLoginPage } from "@/pages/AdminLoginPage";
import { AdminDashboardPage } from "@/pages/AdminDashboardPage";

export function App() {
  const [pathname, setPathname] = React.useState(() => window.location.pathname);
  const [admin, setAdmin] = React.useState<{ username: string; nama: string } | null>(null);
  const [checkingAdmin, setCheckingAdmin] = React.useState(() =>
    window.location.pathname.startsWith("/admin")
  );

  const navigate = React.useCallback((nextPath: string) => {
    window.history.pushState({}, "", nextPath);
    setPathname(nextPath);
  }, []);

  React.useEffect(() => {
    const onPop = () => setPathname(window.location.pathname);
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  const checkSession = React.useCallback(async () => {
    setCheckingAdmin(true);
    try {
      const res = await apiJson<{ ok: boolean; admin: { username: string; nama: string } }>(
        "/api/admin/me"
      );
      setAdmin(res.admin);
    } catch {
      setAdmin(null);
    } finally {
      setCheckingAdmin(false);
    }
  }, []);

  React.useEffect(() => {
    if (pathname.startsWith("/admin")) {
      checkSession();
    }
  }, [pathname, checkSession]);

  if (pathname.startsWith("/bukti/")) {
    const kode = decodeURIComponent(pathname.replace("/bukti/", "").trim());
    return <ProofPage kode={kode} onNavigate={navigate} />;
  }

  if (pathname.startsWith("/revisi/")) {
    const parts = pathname
      .replace(/^\/revisi\//, "")
      .split("/")
      .map((s) => s.trim())
      .filter(Boolean);
    const token = decodeURIComponent(parts.length >= 2 ? parts[1] : parts[0] || "");
    return <EditRegistrationPage token={token} onNavigate={navigate} />;
  }

  if (pathname.startsWith("/rekap/")) {
    const parts = pathname
      .replace(/^\/rekap\//, "")
      .split("/")
      .map((s) => s.trim())
      .filter(Boolean);
    const token = decodeURIComponent(parts.length >= 2 ? parts[1] : parts[0] || "");
    return <AsramaRecapPage token={token} />;
  }

  if (pathname.startsWith("/admin")) {
    if (checkingAdmin) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-background text-foreground">
          <Loader2 className="h-6 w-6 animate-spin text-primary" />
        </div>
      );
    }
    if (!admin) {
      return <AdminLoginPage onSuccess={checkSession} onNavigate={navigate} />;
    }
    return (
      <AdminDashboardPage
        admin={admin}
        onLogout={() => setAdmin(null)}
        onNavigate={navigate}
      />
    );
  }

  return <RegisterPage onNavigate={navigate} />;
}
export default App;
