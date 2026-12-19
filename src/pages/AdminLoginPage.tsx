import * as React from "react";
import { motion } from "motion/react";
import { ArrowLeft, Eye, EyeOff, KeyRound, Loader2, Lock } from "lucide-react";
import { apiJson } from "@/lib/api";
import {
  RippleButton,
  RippleButtonRipples,
} from "@/components/animate-ui/components/buttons/ripple";
import { Button } from "@/components/animate-ui/components/buttons/button";
import { Input } from "@/components/ui/input";

export function AdminLoginPage({
  onSuccess,
  onNavigate,
}: {
  onSuccess: () => void;
  onNavigate: (path: string) => void;
}) {
  const [checking, setChecking] = React.useState(true);
  const [hasAdmin, setHasAdmin] = React.useState(true);

  const [username, setUsername] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [nama, setNama] = React.useState("");
  const [setupKey, setSetupKey] = React.useState("");
  const [showPassword, setShowPassword] = React.useState(false);

  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState("");

  React.useEffect(() => {
    const isDark = localStorage.getItem("mas-admin-theme") === "dark";
    document.documentElement.classList.toggle("dark", isDark);
    return () => {
      document.documentElement.classList.remove("dark");
    };
  }, []);

  React.useEffect(() => {
    apiJson<{ ok: boolean; hasAdmin: boolean }>("/api/admin/bootstrap-status")
      .then((res) => setHasAdmin(res.hasAdmin))
      .catch(() => setHasAdmin(true))
      .finally(() => setChecking(false));
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;
    setError("");
    setSubmitting(true);

    try {
      if (hasAdmin) {
        await apiJson("/api/admin/login", {
          method: "POST",
          body: JSON.stringify({ username, password }),
        });
      } else {
        await apiJson("/api/admin/bootstrap", {
          method: "POST",
          body: JSON.stringify({ setupKey, username, nama, password }),
        });
      }
      onSuccess();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Autentikasi gagal.");
    } finally {
      setSubmitting(false);
    }
  }

  if (checking) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <Loader2 className="size-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background px-4 py-12 text-foreground">
      <div className="w-full max-w-md">
        <div className="mb-4">
          <RippleButton variant="ghost" size="sm" onClick={() => onNavigate("/")}>
            <ArrowLeft className="size-4" /> Kembali ke Formulir
            <RippleButtonRipples />
          </RippleButton>
        </div>

        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25 }}
          className="rounded-xl border bg-card p-7 text-card-foreground shadow-sm"
        >
          <div className="flex items-center gap-3">
            <div className="flex size-11 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              {hasAdmin ? <Lock className="size-5" /> : <KeyRound className="size-5" />}
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight">
                {hasAdmin ? "Login Panitia MAS" : "Setup Admin Pertama"}
              </h1>
              <p className="text-xs text-muted-foreground">
                {hasAdmin
                  ? "Masuk untuk mengelola pendaftaran & cabang lomba."
                  : "Buat akun admin perdana menggunakan ADMIN_SETUP_KEY."}
              </p>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            {!hasAdmin && (
              <>
                <div>
                  <label htmlFor="setupKey" className="block text-sm font-medium">
                    Kunci Setup Admin (ADMIN_SETUP_KEY)
                  </label>
                  <Input
                    id="setupKey"
                    name="setupKey"
                    type="password"
                    required
                    value={setupKey}
                    onChange={(e) => setSetupKey(e.target.value)}
                    className="font-mono-code mt-1.5 h-11"
                  />
                </div>
                <div>
                  <label htmlFor="nama" className="block text-sm font-medium">
                    Nama Panitia
                  </label>
                  <Input
                    id="nama"
                    name="nama"
                    type="text"
                    required
                    minLength={2}
                    autoComplete="name"
                    value={nama}
                    onChange={(e) => setNama(e.target.value)}
                    className="mt-1.5 h-11"
                  />
                </div>
              </>
            )}

            <div>
              <label htmlFor="username" className="block text-sm font-medium">
                Username
              </label>
              <Input
                id="username"
                name="username"
                type="text"
                required
                autoComplete="username"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                enterKeyHint="next"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="mt-1.5 h-11"
              />
            </div>

            <div>
              <label htmlFor="password" className="block text-sm font-medium">
                Password
              </label>
              <div className="relative mt-1.5">
                <Input
                  id="password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  required
                  minLength={hasAdmin ? 1 : 8}
                  autoComplete={hasAdmin ? "current-password" : "new-password"}
                  enterKeyHint="done"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="h-11 pr-12"
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-pressed={showPassword}
                  aria-label={showPassword ? "Sembunyikan password" : "Tampilkan password"}
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 text-muted-foreground"
                >
                  {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                </Button>
              </div>
            </div>

            {error && (
              <div
                role="alert"
                aria-live="assertive"
                className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-xs font-medium text-destructive"
              >
                {error}
              </div>
            )}

            <RippleButton type="submit" size="lg" disabled={submitting} className="w-full">
              {submitting ? (
                <>
                  <Loader2 className="size-4 animate-spin" /> Memproses...
                </>
              ) : hasAdmin ? (
                "Masuk ke Dashboard"
              ) : (
                "Buat Admin & Masuk"
              )}
              <RippleButtonRipples />
            </RippleButton>
          </form>
        </motion.div>
      </div>
    </div>
  );
}
