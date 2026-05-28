import { useState, useEffect, useCallback } from "react";
import {
  apiGetAdminActions,
  apiGetAdminUsers,
  apiGetFacultyReviews,
  apiCreateProject,
  apiCreateProjectVersion,
  apiSaveFacultyReview,
  apiGetPatterns,
  apiGetProjectVersions,
  apiGetProjects,
  apiGetSession,
  apiGetTeamMembers,
  apiGetInviteRequirements,
  apiInviteTeamMember,
  apiSignIn,
  apiSignOut,
  apiSignUp,
  apiUpdateAdminUserRole,
  apiUpdateProfileDisplayName,
  apiUploadDocument,
  clearStoredToken,
} from "@/lib/api";

export function useProjects() {
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);

  const fetchProjects = async () => {
    try {
      const data = await apiGetProjects();
      setProjects(data);
    } catch {
      setProjects([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchProjects(); }, []);

  return { projects, loading, refetch: fetchProjects };
}

export function usePatterns() {
  const [patterns, setPatterns] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiGetPatterns()
      .then((data) => {
        setPatterns(data);
      })
      .catch(() => {
        setPatterns([]);
      })
      .finally(() => {
        setLoading(false);
      });
  }, []);

  return { patterns, loading };
}

export function useTeamMembers() {
  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(true);

  const fetchMembers = async () => {
    try {
      const data = await apiGetTeamMembers();
      setMembers(data);
    } catch {
      setMembers([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchMembers(); }, []);

  return { members, loading, refetch: fetchMembers };
}

export function useFacultyReviews() {
  const [reviews, setReviews] = useState([]);
  const [loading, setLoading] = useState(true);

  const fetchReviews = async () => {
    try {
      const data = await apiGetFacultyReviews();
      setReviews(data);
    } catch {
      setReviews([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchReviews(); }, []);

  return { reviews, loading, refetch: fetchReviews };
}

export function useAdminUsers() {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);

  const fetchUsers = async () => {
    try {
      const data = await apiGetAdminUsers();
      setUsers(data);
    } catch {
      setUsers([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchUsers(); }, []);

  return { users, loading, refetch: fetchUsers };
}

export function useAdminActions() {
  const [actions, setActions] = useState([]);
  const [loading, setLoading] = useState(true);

  const fetchActions = async () => {
    try {
      const data = await apiGetAdminActions();
      setActions(data);
    } catch {
      setActions([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchActions(); }, []);

  return { actions, loading, refetch: fetchActions };
}

export function useProjectVersions(projectId) {
  const [versions, setVersions] = useState([]);
  const [loading, setLoading] = useState(false);

  const fetchVersions = useCallback(async () => {
    if (!projectId) return;
    setLoading(true);
    try {
      const data = await apiGetProjectVersions(projectId);
      setVersions(data);
    } catch {
      setVersions([]);
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => { fetchVersions(); }, [fetchVersions]);

  return { versions, loading, refetch: fetchVersions };
}

export async function submitProjectVersion(versionData, userId) {
  try {
    const data = await apiCreateProjectVersion({
      project_id: versionData.projectId,
      year: parseInt(versionData.year, 10),
      team: versionData.team,
      improvements: versionData.improvements,
      motivation: versionData.motivation,
      approach: versionData.approach,
      challenges: versionData.challenges || null,
      tips: versionData.tips || null,
      outcome: versionData.outcome || "prototype",
      tags: versionData.tags || [],
      github_url: versionData.github_url,
      demo_url: versionData.demo_url,
      submitted_by: userId,
    });
    return { data, error: null };
  } catch (error) {
    return { data: null, error };
  }
}

export function useAuth() {
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;

    apiGetSession()
      .then(({ user: sessionUser, profile: sessionProfile }) => {
        if (!mounted) return;
        setUser(sessionUser || null);
        setProfile(sessionProfile || null);
      })
      .catch(() => {
        if (!mounted) return;
        clearStoredToken();
        setUser(null);
        setProfile(null);
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });

    return () => {
      mounted = false;
    };
  }, []);

  const signUp = async (email, password, metadata) => {
    try {
      const data = await apiSignUp({
        email,
        password,
        options: { data: metadata, emailRedirectTo: window.location.origin },
      });
      setUser(data.user || null);
      setProfile(data.profile || null);
      return { data, error: null };
    } catch (error) {
      return { data: null, error };
    }
  };

  const signIn = async (email, password) => {
    try {
      const data = await apiSignIn({ email, password });
      setUser(data.user || null);
      setProfile(data.profile || null);
      return { data, error: null };
    } catch (error) {
      return { data: null, error };
    }
  };

  const signOut = async () => {
    await apiSignOut();
    setUser(null);
    setProfile(null);
  };

  return { user, profile, loading, signUp, signIn, signOut };
}

export async function submitProject(projectData, userId) {
  let document_url = null;
  if (projectData.pdfFile) {
    try {
      document_url = await apiUploadDocument(projectData.pdfFile);
    } catch (error) {
      return { data: null, error };
    }
  }

  try {
    const data = await apiCreateProject({
      title: projectData.title,
      team: projectData.team,
      faculty_guide_name: projectData.facultyGuideName || null,
      year: parseInt(projectData.year, 10),
      cluster: projectData.cluster === "other"
        ? (projectData.customCluster || "other").toLowerCase().replace(/\s+/g, "-")
        : projectData.cluster,
      tags: projectData.tags,
      motivation: projectData.motivation,
      approach: projectData.approach,
      challenges: projectData.challenges || null,
      tips: projectData.tips || null,
      outcome: projectData.outcome,
      github_url: projectData.github,
      demo_url: projectData.demo,
      document_url,
      graph_x: Math.random() * 500 + 80,
      graph_y: Math.random() * 500 + 80,
      submitted_by: userId,
    });
    return { data, error: null };
  } catch (error) {
    return { data: null, error };
  }
}

export async function updateProfileDisplayName(profileId, displayName) {
  const data = await apiUpdateProfileDisplayName(profileId, displayName);
  return data;
}

export async function saveFacultyReview(reviewInput) {
  return apiSaveFacultyReview(reviewInput);
}

export async function inviteTeamMember(email, role) {
  return apiInviteTeamMember({ email, role });
}

export async function getInviteRequirements() {
  return apiGetInviteRequirements();
}

export async function updateWorkspaceUserRole(userId, role) {
  return apiUpdateAdminUserRole(userId, role);
}
