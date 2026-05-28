import fs from "node:fs";
import path from "node:path";
import dotenv from "dotenv";
import express from "express";
import cors from "cors";
import jwt from "jsonwebtoken";
import multer from "multer";
import nodemailer from "nodemailer";

import {
  ensureDatabaseReady,
  createUser,
  verifyUserCredentials,
  getSessionUser,
  listProjects,
  createProject,
  listPatterns,
  listTeamMembers,
  listFacultyReviews,
  upsertFacultyReview,
  listWorkspaceUsers,
  updateUserRole,
  listAdminActions,
  listProjectVersions,
  createProjectVersion,
  updateProfileDisplayName,
} from "./db.js";

dotenv.config();

const app = express();
const PORT = Number(process.env.PORT || 3001);
const JWT_SECRET = process.env.JWT_SECRET || "dev-secret-change-me";
const FRONTEND_ORIGIN = process.env.FRONTEND_ORIGIN || "http://localhost:8080";
const EMAIL_SERVICE = process.env.EMAIL_SERVICE || process.env.SMTP_SERVICE || "";
const EMAIL_HOST = process.env.EMAIL_HOST || process.env.SMTP_HOST || "";
const EMAIL_PORT = Number.parseInt(process.env.EMAIL_PORT || process.env.SMTP_PORT || "587", 10);
const EMAIL_SECURE = ["true", "1", "yes"].includes(String(process.env.EMAIL_SECURE || process.env.SMTP_SECURE || "false").toLowerCase());
const EMAIL_USER = process.env.EMAIL_USER || process.env.SMTP_USER || "";
const EMAIL_PASS = process.env.EMAIL_PASS || process.env.SMTP_PASS || "";
const MAIL_FROM = process.env.MAIL_FROM || EMAIL_USER;
const INVITE_BASE_URL = process.env.INVITE_BASE_URL || FRONTEND_ORIGIN;

const uploadsDir = path.join(process.cwd(), "uploads");
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

app.use(cors({ origin: FRONTEND_ORIGIN, credentials: true }));
app.use(express.json({ limit: "10mb" }));
app.use("/uploads", express.static(uploadsDir));

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadsDir),
  filename: (_req, file, cb) => {
    const safe = file.originalname.replace(/[^a-zA-Z0-9._-]/g, "_");
    cb(null, `${Date.now()}_${safe}`);
  },
});

const upload = multer({ storage });

function createToken(user) {
  return jwt.sign({ sub: user.id, email: user.email }, JWT_SECRET, { expiresIn: "7d" });
}

function getToken(req) {
  const auth = req.headers.authorization || "";
  if (!auth.startsWith("Bearer ")) return null;
  return auth.slice(7);
}

async function requireAuth(req, res, next) {
  const token = getToken(req);
  if (!token) {
    res.status(401).json({ error: "Missing token" });
    return;
  }

  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    const session = await getSessionUser(decoded.sub);
    if (!session?.user) {
      res.status(401).json({ error: "Invalid session" });
      return;
    }
    req.user = session.user;
    req.profile = session.profile;
    next();
  } catch {
    res.status(401).json({ error: "Invalid or expired token" });
  }
}

function currentRole(req) {
  return String(req.profile?.role || req.user?.user_metadata?.role || "student").toLowerCase();
}

function requireRoles(allowedRoles) {
  return (req, res, next) => {
    const role = currentRole(req);
    if (!allowedRoles.includes(role)) {
      res.status(403).json({ error: `Requires ${allowedRoles.join(" or ")} role.` });
      return;
    }
    req.role = role;
    next();
  };
}

function statusFromError(err) {
  if (err?.code === "CONFLICT") return 409;
  if (err?.code === "NOT_FOUND") return 404;
  if (err?.code === "FORBIDDEN") return 403;
  return 400;
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || "").trim());
}

function getInviteRequirements() {
  const missing = [];
  if (!EMAIL_SERVICE && !EMAIL_HOST) missing.push("EMAIL_SERVICE or EMAIL_HOST");
  
  if (!EMAIL_USER) missing.push("EMAIL_USER");
  if (!EMAIL_PASS) missing.push("EMAIL_PASS");

  const configured = missing.length === 0;
  const steps = [
    "Open backend/.env and set EMAIL values.",
    "Enable 2-Step Verification in your Google account.",
    "Create a 16-character Google App Password and set it as EMAIL_PASS.",
    "Restart backend server (npm run dev).",
  ];

  return {
    configured,
    missing,
    provider: EMAIL_SERVICE || (EMAIL_HOST ? "custom-smtp" : "unknown"),
    values: {
      EMAIL_SERVICE,
      EMAIL_HOST,
      EMAIL_PORT,
      EMAIL_SECURE,
      EMAIL_USER,
      MAIL_FROM,
      INVITE_BASE_URL,
      EMAIL_PASS_SET: Boolean(EMAIL_PASS),
    },
    steps,
  };
}

function getInviteMailer() {
  const reqs = getInviteRequirements();
  if (!reqs.configured) {
    return null;
  }

  const transportConfig = EMAIL_SERVICE
    ? {
        service: EMAIL_SERVICE,
        auth: { user: EMAIL_USER, pass: EMAIL_PASS },
      }
    : {
        host: EMAIL_HOST,
        port: EMAIL_PORT,
        secure: EMAIL_SECURE,
        auth: { user: EMAIL_USER, pass: EMAIL_PASS },
      };

  return nodemailer.createTransport(transportConfig);
}

async function sendInviteEmail({ toEmail, inviteRole, inviterName, inviterEmail }) {
  const reqs = getInviteRequirements();
  const missing = reqs.missing;

  const transporter = getInviteMailer();
  if (!transporter) {
    const detail = missing.length > 0 ? ` Missing: ${missing.join(", ")}.` : "";
    const gmailHint = EMAIL_SERVICE === "gmail" ? " For Gmail, set EMAIL_PASS to your 16-character Google App Password." : "";
    const err = new Error(`Invite email is not configured on server.${detail}${gmailHint} Set values in backend/.env.`);
    err.code = "EMAIL_NOT_CONFIGURED";
    throw err;
  }

  const signupLink = `${INVITE_BASE_URL}`;
  const subject = "You are invited to IdeaGraph";
  const text = [
    `Hi,`,
    "",
    `${inviterName} (${inviterEmail}) invited you to join the IdeaGraph workspace as ${inviteRole}.`,
    "",
    `Open IdeaGraph and sign up with this email: ${toEmail}`,
    `${signupLink}`,
    "",
    "Thanks,",
    "IdeaGraph Team",
  ].join("\n");

  await transporter.sendMail({
    from: MAIL_FROM,
    to: toEmail,
    subject,
    text,
  });
}

app.get("/health", (_req, res) => {
  res.json({ ok: true, service: "ideagraph-sql-backend" });
});

app.post("/api/auth/signup", async (req, res) => {
  try {
    const { email, password, options } = req.body || {};
    const metadata = options?.data || {};
    const result = await createUser({
      email,
      password,
      displayName: metadata.display_name || metadata.name,
      role: metadata.role,
    });
    res.status(201).json(result);
  } catch (err) {
    res.status(statusFromError(err)).json({ error: err.message || "Signup failed" });
  }
});

app.post("/api/auth/signin", async (req, res) => {
  const { email, password } = req.body || {};
  const session = await verifyUserCredentials(email, password);

  if (!session) {
    res.status(401).json({ error: "Invalid email or password" });
    return;
  }

  const token = createToken(session.user);
  res.json({ token, ...session });
});

app.post("/api/auth/signout", (_req, res) => {
  res.json({ ok: true });
});

app.get("/api/auth/session", requireAuth, (req, res) => {
  res.json({ user: req.user, profile: req.profile });
});

app.get("/api/projects", requireAuth, async (_req, res) => {
  const data = await listProjects();
  res.json({ data });
});

app.post("/api/projects", requireAuth, async (req, res) => {
  try {
    const created = await createProject(req.body || {}, req.user.id);
    res.status(201).json({ data: created });
  } catch (err) {
    res.status(statusFromError(err)).json({ error: err.message || "Could not create project" });
  }
});

app.get("/api/patterns", requireAuth, async (_req, res) => {
  const data = await listPatterns();
  res.json({ data });
});

app.get("/api/team-members", requireAuth, async (_req, res) => {
  const data = await listTeamMembers();
  res.json({ data });
});

app.get("/api/faculty/reviews", requireAuth, requireRoles(["faculty", "admin"]), async (_req, res) => {
  const data = await listFacultyReviews();
  res.json({ data });
});

app.post("/api/faculty/reviews", requireAuth, requireRoles(["faculty", "admin"]), async (req, res) => {
  try {
    const data = await upsertFacultyReview(req.body || {}, req.user.id);
    res.status(201).json({ data });
  } catch (err) {
    res.status(statusFromError(err)).json({ error: err.message || "Could not save faculty review" });
  }
});

app.get("/api/team-members/invite-requirements", requireAuth, (_req, res) => {
  res.json(getInviteRequirements());
});

app.post("/api/team-members/invite", requireAuth, async (req, res) => {
  const inviteEmail = String(req.body?.email || "").trim().toLowerCase();
  const inviteRole = String(req.body?.role || "Student").trim() || "Student";

  if (!isValidEmail(inviteEmail)) {
    res.status(400).json({ error: "Please enter a valid email address." });
    return;
  }

  try {
    await sendInviteEmail({
      toEmail: inviteEmail,
      inviteRole,
      inviterName: req.profile?.display_name || req.user?.email || "A teammate",
      inviterEmail: req.user?.email || "",
    });

    res.status(201).json({ ok: true, message: `Invitation sent to ${inviteEmail}` });
  } catch (err) {
    if (err?.code === "EMAIL_NOT_CONFIGURED") {
      res.status(503).json({ error: err.message, requirements: getInviteRequirements() });
      return;
    }
    console.error("Invite email failed:", err.message);
    res.status(500).json({ error: "Could not send invite email. Check EMAIL configuration." });
  }
});

app.get("/api/project-versions", requireAuth, async (req, res) => {
  const projectId = String(req.query.project_id || "");
  if (!projectId) {
    res.status(400).json({ error: "project_id query param is required" });
    return;
  }

  const data = await listProjectVersions(projectId);
  res.json({ data });
});

app.post("/api/project-versions", requireAuth, async (req, res) => {
  try {
    const created = await createProjectVersion(req.body || {}, req.user.id);
    res.status(201).json({ data: created });
  } catch (err) {
    res.status(statusFromError(err)).json({ error: err.message || "Could not create version" });
  }
});

app.put("/api/profiles/:id", requireAuth, async (req, res) => {
  try {
    const updated = await updateProfileDisplayName(req.params.id, req.body?.display_name, req.user.id);
    res.json({ data: updated });
  } catch (err) {
    res.status(statusFromError(err)).json({ error: err.message || "Could not update profile" });
  }
});

app.get("/api/admin/users", requireAuth, requireRoles(["admin"]), async (_req, res) => {
  const data = await listWorkspaceUsers();
  res.json({ data });
});

app.put("/api/admin/users/:userId/role", requireAuth, requireRoles(["admin"]), async (req, res) => {
  try {
    const data = await updateUserRole(req.params.userId, req.body?.role, req.user.id);
    res.json({ data });
  } catch (err) {
    res.status(statusFromError(err)).json({ error: err.message || "Could not update user role" });
  }
});

app.get("/api/admin/actions", requireAuth, requireRoles(["admin"]), async (_req, res) => {
  const data = await listAdminActions();
  res.json({ data });
});

app.post("/api/upload", requireAuth, upload.single("file"), (req, res) => {
  if (!req.file) {
    res.status(400).json({ error: "No file uploaded" });
    return;
  }

  const baseUrl = `${req.protocol}://${req.get("host")}`;
  res.status(201).json({
    url: `${baseUrl}/uploads/${req.file.filename}`,
    filename: req.file.filename,
    originalname: req.file.originalname,
  });
});

try {
  await ensureDatabaseReady();
  console.log("SQL connected successfully");

  const server = app.listen(PORT, () => {
    console.log(`SQL backend running at http://localhost:${PORT}`);
  });

  server.on("error", (error) => {
    if (error?.code === "EADDRINUSE") {
      console.error(`Port ${PORT} is already in use. Stop the existing process or change PORT in backend/.env.`);
      return;
    }
    console.error("Server startup failed:", error.message);
  });
} catch (error) {
  console.error("Database initialization failed:", error.message);
  process.exit(1);
}
