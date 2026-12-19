import { Hono } from "hono";
import type { Env, Variables } from "./types";
import { securityHeadersMiddleware } from "./lib/security";
import { publicRoutes } from "./routes/public";
import { adminRoutes } from "./routes/admin";

const app = new Hono<{ Bindings: Env; Variables: Variables }>();

app.use("/api/*", securityHeadersMiddleware);

app.get("/api/health", (c) => {
  return c.json({ ok: true, service: "mas-pendaftaran" });
});

app.route("/api/public", publicRoutes);
app.route("/api/admin", adminRoutes);

app.onError((_err, c) => {
  // Jangan pernah membocorkan stack trace internal ke respons klien
  return c.json({ ok: false, error: "Terjadi kesalahan internal pada server." }, 500);
});

export default app;
