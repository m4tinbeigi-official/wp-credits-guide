(function () {
  const CFG = window.WP_CREDITS_CONFIG;
  const STORAGE_SESSION = "wpcredits_session";
  const STORAGE_USER_DATA_PREFIX = "wpcredits_user_data_";
  const STORAGE_LOCAL_STUDENTS = "wpcredits_local_students_cache";
  const STORAGE_LOCAL_CONTENT = "wpcredits_local_content_cache";

  function encodeBase64Utf8(str) {
    const bytes = new TextEncoder().encode(str);
    let bin = "";
    for (let i = 0; i < bytes.length; i += 1) {
      bin += String.fromCharCode(bytes[i]);
    }
    return btoa(bin);
  }

  function decodeBase64Utf8(b64) {
    const bin = atob(b64.replace(/\s/g, ""));
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) {
      bytes[i] = bin.charCodeAt(i);
    }
    return new TextDecoder().decode(bytes);
  }

  function isAdminLogin(login) {
    if (!login) return false;
    return CFG.ADMIN_LOGINS.map((l) => l.toLowerCase()).includes(login.toLowerCase());
  }

  function getSession() {
    try {
      const raw = localStorage.getItem(STORAGE_SESSION);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  function saveSession(session) {
    if (!session) {
      localStorage.removeItem(STORAGE_SESSION);
      return;
    }
    localStorage.setItem(STORAGE_SESSION, JSON.stringify(session));
  }

  function getAuthHeaders(token) {
    const headers = {
      Accept: "application/vnd.github+json"
    };
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
    return headers;
  }

  async function loginWithToken(token) {
    const cleanToken = (token || "").trim();
    if (!cleanToken) throw new Error("Please enter a valid GitHub token.");

    const res = await fetch("https://api.github.com/user", {
      headers: getAuthHeaders(cleanToken)
    });
    if (!res.ok) {
      throw new Error("GitHub authentication failed. Please check your token and try again.");
    }
    const profile = await res.json();
    const session = {
      mode: "github_token",
      login: profile.login,
      name: profile.name || profile.login,
      avatarUrl: profile.avatar_url || `https://github.com/${profile.login}.png?size=80`,
      profileUrl: profile.html_url || `https://github.com/${profile.login}`,
      token: cleanToken,
      isAdmin: isAdminLogin(profile.login),
      loggedInAt: new Date().toISOString()
    };
    saveSession(session);
    return session;
  }

  async function loginWithUsername(username) {
    const clean = (username || "").trim().replace(/^@/, "");
    if (!/^[a-zA-Z0-9-]{1,39}$/.test(clean)) {
      throw new Error("Please enter a valid GitHub username.");
    }

    let profile = {
      login: clean,
      name: clean,
      avatar_url: `https://github.com/${clean}.png?size=80`,
      html_url: `https://github.com/${clean}`
    };

    try {
      const res = await fetch(`https://api.github.com/users/${encodeURIComponent(clean)}`, {
        headers: getAuthHeaders()
      });
      if (res.ok) {
        const fetched = await res.json();
        profile = {
          login: fetched.login || clean,
          name: fetched.name || fetched.login || clean,
          avatar_url: fetched.avatar_url || profile.avatar_url,
          html_url: fetched.html_url || profile.html_url
        };
      }
    } catch {
      // Fallback to basic profile if GitHub API is unreachable or rate-limited
    }

    const session = {
      mode: "github_username",
      login: profile.login,
      name: profile.name,
      avatarUrl: profile.avatar_url,
      profileUrl: profile.html_url,
      token: "",
      isAdmin: isAdminLogin(profile.login),
      loggedInAt: new Date().toISOString()
    };
    saveSession(session);
    return session;
  }

  function startOAuthLogin() {
    if (!CFG.OAUTH_PROXY_URL) {
      throw new Error("OAuth proxy URL is not configured in config.js.");
    }
    const redirect = encodeURIComponent(window.location.href.split("?")[0]);
    window.location.href = `${CFG.OAUTH_PROXY_URL}/login?redirect=${redirect}`;
  }

  async function handleOAuthCallbackIfPresent() {
    const params = new URLSearchParams(window.location.search);
    const token = params.get("gh_token");
    if (!token) return null;
    try {
      const session = await loginWithToken(token);
      params.delete("gh_token");
      const nextUrl =
        window.location.pathname + (params.toString() ? `?${params.toString()}` : "") + window.location.hash;
      window.history.replaceState({}, document.title, nextUrl);
      return session;
    } catch {
      return null;
    }
  }

  function logout() {
    saveSession(null);
  }

  function getUserLocalKey(login) {
    return STORAGE_USER_DATA_PREFIX + (login || "guest").toLowerCase();
  }

  function loadUserProgress(login) {
    const key = getUserLocalKey(login);
    try {
      const raw = localStorage.getItem(key);
      if (raw) return JSON.parse(raw);
    } catch {
      // ignore parse errors
    }
    return {
      checks: { "50": {}, "150": {} },
      hours: { "50": {}, "150": {} },
      readModules: {},
      pendingStage: null,
      notes: "",
      updatedAt: null
    };
  }

  function saveUserProgress(login, data) {
    const key = getUserLocalKey(login);
    data.updatedAt = new Date().toISOString();
    localStorage.setItem(key, JSON.stringify(data));
    return data;
  }

  async function fetchRepoJson(path, token) {
    // Prefer GitHub API when authenticated (always fresh, bypasses Pages CDN cache)
    if (token) {
      try {
        const apiUrl = `https://api.github.com/repos/${CFG.REPO_OWNER}/${CFG.REPO_NAME}/contents/${path}?ref=${CFG.DEFAULT_BRANCH}`;
        const res = await fetch(apiUrl, { headers: getAuthHeaders(token) });
        if (res.ok) {
          const file = await res.json();
          const parsed = JSON.parse(decodeBase64Utf8(file.content));
          return { data: parsed, sha: file.sha, source: "github_api" };
        }
      } catch {
        // fallback below
      }
    }

    // Public GitHub Pages static fetch with cache-buster
    const staticUrl = `./${path}?v=${Date.now()}`;
    const res = await fetch(staticUrl);
    if (!res.ok) throw new Error(`Failed to fetch ${path}`);
    const parsed = await res.json();
    return { data: parsed, sha: null, source: "pages" };
  }

  async function loadStudentsRegistry(token) {
    try {
      const result = await fetchRepoJson(CFG.STUDENTS_PATH, token);
      localStorage.setItem(STORAGE_LOCAL_STUDENTS, JSON.stringify(result.data));
      return result;
    } catch {
      try {
        const cached = localStorage.getItem(STORAGE_LOCAL_STUDENTS);
        if (cached) {
          return { data: JSON.parse(cached), sha: null, source: "local_cache" };
        }
      } catch {
        // ignore
      }
      return {
        data: { version: 1, updatedAt: new Date().toISOString(), students: {} },
        sha: null,
        source: "fallback"
      };
    }
  }

  async function loadStudyContent(token) {
    try {
      const result = await fetchRepoJson(CFG.CONTENT_PATH, token);
      localStorage.setItem(STORAGE_LOCAL_CONTENT, JSON.stringify(result.data));
      return result;
    } catch {
      try {
        const cached = localStorage.getItem(STORAGE_LOCAL_CONTENT);
        if (cached) {
          return { data: JSON.parse(cached), sha: null, source: "local_cache" };
        }
      } catch {
        // ignore
      }
      return {
        data: { version: 1, updatedAt: new Date().toISOString(), modules: [] },
        sha: null,
        source: "fallback"
      };
    }
  }

  async function commitRepoJson(path, data, message, token) {
    if (!token) {
      throw new Error("Admin GitHub Token is required to save changes directly to the repository.");
    }
    const apiUrl = `https://api.github.com/repos/${CFG.REPO_OWNER}/${CFG.REPO_NAME}/contents/${path}`;

    // Always read current sha to avoid 409 conflicts
    let sha = null;
    const getRes = await fetch(`${apiUrl}?ref=${CFG.DEFAULT_BRANCH}`, {
      headers: getAuthHeaders(token)
    });
    if (getRes.ok) {
      const existing = await getRes.json();
      sha = existing.sha;
    }

    const body = {
      message,
      content: encodeBase64Utf8(JSON.stringify(data, null, 2) + "\n"),
      branch: CFG.DEFAULT_BRANCH
    };
    if (sha) body.sha = sha;

    const putRes = await fetch(apiUrl, {
      method: "PUT",
      headers: {
        ...getAuthHeaders(token),
        "Content-Type": "application/json"
      },
      body: JSON.stringify(body)
    });

    if (!putRes.ok) {
      const err = await putRes.json().catch(() => ({}));
      throw new Error(err.message || `GitHub API error (${putRes.status})`);
    }
    return putRes.json();
  }

  function saveLocalStudentsCache(data) {
    localStorage.setItem(STORAGE_LOCAL_STUDENTS, JSON.stringify(data));
  }

  function saveLocalContentCache(data) {
    localStorage.setItem(STORAGE_LOCAL_CONTENT, JSON.stringify(data));
  }

  async function saveStudentsRegistry(data, message, token) {
    data.updatedAt = new Date().toISOString();
    saveLocalStudentsCache(data);
    return commitRepoJson(CFG.STUDENTS_PATH, data, message, token);
  }

  async function saveStudyContent(data, message, token) {
    data.updatedAt = new Date().toISOString();
    saveLocalContentCache(data);
    return commitRepoJson(CFG.CONTENT_PATH, data, message, token);
  }

  function buildUnlockIssueUrl({ login, name, track, requestedStage, hours, notes }) {
    const title = `[Stage Unlock Request] @${login} -> Stage ${requestedStage}`;
    const payload = {
      login,
      name: name || login,
      track,
      requestedStage,
      hoursLogged: hours,
      notes: notes || "",
      submittedAt: new Date().toISOString()
    };
    const body = [
      `Hello admin (@${CFG.ADMIN_LOGINS[0]}),`,
      "",
      `I have completed Stage ${requestedStage - 1} and would like to request access to **Stage ${requestedStage}**.`,
      "",
      `- **GitHub:** @${login}`,
      `- **Track:** ${track === "50" ? "50 Hours" : "150+ Hours"}`,
      `- **Hours Logged:** ${hours}h`,
      notes ? `- **Notes:** ${notes}` : "",
      "",
      "```json",
      JSON.stringify(payload, null, 2),
      "```"
    ]
      .filter(Boolean)
      .join("\n");

    const params = new URLSearchParams({
      title,
      body,
      labels: "stage-request"
    });
    return `https://github.com/${CFG.REPO_OWNER}/${CFG.REPO_NAME}/issues/new?${params.toString()}`;
  }

  async function submitUnlockRequestIssue(session, details) {
    const title = `[Stage Unlock Request] @${details.login} -> Stage ${details.requestedStage}`;
    const payload = {
      login: details.login,
      name: details.name || details.login,
      track: details.track,
      requestedStage: details.requestedStage,
      hoursLogged: details.hours,
      notes: details.notes || "",
      submittedAt: new Date().toISOString()
    };
    const body = [
      `Hello admin (@${CFG.ADMIN_LOGINS[0]}),`,
      "",
      `I have completed Stage ${details.requestedStage - 1} and would like to request access to **Stage ${details.requestedStage}**.`,
      "",
      `- **GitHub:** @${details.login}`,
      `- **Track:** ${details.track === "50" ? "50 Hours" : "150+ Hours"}`,
      `- **Hours Logged:** ${details.hours}h`,
      details.notes ? `- **Notes:** ${details.notes}` : "",
      "",
      "```json",
      JSON.stringify(payload, null, 2),
      "```"
    ]
      .filter(Boolean)
      .join("\n");

    if (session && session.token) {
      try {
        const res = await fetch(`https://api.github.com/repos/${CFG.REPO_OWNER}/${CFG.REPO_NAME}/issues`, {
          method: "POST",
          headers: {
            ...getAuthHeaders(session.token),
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            title,
            body,
            labels: ["stage-request"]
          })
        });
        if (res.ok) {
          const issue = await res.json();
          return { created: true, url: issue.html_url, number: issue.number };
        }
      } catch {
        // Fallback to opening pre-filled GitHub Issue URL
      }
    }

    return {
      created: false,
      url: buildUnlockIssueUrl(details)
    };
  }

  async function fetchPendingIssueRequests(token) {
    try {
      const url = `https://api.github.com/repos/${CFG.REPO_OWNER}/${CFG.REPO_NAME}/issues?state=open&per_page=50`;
      const res = await fetch(url, { headers: getAuthHeaders(token) });
      if (!res.ok) return [];
      const issues = await res.json();
      const requests = [];
      issues.forEach((issue) => {
        if (issue.pull_request) return;
        if (!/\[Stage Unlock Request\]/i.test(issue.title)) return;
        const jsonMatch = (issue.body || "").match(/```json\s*([\s\S]*?)\s*```/);
        let parsed = null;
        if (jsonMatch) {
          try {
            parsed = JSON.parse(jsonMatch[1]);
          } catch {
            parsed = null;
          }
        }
        requests.push({
          issueNumber: issue.number,
          issueUrl: issue.html_url,
          author: issue.user?.login || parsed?.login || "unknown",
          avatarUrl: issue.user?.avatar_url || "",
          title: issue.title,
          createdAt: issue.created_at,
          payload: parsed || {
            login: issue.user?.login || "unknown",
            requestedStage: 2,
            track: "150",
            hoursLogged: 0,
            notes: ""
          }
        });
      });
      return requests;
    } catch {
      return [];
    }
  }

  async function closeIssue(issueNumber, comment, token) {
    if (!token) return false;
    try {
      if (comment) {
        await fetch(
          `https://api.github.com/repos/${CFG.REPO_OWNER}/${CFG.REPO_NAME}/issues/${issueNumber}/comments`,
          {
            method: "POST",
            headers: {
              ...getAuthHeaders(token),
              "Content-Type": "application/json"
            },
            body: JSON.stringify({ body: comment })
          }
        );
      }
      const res = await fetch(
        `https://api.github.com/repos/${CFG.REPO_OWNER}/${CFG.REPO_NAME}/issues/${issueNumber}`,
        {
          method: "PATCH",
          headers: {
            ...getAuthHeaders(token),
            "Content-Type": "application/json"
          },
          body: JSON.stringify({ state: "closed" })
        }
      );
      return res.ok;
    } catch {
      return false;
    }
  }

  function downloadJsonFile(filename, data) {
    const blob = new Blob([JSON.stringify(data, null, 2) + "\n"], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  window.WP_CREDITS_AUTH = {
    isAdminLogin,
    getSession,
    loginWithToken,
    loginWithUsername,
    startOAuthLogin,
    handleOAuthCallbackIfPresent,
    logout,
    loadUserProgress,
    saveUserProgress,
    loadStudentsRegistry,
    saveStudentsRegistry,
    saveLocalStudentsCache,
    loadStudyContent,
    saveStudyContent,
    saveLocalContentCache,
    submitUnlockRequestIssue,
    buildUnlockIssueUrl,
    fetchPendingIssueRequests,
    closeIssue,
    downloadJsonFile
  };
})();
