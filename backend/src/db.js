import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import mysql from "mysql2/promise";
import dotenv from "dotenv";

dotenv.config();

const DB_TYPE = String(process.env.DB_TYPE || "mysql").toLowerCase();
const DB_HOST = process.env.DB_HOST || "localhost";
const DB_PORT = Number.parseInt(process.env.DB_PORT || "3306", 10);
const DB_NAME = process.env.DB_NAME || "mvgr";
const DB_USER = process.env.DB_USER || "root";
const DB_PASSWORD = process.env.DB_PASSWORD || "";
const DB_SSL = String(process.env.DB_SSL || "false").toLowerCase();

let pool;
let initPromise;

function nowIso() {
  return new Date().toISOString().slice(0, 19).replace("T", " ");
}

function parseJsonArray(value) {
  if (!value) return [];
  if (Array.isArray(value)) return value;
  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
}

function serializeArray(value) {
  if (!Array.isArray(value)) return "[]";
  return JSON.stringify(value);
}

function parseJsonObject(value) {
  if (!value) return {};
  if (typeof value === "object" && !Array.isArray(value)) return value;
  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value);
      return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
    } catch {
      return {};
    }
  }
  return {};
}

function serializeJsonObject(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return "{}";
  return JSON.stringify(value);
}

function normalizeRole(role) {
  const clean = String(role || "student").toLowerCase();
  if (["student", "faculty", "admin"].includes(clean)) return clean;
  return "student";
}

function normalizeReviewStatus(status) {
  const clean = String(status || "pending").toLowerCase();
  if (["pending", "approved", "revision_requested", "rejected"].includes(clean)) return clean;
  return "pending";
}

function mapProject(row) {
  if (!row) return null;
  return {
    ...row,
    tags: parseJsonArray(row.tags),
    connections: parseJsonArray(row.connections),
  };
}

function mapVersion(row) {
  if (!row) return null;
  return {
    ...row,
    tags: parseJsonArray(row.tags),
  };
}

function mapAdminAction(row) {
  if (!row) return null;
  return {
    ...row,
    details: parseJsonObject(row.details),
  };
}

function mapUser(userRow, profileRow) {
  if (!userRow) return null;
  return {
    id: userRow.id,
    email: userRow.email,
    created_at: userRow.created_at,
    user_metadata: {
      display_name: profileRow?.display_name || "",
      role: profileRow?.role || "student",
    },
  };
}

function getSslConfig() {
  const enabled = ["true", "1", "yes", "require"].includes(DB_SSL);
  if (!enabled) return undefined;
  return { rejectUnauthorized: false };
}

async function ensureColumnExists(tableName, columnName, definition) {
  const [rows] = await pool.execute(
    `SELECT COUNT(*) AS count
     FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
    [DB_NAME, tableName, columnName],
  );

  if (Number(rows?.[0]?.count || 0) > 0) {
    return;
  }

  await pool.execute(`ALTER TABLE \`${tableName}\` ADD COLUMN \`${columnName}\` ${definition}`);
}

async function runSchemaSetup() {
  await pool.execute(`
    CREATE TABLE IF NOT EXISTS users (
      id VARCHAR(36) PRIMARY KEY,
      email VARCHAR(255) NOT NULL UNIQUE,
      password_hash VARCHAR(255) NOT NULL,
      created_at DATETIME NOT NULL,
      updated_at DATETIME NOT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  `);

  await pool.execute(`
    CREATE TABLE IF NOT EXISTS profiles (
      id VARCHAR(36) PRIMARY KEY,
      user_id VARCHAR(36) NOT NULL UNIQUE,
      display_name VARCHAR(255),
      role VARCHAR(20) NOT NULL DEFAULT 'student',
      email VARCHAR(255),
      cluster VARCHAR(100) DEFAULT 'all',
      created_at DATETIME NOT NULL,
      updated_at DATETIME NOT NULL,
      CONSTRAINT fk_profiles_user FOREIGN KEY (user_id)
      REFERENCES users(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  `);

  await pool.execute(`
    CREATE TABLE IF NOT EXISTS projects (
      id VARCHAR(36) PRIMARY KEY,
      title VARCHAR(255) NOT NULL,
      year INT NOT NULL,
      team VARCHAR(255) NOT NULL,
      faculty_guide_name VARCHAR(255),
      tags LONGTEXT NOT NULL,
      motivation TEXT,
      approach TEXT,
      challenges TEXT,
      tips TEXT,
      outcome VARCHAR(50) NOT NULL,
      cluster VARCHAR(100) NOT NULL,
      connections LONGTEXT NOT NULL,
      graph_x DOUBLE DEFAULT 0,
      graph_y DOUBLE DEFAULT 0,
      github_url TEXT,
      demo_url TEXT,
      document_url TEXT,
      submitted_by VARCHAR(36),
      created_at DATETIME NOT NULL,
      updated_at DATETIME NOT NULL,
      CONSTRAINT fk_projects_user FOREIGN KEY (submitted_by)
      REFERENCES users(id) ON DELETE SET NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  `);

  await ensureColumnExists("projects", "faculty_guide_name", "VARCHAR(255) NULL AFTER `team`");

  await pool.execute(`
    CREATE TABLE IF NOT EXISTS patterns (
      id VARCHAR(36) PRIMARY KEY,
      icon VARCHAR(50) NOT NULL,
      title VARCHAR(255) NOT NULL,
      \`count\` VARCHAR(100) NOT NULL,
      color VARCHAR(20) NOT NULL,
      description TEXT NOT NULL,
      created_at DATETIME NOT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  `);

  await pool.execute(`
    CREATE TABLE IF NOT EXISTS team_members (
      id VARCHAR(36) PRIMARY KEY,
      user_id VARCHAR(36),
      name VARCHAR(255) NOT NULL,
      role VARCHAR(50) NOT NULL DEFAULT 'Student',
      email VARCHAR(255) NOT NULL,
      cluster VARCHAR(100) DEFAULT 'all',
      project_count INT DEFAULT 0,
      created_at DATETIME NOT NULL,
      updated_at DATETIME NOT NULL,
      CONSTRAINT fk_team_members_user FOREIGN KEY (user_id)
      REFERENCES users(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  `);

  await pool.execute(`
    CREATE TABLE IF NOT EXISTS project_versions (
      id VARCHAR(36) PRIMARY KEY,
      project_id VARCHAR(36) NOT NULL,
      version_number INT NOT NULL,
      year INT NOT NULL,
      team VARCHAR(255) NOT NULL,
      improvements TEXT,
      motivation TEXT,
      approach TEXT,
      challenges TEXT,
      tips TEXT,
      outcome VARCHAR(50) NOT NULL DEFAULT 'prototype',
      tags LONGTEXT NOT NULL,
      github_url TEXT,
      demo_url TEXT,
      document_url TEXT,
      submitted_by VARCHAR(36),
      created_at DATETIME NOT NULL,
      updated_at DATETIME NOT NULL,
      UNIQUE KEY uq_project_version (project_id, version_number),
      CONSTRAINT fk_versions_project FOREIGN KEY (project_id)
      REFERENCES projects(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  `);

  await pool.execute(`
    CREATE TABLE IF NOT EXISTS faculty_reviews (
      id VARCHAR(36) PRIMARY KEY,
      project_id VARCHAR(36) NOT NULL,
      faculty_user_id VARCHAR(36) NOT NULL,
      review_status VARCHAR(30) NOT NULL DEFAULT 'pending',
      review_notes TEXT,
      created_at DATETIME NOT NULL,
      updated_at DATETIME NOT NULL,
      UNIQUE KEY uq_faculty_review (project_id, faculty_user_id),
      CONSTRAINT fk_faculty_reviews_project FOREIGN KEY (project_id)
      REFERENCES projects(id) ON DELETE CASCADE,
      CONSTRAINT fk_faculty_reviews_user FOREIGN KEY (faculty_user_id)
      REFERENCES users(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  `);

  await pool.execute(`
    CREATE TABLE IF NOT EXISTS admin_actions (
      id VARCHAR(36) PRIMARY KEY,
      admin_user_id VARCHAR(36) NOT NULL,
      action_type VARCHAR(100) NOT NULL,
      target_user_id VARCHAR(36),
      target_project_id VARCHAR(36),
      details LONGTEXT,
      created_at DATETIME NOT NULL,
      updated_at DATETIME NOT NULL,
      CONSTRAINT fk_admin_actions_admin FOREIGN KEY (admin_user_id)
      REFERENCES users(id) ON DELETE CASCADE,
      CONSTRAINT fk_admin_actions_target_user FOREIGN KEY (target_user_id)
      REFERENCES users(id) ON DELETE SET NULL,
      CONSTRAINT fk_admin_actions_target_project FOREIGN KEY (target_project_id)
      REFERENCES projects(id) ON DELETE SET NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  `);

  const [rows] = await pool.execute("SELECT COUNT(*) AS count FROM patterns");
  const existing = Number(rows?.[0]?.count || 0);

  if (existing === 0) {
    const defaults = [
      {
        id: crypto.randomUUID(),
        icon: "!",
        title: "Repeat Rebuilds",
        count: "5x",
        color: "#f87171",
        description: "The same concepts are rebuilt repeatedly without reuse.",
      },
      {
        id: crypto.randomUUID(),
        icon: "~",
        title: "IoT Overlap",
        count: "3 clusters",
        color: "#22d3ee",
        description: "Infrastructure overlaps exist across sustainability and campus projects.",
      },
      {
        id: crypto.randomUUID(),
        icon: "#",
        title: "Blocked Outcomes",
        count: "~20%",
        color: "#fbbf24",
        description: "Many projects stop at prototype or blocked stages due to handoff gaps.",
      },
      {
        id: crypto.randomUUID(),
        icon: "+",
        title: "Mentorship Potential",
        count: "40+",
        color: "#34d399",
        description: "Past contributors can mentor current teams when profiles are connected.",
      },
    ];

    const now = nowIso();
    for (const row of defaults) {
      await pool.execute(
        "INSERT INTO patterns (id, icon, title, `count`, color, description, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
        [row.id, row.icon, row.title, row.count, row.color, row.description, now],
      );
    }
  }
}

export async function ensureDatabaseReady() {
  if (initPromise) return initPromise;

  initPromise = (async () => {
    if (DB_TYPE !== "mysql") {
      throw new Error(`Unsupported DB_TYPE '${DB_TYPE}'. This backend is configured for mysql.`);
    }

    const ssl = getSslConfig();

    const root = await mysql.createConnection({
      host: DB_HOST,
      port: DB_PORT,
      user: DB_USER,
      password: DB_PASSWORD,
      ssl,
    });

    await root.query(`CREATE DATABASE IF NOT EXISTS \`${DB_NAME}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
    await root.end();

    pool = mysql.createPool({
      host: DB_HOST,
      port: DB_PORT,
      user: DB_USER,
      password: DB_PASSWORD,
      database: DB_NAME,
      ssl,
      waitForConnections: true,
      connectionLimit: 10,
      queueLimit: 0,
      dateStrings: true,
    });

    await runSchemaSetup();
  })();

  return initPromise;
}

async function queryRows(sql, params = []) {
  await ensureDatabaseReady();
  const [rows] = await pool.execute(sql, params);
  return rows;
}

async function queryOne(sql, params = []) {
  const rows = await queryRows(sql, params);
  return rows[0] || null;
}

async function execute(sql, params = []) {
  await ensureDatabaseReady();
  await pool.execute(sql, params);
}

async function findUserById(userId) {
  return queryOne("SELECT * FROM users WHERE id = ?", [userId]);
}

async function findProfileByUserId(userId) {
  return queryOne("SELECT * FROM profiles WHERE user_id = ?", [userId]);
}

async function findProfileById(profileId) {
  return queryOne("SELECT * FROM profiles WHERE id = ?", [profileId]);
}

async function findProjectById(projectId) {
  const row = await queryOne("SELECT * FROM projects WHERE id = ?", [projectId]);
  return mapProject(row);
}

async function logAdminAction(actionType, adminUserId, options = {}) {
  const now = nowIso();
  await execute(
    `INSERT INTO admin_actions (
      id, admin_user_id, action_type, target_user_id, target_project_id, details, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      crypto.randomUUID(),
      adminUserId,
      String(actionType || "unknown"),
      options.targetUserId || null,
      options.targetProjectId || null,
      serializeJsonObject(options.details || {}),
      now,
      now,
    ],
  );
}

export async function createUser({ email, password, displayName, role }) {
  const normalizedEmail = String(email || "").trim().toLowerCase();
  const cleanRole = normalizeRole(role);
  const now = nowIso();

  if (!normalizedEmail || !password) {
    throw new Error("Email and password are required.");
  }

  await ensureDatabaseReady();

  const [existsRows] = await pool.execute("SELECT id FROM users WHERE email = ? LIMIT 1", [normalizedEmail]);
  if (existsRows.length > 0) {
    const err = new Error("Account already exists with this email.");
    err.code = "CONFLICT";
    throw err;
  }

  const userId = crypto.randomUUID();
  const profileId = crypto.randomUUID();
  const teamMemberId = crypto.randomUUID();
  const passwordHash = bcrypt.hashSync(password, 10);
  const effectiveName = displayName || normalizedEmail.split("@")[0];

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    await conn.execute(
      "INSERT INTO users (id, email, password_hash, created_at, updated_at) VALUES (?, ?, ?, ?, ?)",
      [userId, normalizedEmail, passwordHash, now, now],
    );

    await conn.execute(
      "INSERT INTO profiles (id, user_id, display_name, role, email, cluster, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
      [profileId, userId, effectiveName, cleanRole, normalizedEmail, "all", now, now],
    );

    await conn.execute(
      "INSERT INTO team_members (id, user_id, name, role, email, cluster, project_count, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
      [teamMemberId, userId, effectiveName, cleanRole.charAt(0).toUpperCase() + cleanRole.slice(1), normalizedEmail, "all", 0, now, now],
    );

    await conn.commit();
  } catch (error) {
    await conn.rollback();
    throw error;
  } finally {
    conn.release();
  }

  const userRow = await findUserById(userId);
  const profileRow = await findProfileByUserId(userId);

  return {
    user: mapUser(userRow, profileRow),
    profile: profileRow,
  };
}

export async function verifyUserCredentials(email, password) {
  const normalizedEmail = String(email || "").trim().toLowerCase();
  const user = await queryOne("SELECT * FROM users WHERE email = ?", [normalizedEmail]);

  if (!user) {
    return null;
  }

  const ok = bcrypt.compareSync(password || "", user.password_hash);
  if (!ok) {
    return null;
  }

  const profile = await findProfileByUserId(user.id);
  return {
    user: mapUser(user, profile),
    profile,
  };
}

export async function getSessionUser(userId) {
  const user = await findUserById(userId);
  if (!user) return null;
  const profile = await findProfileByUserId(userId);
  return {
    user: mapUser(user, profile),
    profile,
  };
}

export async function listProjects() {
  const rows = await queryRows("SELECT * FROM projects ORDER BY year DESC, created_at DESC");
  return rows.map(mapProject);
}

async function recomputeConnectionsForProject(newProject) {
  const all = await listProjects();
  const target = all.find((p) => p.id === newProject.id);
  if (!target) return;

  const targetTags = new Set(target.tags || []);
  if (targetTags.size === 0) return;

  for (const other of all) {
    if (other.id === target.id) continue;
    if ((other.cluster || "") !== (target.cluster || "")) continue;

    let shared = 0;
    for (const tag of other.tags || []) {
      if (targetTags.has(tag)) shared += 1;
    }

    if (shared >= 2) {
      const nextTargetConnections = Array.from(new Set([...(target.connections || []), other.id]));
      const nextOtherConnections = Array.from(new Set([...(other.connections || []), target.id]));
      const updatedAt = nowIso();

      await execute("UPDATE projects SET connections = ?, updated_at = ? WHERE id = ?", [
        serializeArray(nextTargetConnections),
        updatedAt,
        target.id,
      ]);

      await execute("UPDATE projects SET connections = ?, updated_at = ? WHERE id = ?", [
        serializeArray(nextOtherConnections),
        updatedAt,
        other.id,
      ]);

      target.connections = nextTargetConnections;
    }
  }
}

export async function createProject(projectInput, submittedBy) {
  const id = crypto.randomUUID();
  const now = nowIso();

  const row = {
    id,
    title: String(projectInput.title || "").trim(),
    year: Number.parseInt(projectInput.year, 10) || new Date().getFullYear(),
    team: String(projectInput.team || "").trim(),
    faculty_guide_name: String(projectInput.faculty_guide_name || "").trim() || null,
    tags: serializeArray(Array.isArray(projectInput.tags) ? projectInput.tags : []),
    motivation: projectInput.motivation || null,
    approach: projectInput.approach || null,
    challenges: projectInput.challenges || null,
    tips: projectInput.tips || null,
    outcome: String(projectInput.outcome || "prototype"),
    cluster: String(projectInput.cluster || "other"),
    connections: "[]",
    graph_x: Number(projectInput.graph_x) || Math.random() * 500 + 80,
    graph_y: Number(projectInput.graph_y) || Math.random() * 500 + 80,
    github_url: projectInput.github_url || null,
    demo_url: projectInput.demo_url || null,
    document_url: projectInput.document_url || null,
    submitted_by: submittedBy || null,
    created_at: now,
    updated_at: now,
  };

  if (!row.title || !row.team) {
    throw new Error("Project title and team are required.");
  }

  await execute(
    `INSERT INTO projects (
      id, title, year, team, faculty_guide_name, tags, motivation, approach, challenges, tips, outcome,
      cluster, connections, graph_x, graph_y, github_url, demo_url, document_url,
      submitted_by, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)` ,
    [
      row.id,
      row.title,
      row.year,
      row.team,
      row.faculty_guide_name,
      row.tags,
      row.motivation,
      row.approach,
      row.challenges,
      row.tips,
      row.outcome,
      row.cluster,
      row.connections,
      row.graph_x,
      row.graph_y,
      row.github_url,
      row.demo_url,
      row.document_url,
      row.submitted_by,
      row.created_at,
      row.updated_at,
    ],
  );

  if (submittedBy) {
    const countRow = await queryOne("SELECT COUNT(*) AS count FROM projects WHERE submitted_by = ?", [submittedBy]);
    const count = Number(countRow?.count || 0);
    await execute("UPDATE team_members SET project_count = ?, updated_at = ? WHERE user_id = ?", [count, nowIso(), submittedBy]);
  }

  const created = await findProjectById(id);
  await recomputeConnectionsForProject(created);
  return findProjectById(id);
}

export async function listPatterns() {
  return queryRows("SELECT * FROM patterns ORDER BY created_at ASC");
}

export async function listTeamMembers() {
  return queryRows("SELECT * FROM team_members ORDER BY created_at DESC");
}

export async function listProjectVersions(projectId) {
  const rows = await queryRows("SELECT * FROM project_versions WHERE project_id = ? ORDER BY version_number ASC", [projectId]);
  return rows.map(mapVersion);
}

export async function listFacultyReviews() {
  const rows = await queryRows(
    `SELECT
      fr.*,
      p.title AS project_title,
      p.team AS project_team,
      p.year AS project_year,
      p.cluster AS project_cluster,
      COALESCE(pr.display_name, u.email) AS faculty_name,
      u.email AS faculty_email
    FROM faculty_reviews fr
    INNER JOIN projects p ON p.id = fr.project_id
    INNER JOIN users u ON u.id = fr.faculty_user_id
    LEFT JOIN profiles pr ON pr.user_id = u.id
    ORDER BY fr.updated_at DESC`,
  );
  return rows;
}

export async function upsertFacultyReview(input, facultyUserId) {
  const projectId = String(input.project_id || "").trim();
  if (!projectId) {
    throw new Error("project_id is required.");
  }

  const project = await queryOne("SELECT id FROM projects WHERE id = ?", [projectId]);
  if (!project) {
    const err = new Error("Project not found.");
    err.code = "NOT_FOUND";
    throw err;
  }

  const reviewStatus = normalizeReviewStatus(input.review_status);
  const reviewNotes = String(input.review_notes || "").trim() || null;
  const now = nowIso();
  const existing = await queryOne(
    "SELECT id FROM faculty_reviews WHERE project_id = ? AND faculty_user_id = ? LIMIT 1",
    [projectId, facultyUserId],
  );

  if (existing) {
    await execute(
      "UPDATE faculty_reviews SET review_status = ?, review_notes = ?, updated_at = ? WHERE id = ?",
      [reviewStatus, reviewNotes, now, existing.id],
    );
  } else {
    await execute(
      `INSERT INTO faculty_reviews (
        id, project_id, faculty_user_id, review_status, review_notes, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [crypto.randomUUID(), projectId, facultyUserId, reviewStatus, reviewNotes, now, now],
    );
  }

  const row = await queryOne(
    `SELECT
      fr.*,
      p.title AS project_title,
      p.team AS project_team,
      p.year AS project_year,
      p.cluster AS project_cluster,
      COALESCE(pr.display_name, u.email) AS faculty_name,
      u.email AS faculty_email
    FROM faculty_reviews fr
    INNER JOIN projects p ON p.id = fr.project_id
    INNER JOIN users u ON u.id = fr.faculty_user_id
    LEFT JOIN profiles pr ON pr.user_id = u.id
    WHERE fr.project_id = ? AND fr.faculty_user_id = ?
    LIMIT 1`,
    [projectId, facultyUserId],
  );

  return row;
}

export async function listWorkspaceUsers() {
  return queryRows(
    `SELECT
      u.id,
      u.email,
      u.created_at,
      p.id AS profile_id,
      COALESCE(p.display_name, tm.name, u.email) AS display_name,
      COALESCE(p.role, 'student') AS role,
      COALESCE(p.cluster, tm.cluster, 'all') AS cluster,
      COALESCE(tm.project_count, 0) AS project_count
    FROM users u
    LEFT JOIN profiles p ON p.user_id = u.id
    LEFT JOIN team_members tm ON tm.user_id = u.id
    ORDER BY u.created_at DESC`,
  );
}

export async function updateUserRole(targetUserId, nextRole, adminUserId) {
  const cleanRole = normalizeRole(nextRole);

  if (!targetUserId) {
    throw new Error("target user id is required.");
  }

  if (targetUserId === adminUserId) {
    const err = new Error("Admins cannot change their own role.");
    err.code = "FORBIDDEN";
    throw err;
  }

  const user = await findUserById(targetUserId);
  if (!user) {
    const err = new Error("User not found.");
    err.code = "NOT_FOUND";
    throw err;
  }

  const updatedAt = nowIso();
  await execute("UPDATE profiles SET role = ?, updated_at = ? WHERE user_id = ?", [cleanRole, updatedAt, targetUserId]);
  await execute(
    "UPDATE team_members SET role = ?, updated_at = ? WHERE user_id = ?",
    [cleanRole.charAt(0).toUpperCase() + cleanRole.slice(1), updatedAt, targetUserId],
  );

  await logAdminAction("role_changed", adminUserId, {
    targetUserId,
    details: { next_role: cleanRole },
  });

  return queryOne(
    `SELECT
      u.id,
      u.email,
      u.created_at,
      p.id AS profile_id,
      COALESCE(p.display_name, tm.name, u.email) AS display_name,
      COALESCE(p.role, 'student') AS role,
      COALESCE(p.cluster, tm.cluster, 'all') AS cluster,
      COALESCE(tm.project_count, 0) AS project_count
    FROM users u
    LEFT JOIN profiles p ON p.user_id = u.id
    LEFT JOIN team_members tm ON tm.user_id = u.id
    WHERE u.id = ?
    LIMIT 1`,
    [targetUserId],
  );
}

export async function listAdminActions() {
  const rows = await queryRows(
    `SELECT
      aa.*,
      COALESCE(admin_profile.display_name, admin_user.email) AS admin_name,
      admin_user.email AS admin_email,
      COALESCE(target_profile.display_name, target_user.email) AS target_user_name,
      target_user.email AS target_user_email,
      project.title AS target_project_title
    FROM admin_actions aa
    INNER JOIN users admin_user ON admin_user.id = aa.admin_user_id
    LEFT JOIN profiles admin_profile ON admin_profile.user_id = admin_user.id
    LEFT JOIN users target_user ON target_user.id = aa.target_user_id
    LEFT JOIN profiles target_profile ON target_profile.user_id = target_user.id
    LEFT JOIN projects project ON project.id = aa.target_project_id
    ORDER BY aa.created_at DESC`,
  );
  return rows.map(mapAdminAction);
}

export async function createProjectVersion(input, submittedBy) {
  const projectId = String(input.project_id || "");
  if (!projectId) {
    throw new Error("project_id is required.");
  }

  const project = await queryOne("SELECT id FROM projects WHERE id = ?", [projectId]);
  if (!project) {
    const err = new Error("Project not found.");
    err.code = "NOT_FOUND";
    throw err;
  }

  const latest = await queryOne("SELECT version_number FROM project_versions WHERE project_id = ? ORDER BY version_number DESC LIMIT 1", [projectId]);
  const versionNumber = latest ? Number(latest.version_number) + 1 : 2;
  const id = crypto.randomUUID();
  const now = nowIso();

  await execute(
    `INSERT INTO project_versions (
      id, project_id, version_number, year, team, improvements, motivation, approach,
      challenges, tips, outcome, tags, github_url, demo_url, document_url, submitted_by,
      created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      projectId,
      versionNumber,
      Number.parseInt(input.year, 10) || new Date().getFullYear(),
      String(input.team || "").trim(),
      input.improvements || null,
      input.motivation || null,
      input.approach || null,
      input.challenges || null,
      input.tips || null,
      String(input.outcome || "prototype"),
      serializeArray(Array.isArray(input.tags) ? input.tags : []),
      input.github_url || null,
      input.demo_url || null,
      input.document_url || null,
      submittedBy || null,
      now,
      now,
    ],
  );

  const created = await queryOne("SELECT * FROM project_versions WHERE id = ?", [id]);
  return mapVersion(created);
}

export async function updateProfileDisplayName(profileId, displayName, authUserId) {
  const profile = await findProfileById(profileId);
  if (!profile) {
    const err = new Error("Profile not found.");
    err.code = "NOT_FOUND";
    throw err;
  }

  if (profile.user_id !== authUserId) {
    const err = new Error("You can only edit your own profile.");
    err.code = "FORBIDDEN";
    throw err;
  }

  const cleanName = String(displayName || "").trim();
  if (!cleanName) {
    throw new Error("Display name is required.");
  }

  const updatedAt = nowIso();
  await execute("UPDATE profiles SET display_name = ?, updated_at = ? WHERE id = ?", [cleanName, updatedAt, profileId]);
  await execute("UPDATE team_members SET name = ?, updated_at = ? WHERE user_id = ?", [cleanName, updatedAt, authUserId]);

  return findProfileById(profileId);
}
