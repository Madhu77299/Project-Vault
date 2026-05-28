const API_BASE_URL = (import.meta.env.VITE_API_URL || "http://localhost:3302/api").replace(/\/+$/, "");
const TOKEN_KEY = "ideagraph_token";

export function getStoredToken() {
  return localStorage.getItem(TOKEN_KEY);
}

export function setStoredToken(token) {
  if (!token) return;
  localStorage.setItem(TOKEN_KEY, token);
}

export function clearStoredToken() {
  localStorage.removeItem(TOKEN_KEY);
}

async function request(path, options = {}) {
  const {
    method = "GET",
    body,
    headers = {},
    auth = true,
    isFormData = false,
  } = options;

  const token = getStoredToken();
  const finalHeaders = { ...headers };

  if (!isFormData) {
    finalHeaders["Content-Type"] = "application/json";
  }

  if (auth && token) {
    finalHeaders.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    method,
    headers: finalHeaders,
    body: isFormData ? body : body ? JSON.stringify(body) : undefined,
  });

  let payload = {};
  try {
    payload = await response.json();
  } catch {
    payload = {};
  }

  if (!response.ok) {
    throw new Error(payload.error || `Request failed with status ${response.status}`);
  }

  return payload;
}

export async function apiSignUp(input) {
  const payload = await request("/auth/signup", { method: "POST", body: input, auth: false });
  if (payload.token) {
    setStoredToken(payload.token);
  }
  return payload;
}

export async function apiSignIn(input) {
  const payload = await request("/auth/signin", { method: "POST", body: input, auth: false });
  if (payload.token) {
    setStoredToken(payload.token);
  }
  return payload;
}

export async function apiSignOut() {
  try {
    await request("/auth/signout", { method: "POST", auth: false });
  } finally {
    clearStoredToken();
  }
}

export async function apiGetSession() {
  return request("/auth/session");
}

export async function apiGetProjects() {
  const payload = await request("/projects");
  return payload.data || [];
}

export async function apiCreateProject(input) {
  const payload = await request("/projects", { method: "POST", body: input });
  return payload.data;
}

export async function apiGetPatterns() {
  const payload = await request("/patterns");
  return payload.data || [];
}

export async function apiGetTeamMembers() {
  const payload = await request("/team-members");
  return payload.data || [];
}

export async function apiGetFacultyReviews() {
  const payload = await request("/faculty/reviews");
  return payload.data || [];
}

export async function apiSaveFacultyReview(input) {
  const payload = await request("/faculty/reviews", { method: "POST", body: input });
  return payload.data;
}

export async function apiInviteTeamMember(input) {
  return request("/team-members/invite", { method: "POST", body: input });
}

export async function apiGetInviteRequirements() {
  return request("/team-members/invite-requirements");
}

export async function apiGetProjectVersions(projectId) {
  const payload = await request(`/project-versions?project_id=${encodeURIComponent(projectId)}`);
  return payload.data || [];
}

export async function apiCreateProjectVersion(input) {
  const payload = await request("/project-versions", { method: "POST", body: input });
  return payload.data;
}

export async function apiUpdateProfileDisplayName(profileId, displayName) {
  const payload = await request(`/profiles/${profileId}`, {
    method: "PUT",
    body: { display_name: displayName },
  });
  return payload.data;
}

export async function apiGetAdminUsers() {
  const payload = await request("/admin/users");
  return payload.data || [];
}

export async function apiUpdateAdminUserRole(userId, role) {
  const payload = await request(`/admin/users/${encodeURIComponent(userId)}/role`, {
    method: "PUT",
    body: { role },
  });
  return payload.data;
}

export async function apiGetAdminActions() {
  const payload = await request("/admin/actions");
  return payload.data || [];
}

export async function apiUploadDocument(file) {
  const formData = new FormData();
  formData.append("file", file);
  const payload = await request("/upload", {
    method: "POST",
    body: formData,
    isFormData: true,
  });
  return payload.url;
}
