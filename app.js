(function () {
  const CFG = window.WP_CREDITS_CONFIG;
  const I18N = window.WP_CREDITS_I18N;
  const AUTH = window.WP_CREDITS_AUTH;

  const STORAGE_LANG = "wpcredits_lang";
  const STORAGE_TRACK = "wpcredits_track";

  const CHECKLIST_LINKS = {
    ob_profile: { url: "https://login.wordpress.org/register", label: { fa: "ساخت پروفایل", en: "Register profile", es: "Crear perfil" } },
    ob_slack: { url: "https://make.wordpress.org/chat/", label: { fa: "ورود به Slack", en: "Join Slack", es: "Unirse a Slack" } },
    ob_oss: { url: "https://learn.wordpress.org/course/open-source-basics-and-wordpress/", label: { fa: "لینک دوره", en: "Open course", es: "Abrir curso" } },
    ob_decisions: { url: "https://learn.wordpress.org/course/how-decisions-are-made-in-the-wordpress-project/", label: { fa: "لینک دوره", en: "Open course", es: "Abrir curso" } },
    ob_conflict: { url: "https://learn.wordpress.org/course/basic-principles-of-conflict-resolution/", label: { fa: "لینک دوره", en: "Open course", es: "Abrir curso" } },
    ob_etiquette: { url: "https://learn.wordpress.org/course/community-meeting-etiquette/", label: { fa: "لینک دوره", en: "Open course", es: "Abrir curso" } },
    ob_voice: { url: "https://learn.wordpress.org/course/writing-in-the-wordpress-voice/", label: { fa: "لینک دوره", en: "Open course", es: "Abrir curso" } },
    ob_user_level: { url: "https://learn.wordpress.org/course/beginner-wordpress-user/", label: { fa: "دوره کاربر مبتدی+", en: "User courses", es: "Cursos de usuario" } },
    pr_teams: { url: "https://make.wordpress.org/", label: { fa: "مشاهده تیم‌ها", en: "Explore teams", es: "Ver equipos" } }
  };

  let currentLang = localStorage.getItem(STORAGE_LANG) || CFG.DEFAULT_LANG || "en";
  if (!I18N[currentLang]) currentLang = "en";

  let currentTrack = localStorage.getItem(STORAGE_TRACK) || "150";
  if (currentTrack !== "50" && currentTrack !== "150") currentTrack = "150";

  let session = AUTH.getSession();
  let studentsRegistry = { version: 1, updatedAt: "", students: {} };
  let contentData = { version: 1, updatedAt: "", modules: [] };
  let pendingIssues = [];
  let activeReaderModuleId = null;

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function renderSimpleMarkdown(md) {
    const lines = String(md || "").split(/\r?\n/);
    let html = "";
    let inUl = false;
    let inOl = false;

    const closeLists = () => {
      if (inUl) {
        html += "</ul>";
        inUl = false;
      }
      if (inOl) {
        html += "</ol>";
        inOl = false;
      }
    };

    const formatInline = (text) => {
      let s = escapeHtml(text);
      s = s.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
      s = s.replace(/`([^`]+)`/g, "<code>$1</code>");
      s = s.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
      return s;
    };

    lines.forEach((rawLine) => {
      const line = rawLine.trim();
      if (!line) {
        closeLists();
        return;
      }
      if (line.startsWith("### ")) {
        closeLists();
        html += `<h3>${formatInline(line.slice(4))}</h3>`;
      } else if (line.startsWith("## ")) {
        closeLists();
        html += `<h3>${formatInline(line.slice(3))}</h3>`;
      } else if (/^[-*]\s+/.test(line)) {
        if (inOl) {
          html += "</ol>";
          inOl = false;
        }
        if (!inUl) {
          html += "<ul>";
          inUl = true;
        }
        html += `<li>${formatInline(line.replace(/^[-*]\s+/, ""))}</li>`;
      } else if (/^\d+\.\s+/.test(line)) {
        if (inUl) {
          html += "</ul>";
          inUl = false;
        }
        if (!inOl) {
          html += "<ol>";
          inOl = true;
        }
        html += `<li>${formatInline(line.replace(/^\d+\.\s+/, ""))}</li>`;
      } else {
        closeLists();
        html += `<p>${formatInline(line)}</p>`;
      }
    });

    closeLists();
    return html;
  }

  function localizedField(obj, fallback = "") {
    if (!obj) return fallback;
    if (typeof obj === "string") return obj;
    return obj[currentLang] || obj.en || obj.fa || fallback;
  }

  function getActiveUserKey() {
    return session ? session.login.toLowerCase() : "guest";
  }

  function getUserProgress() {
    return AUTH.loadUserProgress(getActiveUserKey());
  }

  function updateUserProgress(mutator) {
    const data = getUserProgress();
    if (!data.checks) data.checks = { "50": {}, "150": {} };
    if (!data.hours) data.hours = { "50": {}, "150": {} };
    if (!data.readModules) data.readModules = {};
    mutator(data);
    AUTH.saveUserProgress(getActiveUserKey(), data);
    return data;
  }

  function getTotalHoursForTrack(track) {
    const data = getUserProgress();
    const hoursMap = (data.hours && data.hours[track]) || {};
    const total = Object.values(hoursMap).reduce((sum, val) => {
      const n = parseFloat(val);
      return sum + (Number.isFinite(n) && n > 0 ? n : 0);
    }, 0);
    return Math.round(total * 10) / 10;
  }

  function getStudentRecord() {
    if (!session) {
      return {
        login: "guest",
        unlockedStage: 1,
        pendingStage: getUserProgress().pendingStage || null,
        completedStages: []
      };
    }
    const key = session.login.toLowerCase();
    const existing = studentsRegistry.students && studentsRegistry.students[key];
    if (session.isAdmin) {
      return Object.assign(
        {
          login: session.login,
          name: session.name,
          avatarUrl: session.avatarUrl,
          role: "admin",
          track: currentTrack,
          unlockedStage: CFG.STAGES.length,
          pendingStage: null,
          completedStages: CFG.STAGES.map((s) => s.id),
          hoursLogged: getTotalHoursForTrack(currentTrack)
        },
        existing || {},
        { unlockedStage: CFG.STAGES.length }
      );
    }
    if (existing) {
      return Object.assign({}, existing, {
        pendingStage: existing.pendingStage || getUserProgress().pendingStage || null
      });
    }
    return {
      login: session.login,
      name: session.name,
      avatarUrl: session.avatarUrl,
      role: "student",
      track: currentTrack,
      unlockedStage: 1,
      pendingStage: getUserProgress().pendingStage || null,
      completedStages: [],
      hoursLogged: getTotalHoursForTrack(currentTrack)
    };
  }

  // Language Selector Setup
  function populateLangSelect() {
    const select = document.getElementById("lang-select");
    select.innerHTML = "";
    CFG.LANGUAGES.forEach((lang) => {
      const opt = document.createElement("option");
      opt.value = lang.code;
      opt.textContent = `${lang.flag} ${lang.nativeName}`;
      opt.selected = lang.code === currentLang;
      select.appendChild(opt);
    });
  }

  function applyStaticStrings(t) {
    document.documentElement.lang = currentLang;
    document.documentElement.dir = t.dir || "ltr";

    document.querySelectorAll("[data-i18n]").forEach((el) => {
      const key = el.getAttribute("data-i18n");
      if (t[key]) {
        el.textContent = t[key];
      }
    });

    const langSelect = document.getElementById("lang-select");
    if (langSelect) langSelect.value = currentLang;

    document.querySelectorAll(".track-btn").forEach((btn) => {
      const active = btn.getAttribute("data-track") === currentTrack;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-selected", active ? "true" : "false");
    });

    const notesInput = document.getElementById("request-notes-input");
    if (notesInput && t.requestNotesPlaceholder) {
      notesInput.placeholder = t.requestNotesPlaceholder;
    }
  }

  function updateAuthUI() {
    const loginBtn = document.getElementById("open-login-btn");
    const badge = document.getElementById("user-badge");
    const avatar = document.getElementById("user-avatar");
    const nameEl = document.getElementById("user-name");
    const adminChip = document.getElementById("admin-chip");
    const guestBanner = document.getElementById("guest-banner");
    const navAdmin = document.getElementById("nav-admin-link");
    const adminSection = document.getElementById("admin-panel");
    const tokenNotice = document.getElementById("admin-token-notice");

    if (session) {
      loginBtn.classList.add("hidden");
      badge.classList.remove("hidden");
      avatar.src = session.avatarUrl || `https://github.com/${session.login}.png?size=64`;
      avatar.alt = session.login;
      nameEl.textContent = `@${session.login}`;
      guestBanner.classList.add("hidden");

      if (session.isAdmin) {
        adminChip.classList.remove("hidden");
        navAdmin.classList.remove("hidden");
        adminSection.classList.remove("hidden");
        tokenNotice.classList.toggle("hidden", Boolean(session.token));
      } else {
        adminChip.classList.add("hidden");
        navAdmin.classList.add("hidden");
        adminSection.classList.add("hidden");
      }
    } else {
      loginBtn.classList.remove("hidden");
      badge.classList.add("hidden");
      guestBanner.classList.remove("hidden");
      adminChip.classList.add("hidden");
      navAdmin.classList.add("hidden");
      adminSection.classList.add("hidden");
    }

    const oauthWrap = document.getElementById("oauth-btn-wrap");
    if (oauthWrap) {
      oauthWrap.classList.toggle("hidden", !CFG.OAUTH_PROXY_URL);
    }
  }

  // Render Sequential Learning Stages & Study Content
  function renderStages(t) {
    const grid = document.getElementById("stages-grid");
    const summary = document.getElementById("student-stage-summary");
    if (!grid) return;
    grid.innerHTML = "";

    const record = getStudentRecord();
    const unlockedStage = Number(record.unlockedStage) || 1;
    const pendingStage = Number(record.pendingStage) || null;
    const progress = getUserProgress();
    const modules = (contentData && contentData.modules) || [];

    summary.textContent = `${t.stageLabel} ${Math.min(unlockedStage, CFG.STAGES.length)} / ${CFG.STAGES.length}`;

    CFG.STAGES.forEach((stage) => {
      const isUnlocked = stage.id <= unlockedStage;
      const isCompleted = stage.id < unlockedStage || (record.completedStages || []).includes(stage.id);
      const isPending = pendingStage === stage.id + 1 && stage.id === unlockedStage;

      const card = document.createElement("article");
      let stateClass = "locked";
      let badgeText = t.stageStatusLocked;
      let badgeClass = "chip chip-locked";

      if (isCompleted && stage.id < unlockedStage) {
        stateClass = "completed";
        badgeText = t.stageStatusCompleted;
        badgeClass = "chip chip-success";
      } else if (isPending) {
        stateClass = "pending";
        badgeText = t.stageStatusPending;
        badgeClass = "chip chip-warning";
      } else if (isUnlocked) {
        stateClass = "unlocked";
        badgeText = t.stageStatusUnlocked;
        badgeClass = "chip";
      }

      card.className = `stage-card ${stateClass}`;

      const head = document.createElement("div");
      head.className = "stage-card-head";
      head.innerHTML = `
        <div class="stage-title-wrap">
          <span class="stage-num">${isCompleted && stage.id < unlockedStage ? "✓" : stage.id}</span>
          <h3>${escapeHtml(t.stageLabel)} ${stage.id}: ${escapeHtml((t.stageNames && t.stageNames[stage.id]) || stage.key)}</h3>
        </div>
        <span class="${badgeClass}">${escapeHtml(badgeText)}</span>
      `;
      card.appendChild(head);

      if (!isUnlocked) {
        const lockedBox = document.createElement("div");
        lockedBox.className = "stage-locked-box";
        lockedBox.textContent = `🔒 ${(t.stageLockedMsg || "Complete Stage {prev} and wait for Admin approval.").replace("{prev}", stage.id - 1)}`;
        card.appendChild(lockedBox);
        grid.appendChild(card);
        return;
      }

      const stageMods = modules
        .filter((m) => Number(m.stage) === stage.id)
        .sort((a, b) => (a.order || 0) - (b.order || 0));

      const modWrap = document.createElement("div");
      modWrap.className = "stage-modules";

      if (!stageMods.length) {
        const empty = document.createElement("p");
        empty.className = "field-hint";
        empty.textContent = t.noModulesYet;
        modWrap.appendChild(empty);
      } else {
        stageMods.forEach((mod) => {
          const isRead = Boolean(progress.readModules && progress.readModules[mod.id]);
          const item = document.createElement("div");
          item.className = "module-item";

          const itemHead = document.createElement("div");
          itemHead.className = "module-item-head";
          const h4 = document.createElement("h4");
          h4.textContent = localizedField(mod.title, "Untitled Module");
          itemHead.appendChild(h4);

          if (isRead) {
            const readChip = document.createElement("span");
            readChip.className = "chip chip-success";
            readChip.textContent = t.markedReadLabel;
            itemHead.appendChild(readChip);
          }

          const p = document.createElement("p");
          p.textContent = localizedField(mod.summary, "");

          const meta = document.createElement("div");
          meta.className = "module-meta";
          const readMin = document.createElement("span");
          readMin.textContent = (t.minutesRead || "{min} min read").replace("{min}", mod.readMinutes || 5);

          const openBtn = document.createElement("button");
          openBtn.type = "button";
          openBtn.className = "btn btn-secondary btn-sm";
          openBtn.textContent = t.readStudyBtn;
          openBtn.addEventListener("click", () => openStudyReader(mod));

          meta.appendChild(readMin);
          meta.appendChild(openBtn);

          item.appendChild(itemHead);
          item.appendChild(p);
          item.appendChild(meta);
          modWrap.appendChild(item);
        });
      }

      card.appendChild(modWrap);

      // Footer action to request next stage if this is the highest unlocked stage
      if (stage.id === unlockedStage && stage.id < CFG.STAGES.length) {
        const foot = document.createElement("div");
        foot.className = "stage-card-foot";

        if (isPending) {
          const span = document.createElement("span");
          span.className = "field-hint";
          span.textContent = `⏳ ${t.requestSentLabel}`;
          foot.appendChild(span);
        } else {
          const reqBtn = document.createElement("button");
          reqBtn.type = "button";
          reqBtn.className = "btn btn-primary btn-sm";
          reqBtn.textContent = t.requestNextBtn;
          reqBtn.addEventListener("click", () => {
            if (!session) {
              openModal("auth-modal");
              return;
            }
            openRequestModal(stage.id + 1);
          });
          foot.appendChild(reqBtn);
        }

        card.appendChild(foot);
      }

      grid.appendChild(card);
    });
  }

  function openStudyReader(mod) {
    const t = I18N[currentLang];
    activeReaderModuleId = mod.id;

    document.getElementById("reader-stage-badge").textContent = `${t.stageLabel} ${mod.stage}`;
    document.getElementById("reader-title").textContent = localizedField(mod.title, "Study Guide");
    document.getElementById("reader-meta").textContent = (t.minutesRead || "{min} min read").replace("{min}", mod.readMinutes || 5);
    document.getElementById("reader-body").innerHTML = renderSimpleMarkdown(localizedField(mod.body, ""));

    const resWrap = document.getElementById("reader-resources");
    if (mod.resources && mod.resources.length) {
      resWrap.classList.remove("hidden");
      resWrap.innerHTML =
        `<h4>${escapeHtml(t.resourcesHeading)}</h4><ul>` +
        mod.resources
          .map((r) => `<li><a href="${escapeHtml(r.url)}" target="_blank" rel="noopener">${escapeHtml(r.label)} ↗</a></li>`)
          .join("") +
        "</ul>";
    } else {
      resWrap.classList.add("hidden");
      resWrap.innerHTML = "";
    }

    const markBtn = document.getElementById("reader-mark-read-btn");
    const isRead = Boolean(getUserProgress().readModules?.[mod.id]);
    markBtn.textContent = isRead ? t.markedReadLabel : t.markReadBtn;
    markBtn.classList.toggle("btn-secondary", isRead);
    markBtn.classList.toggle("btn-primary", !isRead);

    openModal("reader-modal");
  }

  function openRequestModal(targetStage) {
    const t = I18N[currentLang];
    document.getElementById("request-target-stage").value = String(targetStage);
    document.getElementById("request-modal-title").textContent = (t.submitRequestTitle || "Request Access to Stage {stage}").replace(
      "{stage}",
      targetStage
    );
    document.getElementById("request-notes-input").value = "";
    document.getElementById("request-feedback").textContent = "";
    openModal("request-modal");
  }

  // Existing content renderers
  function renderRules(t) {
    const list = document.getElementById("rules-list");
    list.innerHTML = "";
    t.rules.forEach((rule) => {
      const li = document.createElement("li");
      li.textContent = rule;
      list.appendChild(li);
    });
  }

  function updateHoursTotal(items, hours) {
    const t = I18N[currentLang];
    const total = items.reduce((sum, item) => {
      const val = parseFloat(hours[item.id]);
      return sum + (Number.isFinite(val) && val > 0 ? val : 0);
    }, 0);
    const goal = currentTrack === "50" ? 50 : 150;
    const rounded = Math.round(total * 10) / 10;
    const label = (t.adminHoursLogged || "Hours logged: {logged} / {goal}h")
      .replace("{logged}", rounded)
      .replace("{goal}", goal);
    document.getElementById("hours-total").textContent = label;
  }

  function updateProgress(t, items, checks) {
    const total = items.length;
    const done = items.filter((item) => Boolean(checks[item.id])).length;
    const pct = total ? Math.round((done / total) * 100) : 0;

    document.getElementById("progress-label").textContent = t.progressText
      .replace("{done}", done)
      .replace("{total}", total)
      .replace("{pct}", pct);
    document.getElementById("progress-fill").style.width = pct + "%";
  }

  function renderChecklist(t) {
    const container = document.getElementById("checklist-container");
    container.innerHTML = "";

    const items = t.checklistItems.filter((item) => item.tracks.includes(currentTrack));
    const userData = getUserProgress();
    const checks = (userData.checks && userData.checks[currentTrack]) || {};
    const hours = (userData.hours && userData.hours[currentTrack]) || {};
    const unitLabel = currentLang === "fa" || currentLang === "ar" ? "س" : "h";

    ["onboarding", "project", "wrapup"].forEach((phaseKey) => {
      const phaseItems = items.filter((item) => item.phase === phaseKey);
      const card = document.createElement("article");
      card.className = "phase-card";

      const heading = document.createElement("h3");
      heading.textContent = t.phases[phaseKey];
      card.appendChild(heading);

      const ul = document.createElement("ul");
      ul.className = "check-list";

      phaseItems.forEach((item) => {
        const li = document.createElement("li");
        li.className = "check-row";

        const label = document.createElement("label");
        label.className = "check-item" + (checks[item.id] ? " done" : "");

        const checkbox = document.createElement("input");
        checkbox.type = "checkbox";
        checkbox.checked = Boolean(checks[item.id]);
        checkbox.addEventListener("change", () => {
          checks[item.id] = checkbox.checked;
          label.classList.toggle("done", checkbox.checked);
          updateUserProgress((d) => {
            d.checks[currentTrack] = checks;
          });
          updateProgress(t, items, checks);
        });

        const textWrap = document.createElement("span");
        const mainText = document.createElement("span");
        mainText.className = "check-text";
        mainText.textContent = item.text;
        textWrap.appendChild(mainText);

        if (item.note) {
          const note = document.createElement("span");
          note.className = "check-note";
          note.textContent = item.note;
          textWrap.appendChild(note);
        }

        const linkMeta = CHECKLIST_LINKS[item.id];
        if (linkMeta) {
          const a = document.createElement("a");
          a.className = "check-link";
          a.href = linkMeta.url;
          a.target = "_blank";
          a.rel = "noopener";
          a.textContent = (linkMeta.label[currentLang] || linkMeta.label.en) + " ↗";
          a.addEventListener("click", (e) => e.stopPropagation());
          textWrap.appendChild(a);
        }

        label.appendChild(checkbox);
        label.appendChild(textWrap);

        const hoursWrap = document.createElement("span");
        hoursWrap.className = "hours-wrap";

        const hoursInput = document.createElement("input");
        hoursInput.type = "number";
        hoursInput.min = "0";
        hoursInput.step = "0.5";
        hoursInput.className = "hours-input";
        hoursInput.placeholder = "0";
        hoursInput.value = hours[item.id] ?? "";
        hoursInput.addEventListener("input", () => {
          hours[item.id] = hoursInput.value;
          updateUserProgress((d) => {
            d.hours[currentTrack] = hours;
          });
          updateHoursTotal(items, hours);
        });

        const unit = document.createElement("span");
        unit.className = "hours-unit";
        unit.textContent = unitLabel;

        hoursWrap.appendChild(hoursInput);
        hoursWrap.appendChild(unit);

        li.appendChild(label);
        li.appendChild(hoursWrap);
        ul.appendChild(li);
      });

      card.appendChild(ul);
      container.appendChild(card);
    });

    updateProgress(t, items, checks);
    updateHoursTotal(items, hours);
  }

  function renderCompare(t) {
    const tbody = document.getElementById("compare-tbody");
    tbody.innerHTML = "";
    t.compareRows.forEach((row) => {
      const tr = document.createElement("tr");
      if (row.diff) tr.className = "diff-row";
      tr.innerHTML = `
        <td>${escapeHtml(row.phase)}</td>
        <td>${escapeHtml(row.lesson)}</td>
        <td class="col-check ${row.c50 ? "mark-yes" : "mark-no"}">${row.c50 ? "✓" : "—"}</td>
        <td class="col-check ${row.c150 ? "mark-yes" : "mark-no"}">${row.c150 ? "✓" : "—"}</td>
      `;
      tbody.appendChild(tr);
    });
  }

  function renderTeams(t) {
    const grid = document.getElementById("teams-grid");
    grid.innerHTML = "";
    t.teams.forEach((team) => {
      const card = document.createElement("article");
      card.className = "team-card";
      card.innerHTML = `
        <h3>${escapeHtml(team.name)}</h3>
        <p>${escapeHtml(team.desc)}</p>
        <a href="${escapeHtml(team.url)}" target="_blank" rel="noopener">${escapeHtml(team.linkLabel)} →</a>
      `;
      grid.appendChild(card);
    });
  }

  function renderPitfalls(t) {
    const grid = document.getElementById("pitfalls-grid");
    grid.innerHTML = "";
    t.pitfalls.forEach((item) => {
      const card = document.createElement("article");
      card.className = "pitfall-card";
      card.innerHTML = `<h3>${escapeHtml(item.title)}</h3><p>${escapeHtml(item.body)}</p>`;
      grid.appendChild(card);
    });
  }

  function renderPerks(t) {
    const tbody = document.getElementById("perks-tbody");
    tbody.innerHTML = "";
    t.perks.forEach((perk) => {
      const tr = document.createElement("tr");
      tr.innerHTML = `
        <td style="font-weight:600">${escapeHtml(perk.company)}</td>
        <td>${escapeHtml(perk.product)}</td>
        <td>${escapeHtml(perk.offer)}</td>
      `;
      tbody.appendChild(tr);
    });
  }

  function updateIntroPreview() {
    const name = (document.getElementById("input-name").value || (session && session.name) || "[Your Name]").trim();
    const country = (document.getElementById("input-country").value || "[Country / Language]").trim();
    const bg = document.getElementById("input-bg").value.trim();
    const team = document.getElementById("input-team").value;

    const bgSentence = bg ? ` I'm currently a ${bg}.` : "";
    const msg =
      `Hello, everyone! My name is ${name}, from ${country}.${bgSentence} ` +
      `I've just joined the WordPress Credits program (${currentTrack === "50" ? "50h" : "150h+"} track) ` +
      `and I'm excited to contribute to the ${team} team. I'm here to learn and contribute!`;

    document.getElementById("intro-output").textContent = msg;
  }

  // Admin Panel Rendering
  function showAdminFeedback(msg, isError = false) {
    const el = document.getElementById("admin-feedback");
    if (!el) return;
    el.textContent = msg;
    el.classList.toggle("error", isError);
  }

  function renderAdminStudents(t) {
    const tbody = document.getElementById("admin-students-tbody");
    if (!tbody) return;
    tbody.innerHTML = "";

    const list = Object.values(studentsRegistry.students || {}).sort((a, b) =>
      (a.login || "").localeCompare(b.login || "")
    );

    list.forEach((st) => {
      const tr = document.createElement("tr");
      const maxStage = CFG.STAGES.length;
      const stageVal = Math.max(1, Math.min(maxStage, Number(st.unlockedStage) || 1));

      tr.innerHTML = `
        <td>
          <div class="admin-user-cell">
            <img src="${escapeHtml(st.avatarUrl || `https://github.com/${st.login}.png?size=56`)}" alt="" />
            <div>
              <strong>@${escapeHtml(st.login)}</strong>
              ${st.role === "admin" ? `<span class="chip chip-admin">${escapeHtml(t.adminBadge)}</span>` : ""}
              <div class="field-hint">${escapeHtml(st.name || "")}</div>
            </div>
          </div>
        </td>
        <td>${st.track === "50" ? "50h" : "150h+"}</td>
        <td><span class="chip">${escapeHtml(t.stageLabel)} ${stageVal} / ${maxStage}</span></td>
        <td>${Number(st.hoursLogged) || 0}h</td>
        <td><div class="admin-action-btns"></div></td>
      `;

      const actionsCell = tr.querySelector(".admin-action-btns");

      const unlockBtn = document.createElement("button");
      unlockBtn.type = "button";
      unlockBtn.className = "btn btn-primary btn-sm";
      unlockBtn.textContent = t.adminUnlockNext;
      unlockBtn.disabled = stageVal >= maxStage;
      unlockBtn.addEventListener("click", () => {
        st.unlockedStage = Math.min(maxStage, stageVal + 1);
        st.completedStages = Array.from({ length: st.unlockedStage - 1 }, (_, i) => i + 1);
        st.pendingStage = null;
        st.updatedAt = new Date().toISOString();
        AUTH.saveLocalStudentsCache(studentsRegistry);
        showAdminFeedback(t.adminSavedLocalMsg);
        renderAdminStudents(t);
        renderStages(t);
      });

      const backBtn = document.createElement("button");
      backBtn.type = "button";
      backBtn.className = "btn btn-secondary btn-sm";
      backBtn.textContent = t.adminLockPrev;
      backBtn.disabled = stageVal <= 1;
      backBtn.addEventListener("click", () => {
        st.unlockedStage = Math.max(1, stageVal - 1);
        st.updatedAt = new Date().toISOString();
        AUTH.saveLocalStudentsCache(studentsRegistry);
        showAdminFeedback(t.adminSavedLocalMsg);
        renderAdminStudents(t);
        renderStages(t);
      });

      actionsCell.appendChild(unlockBtn);
      actionsCell.appendChild(backBtn);
      tbody.appendChild(tr);
    });
  }

  function renderAdminRequests(t) {
    const list = document.getElementById("admin-requests-list");
    const badge = document.getElementById("requests-count-badge");
    if (!list) return;

    badge.textContent = String(pendingIssues.length);
    badge.classList.toggle("hidden", pendingIssues.length === 0);

    list.innerHTML = "";
    if (!pendingIssues.length) {
      list.innerHTML = `<p class="field-hint">${escapeHtml(t.adminNoRequests)}</p>`;
      return;
    }

    pendingIssues.forEach((req) => {
      const p = req.payload || {};
      const login = (p.login || req.author || "unknown").toLowerCase();
      const targetStage = Number(p.requestedStage) || 2;
      const card = document.createElement("div");
      card.className = "request-card";
      card.innerHTML = `
        <div>
          <h4>@${escapeHtml(login)} → ${escapeHtml(t.stageLabel)} ${targetStage}</h4>
          <p>Track: ${p.track === "50" ? "50h" : "150h+"} · Hours: ${p.hoursLogged || 0}h · <a href="${escapeHtml(req.issueUrl)}" target="_blank" rel="noopener">Issue #${req.issueNumber} ↗</a></p>
          ${p.notes ? `<p>${escapeHtml(p.notes)}</p>` : ""}
        </div>
        <button type="button" class="btn btn-primary btn-sm">${escapeHtml(t.adminApproveBtn)}</button>
      `;

      card.querySelector("button").addEventListener("click", async () => {
        if (!studentsRegistry.students) studentsRegistry.students = {};
        const prev = studentsRegistry.students[login] || {
          login,
          name: p.name || login,
          avatarUrl: req.avatarUrl || `https://github.com/${login}.png?size=80`,
          role: "student",
          track: p.track || "150"
        };
        prev.unlockedStage = Math.min(CFG.STAGES.length, Math.max(Number(prev.unlockedStage) || 1, targetStage));
        prev.completedStages = Array.from({ length: prev.unlockedStage - 1 }, (_, i) => i + 1);
        prev.pendingStage = null;
        prev.hoursLogged = p.hoursLogged || prev.hoursLogged || 0;
        prev.updatedAt = new Date().toISOString();
        studentsRegistry.students[login] = prev;
        AUTH.saveLocalStudentsCache(studentsRegistry);

        if (session && session.token) {
          try {
            await AUTH.saveStudentsRegistry(
              studentsRegistry,
              `Approve @${login} for Stage ${prev.unlockedStage}`,
              session.token
            );
            await AUTH.closeIssue(
              req.issueNumber,
              `Approved by @${session.login}! Stage ${prev.unlockedStage} is now unlocked for @${login}.`,
              session.token
            );
            pendingIssues = pendingIssues.filter((r) => r.issueNumber !== req.issueNumber);
            showAdminFeedback(`@${login} approved for Stage ${prev.unlockedStage} and saved to GitHub!`);
          } catch (err) {
            showAdminFeedback(err.message, true);
          }
        } else {
          showAdminFeedback(t.adminSavedLocalMsg);
        }

        renderAdminRequests(t);
        renderAdminStudents(t);
        renderStages(t);
      });

      list.appendChild(card);
    });
  }

  function renderAdminContent(t) {
    const list = document.getElementById("admin-modules-list");
    if (!list) return;
    list.innerHTML = "";

    const modules = (contentData.modules || []).slice().sort((a, b) => Number(a.stage) - Number(b.stage));
    modules.forEach((mod) => {
      const card = document.createElement("div");
      card.className = "module-item";
      card.innerHTML = `
        <div class="module-item-head">
          <h4>[${escapeHtml(t.stageLabel)} ${mod.stage}] ${escapeHtml(localizedField(mod.title, "Untitled"))}</h4>
          <span class="chip">${mod.readMinutes || 5} min</span>
        </div>
        <p>${escapeHtml(localizedField(mod.summary, ""))}</p>
        <div class="admin-action-btns">
          <button type="button" class="btn btn-secondary btn-sm btn-edit">Edit</button>
          <button type="button" class="btn btn-secondary btn-sm btn-del">${escapeHtml(t.adminDeleteBtn)}</button>
        </div>
      `;

      card.querySelector(".btn-edit").addEventListener("click", () => {
        document.getElementById("mod-id").value = mod.id;
        document.getElementById("mod-stage").value = String(mod.stage);
        document.getElementById("mod-minutes").value = String(mod.readMinutes || 5);
        document.getElementById("mod-title-en").value = mod.title?.en || "";
        document.getElementById("mod-title-fa").value = mod.title?.fa || "";
        document.getElementById("mod-summary-en").value = mod.summary?.en || "";
        document.getElementById("mod-body-en").value = mod.body?.en || "";
      });

      card.querySelector(".btn-del").addEventListener("click", () => {
        contentData.modules = (contentData.modules || []).filter((m) => m.id !== mod.id);
        AUTH.saveLocalContentCache(contentData);
        showAdminFeedback(t.adminSavedLocalMsg);
        renderAdminContent(t);
        renderStages(t);
      });

      list.appendChild(card);
    });
  }

  function renderAll() {
    const t = I18N[currentLang] || I18N.en;
    applyStaticStrings(t);
    updateAuthUI();
    renderRules(t);
    renderStages(t);
    renderChecklist(t);
    renderCompare(t);
    renderTeams(t);
    renderPitfalls(t);
    renderPerks(t);
    updateIntroPreview();
    if (session && session.isAdmin) {
      renderAdminStudents(t);
      renderAdminRequests(t);
      renderAdminContent(t);
    }
  }

  function openModal(id) {
    document.getElementById(id)?.classList.remove("hidden");
  }

  function closeModal(id) {
    document.getElementById(id)?.classList.add("hidden");
  }

  // Event Listeners
  document.getElementById("lang-select").addEventListener("change", (e) => {
    const lang = e.target.value;
    if (!I18N[lang]) return;
    currentLang = lang;
    localStorage.setItem(STORAGE_LANG, lang);
    document.getElementById("copy-feedback").textContent = "";
    renderAll();
  });

  document.querySelectorAll(".track-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      currentTrack = btn.getAttribute("data-track");
      localStorage.setItem(STORAGE_TRACK, currentTrack);
      renderChecklist(I18N[currentLang]);
      updateIntroPreview();
      document.querySelectorAll(".track-btn").forEach((b) => {
        const active = b.getAttribute("data-track") === currentTrack;
        b.classList.toggle("active", active);
        b.setAttribute("aria-selected", active ? "true" : "false");
      });
    });
  });

  document.getElementById("reset-progress").addEventListener("click", () => {
    updateUserProgress((d) => {
      d.checks[currentTrack] = {};
      d.hours[currentTrack] = {};
    });
    renderChecklist(I18N[currentLang]);
  });

  ["input-name", "input-country", "input-bg", "input-team"].forEach((id) => {
    document.getElementById(id).addEventListener("input", updateIntroPreview);
    document.getElementById(id).addEventListener("change", updateIntroPreview);
  });

  document.getElementById("copy-intro").addEventListener("click", async () => {
    const text = document.getElementById("intro-output").textContent;
    const feedback = document.getElementById("copy-feedback");
    try {
      await navigator.clipboard.writeText(text);
      feedback.textContent = I18N[currentLang].copiedMsg;
    } catch {
      const range = document.createRange();
      range.selectNodeContents(document.getElementById("intro-output"));
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
      feedback.textContent = I18N[currentLang].copiedMsg;
    }
  });

  // Modal Triggers
  document.getElementById("open-login-btn").addEventListener("click", () => openModal("auth-modal"));
  document.getElementById("banner-login-btn").addEventListener("click", () => openModal("auth-modal"));
  document.querySelectorAll("[data-close-modal]").forEach((el) => {
    el.addEventListener("click", () => closeModal(el.getAttribute("data-close-modal")));
  });

  // Auth Tabs & Forms
  document.querySelectorAll("[data-auth-tab]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const tab = btn.getAttribute("data-auth-tab");
      document.querySelectorAll("[data-auth-tab]").forEach((b) => b.classList.toggle("active", b === btn));
      document.getElementById("auth-username-form").classList.toggle("hidden", tab !== "username");
      document.getElementById("auth-token-form").classList.toggle("hidden", tab !== "token");
    });
  });

  document.getElementById("oauth-login-btn").addEventListener("click", () => {
    try {
      AUTH.startOAuthLogin();
    } catch (err) {
      document.getElementById("auth-error-user").textContent = err.message;
    }
  });

  document.getElementById("auth-username-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const errEl = document.getElementById("auth-error-user");
    errEl.textContent = "";
    try {
      session = await AUTH.loginWithUsername(document.getElementById("auth-username-input").value);
      closeModal("auth-modal");
      await refreshRemoteData();
      renderAll();
    } catch (err) {
      errEl.textContent = err.message;
    }
  });

  document.getElementById("auth-token-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const errEl = document.getElementById("auth-error-token");
    errEl.textContent = "";
    try {
      session = await AUTH.loginWithToken(document.getElementById("auth-token-input").value);
      document.getElementById("auth-token-input").value = "";
      closeModal("auth-modal");
      await refreshRemoteData();
      renderAll();
    } catch (err) {
      errEl.textContent = err.message;
    }
  });

  document.getElementById("logout-btn").addEventListener("click", () => {
    AUTH.logout();
    session = null;
    renderAll();
  });

  // Study Reader Mark as Read
  document.getElementById("reader-mark-read-btn").addEventListener("click", () => {
    if (!activeReaderModuleId) return;
    updateUserProgress((d) => {
      d.readModules[activeReaderModuleId] = !d.readModules[activeReaderModuleId];
    });
    const t = I18N[currentLang];
    const isRead = Boolean(getUserProgress().readModules[activeReaderModuleId]);
    const markBtn = document.getElementById("reader-mark-read-btn");
    markBtn.textContent = isRead ? t.markedReadLabel : t.markReadBtn;
    markBtn.classList.toggle("btn-secondary", isRead);
    markBtn.classList.toggle("btn-primary", !isRead);
    renderStages(t);
  });

  // Request Next Stage Submit
  document.getElementById("request-stage-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!session) return;
    const requestedStage = Number(document.getElementById("request-target-stage").value) || 2;
    const notes = document.getElementById("request-notes-input").value.trim();
    const hours = getTotalHoursForTrack(currentTrack);

    const feedback = document.getElementById("request-feedback");
    const result = await AUTH.submitUnlockRequestIssue(session, {
      login: session.login,
      name: session.name,
      track: currentTrack,
      requestedStage,
      hours,
      notes
    });

    updateUserProgress((d) => {
      d.pendingStage = requestedStage;
    });

    if (result.created) {
      feedback.innerHTML = `Request submitted! <a href="${escapeHtml(result.url)}" target="_blank" rel="noopener">View Issue #${result.number} ↗</a>`;
    } else {
      feedback.innerHTML = `Ready! <a href="${escapeHtml(result.url)}" target="_blank" rel="noopener">Click here to open your pre-filled GitHub Issue ↗</a>`;
      window.open(result.url, "_blank", "noopener");
    }

    renderStages(I18N[currentLang]);
  });

  // Admin Tabs & Actions
  document.querySelectorAll("[data-admin-tab]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const tab = btn.getAttribute("data-admin-tab");
      document.querySelectorAll("[data-admin-tab]").forEach((b) => b.classList.toggle("active", b === btn));
      document.getElementById("admin-tab-students").classList.toggle("hidden", tab !== "students");
      document.getElementById("admin-tab-requests").classList.toggle("hidden", tab !== "requests");
      document.getElementById("admin-tab-content").classList.toggle("hidden", tab !== "content");
    });
  });

  document.getElementById("admin-add-student-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const loginRaw = document.getElementById("admin-new-student-login").value.trim().replace(/^@/, "");
    const login = loginRaw.toLowerCase();
    const track = document.getElementById("admin-new-student-track").value;
    if (!login) return;

    if (!studentsRegistry.students) studentsRegistry.students = {};
    studentsRegistry.students[login] = {
      login: loginRaw,
      name: loginRaw,
      avatarUrl: `https://github.com/${loginRaw}.png?size=80`,
      role: AUTH.isAdminLogin(loginRaw) ? "admin" : "student",
      track,
      unlockedStage: 1,
      pendingStage: null,
      completedStages: [],
      hoursLogged: 0,
      updatedAt: new Date().toISOString()
    };
    document.getElementById("admin-new-student-login").value = "";
    AUTH.saveLocalStudentsCache(studentsRegistry);
    showAdminFeedback(I18N[currentLang].adminSavedLocalMsg);
    renderAdminStudents(I18N[currentLang]);
  });

  document.getElementById("admin-module-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const existingId = document.getElementById("mod-id").value.trim();
    const stage = Number(document.getElementById("mod-stage").value) || 1;
    const readMinutes = Number(document.getElementById("mod-minutes").value) || 5;
    const titleEn = document.getElementById("mod-title-en").value.trim();
    const titleFa = document.getElementById("mod-title-fa").value.trim();
    const summaryEn = document.getElementById("mod-summary-en").value.trim();
    const bodyEn = document.getElementById("mod-body-en").value.trim();

    if (!contentData.modules) contentData.modules = [];
    const id = existingId || `stage${stage}_${Date.now()}`;
    const idx = contentData.modules.findIndex((m) => m.id === id);
    const modObj = {
      id,
      stage,
      order: idx >= 0 ? contentData.modules[idx].order || 1 : contentData.modules.length + 1,
      readMinutes,
      title: Object.assign({}, idx >= 0 ? contentData.modules[idx].title : {}, { en: titleEn }, titleFa ? { fa: titleFa } : {}),
      summary: Object.assign({}, idx >= 0 ? contentData.modules[idx].summary : {}, { en: summaryEn }),
      body: Object.assign({}, idx >= 0 ? contentData.modules[idx].body : {}, { en: bodyEn }),
      resources: idx >= 0 ? contentData.modules[idx].resources || [] : []
    };

    if (idx >= 0) contentData.modules[idx] = modObj;
    else contentData.modules.push(modObj);

    AUTH.saveLocalContentCache(contentData);
    document.getElementById("admin-module-form").reset();
    document.getElementById("mod-id").value = "";
    showAdminFeedback(I18N[currentLang].adminSavedLocalMsg);
    renderAdminContent(I18N[currentLang]);
    renderStages(I18N[currentLang]);
  });

  document.getElementById("mod-reset-btn").addEventListener("click", () => {
    document.getElementById("admin-module-form").reset();
    document.getElementById("mod-id").value = "";
  });

  document.getElementById("admin-refresh-btn").addEventListener("click", async () => {
    await refreshRemoteData();
    renderAll();
    showAdminFeedback("Synced with GitHub!");
  });

  document.getElementById("admin-export-btn").addEventListener("click", () => {
    AUTH.downloadJsonFile("students.json", studentsRegistry);
    AUTH.downloadJsonFile("content.json", contentData);
  });

  document.getElementById("admin-save-repo-btn").addEventListener("click", async () => {
    if (!session || !session.token) {
      showAdminFeedback(I18N[currentLang].adminTokenNotice, true);
      return;
    }
    try {
      await AUTH.saveStudentsRegistry(studentsRegistry, "Update student stage access via Admin Panel", session.token);
      await AUTH.saveStudyContent(contentData, "Update study content via Admin Panel", session.token);
      showAdminFeedback(I18N[currentLang].adminSavedMsg);
    } catch (err) {
      showAdminFeedback(err.message, true);
    }
  });

  async function refreshRemoteData() {
    const token = session && session.token ? session.token : "";
    const [studentsRes, contentRes] = await Promise.all([
      AUTH.loadStudentsRegistry(token),
      AUTH.loadStudyContent(token)
    ]);
    studentsRegistry = studentsRes.data;
    contentData = contentRes.data;

    if (session && session.isAdmin) {
      pendingIssues = await AUTH.fetchPendingIssueRequests(token);
    }
  }

  async function init() {
    populateLangSelect();
    const oauthSession = await AUTH.handleOAuthCallbackIfPresent();
    if (oauthSession) session = oauthSession;
    await refreshRemoteData();
    renderAll();
  }

  init();
})();
