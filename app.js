(function () {
  const I18N = window.WP_CREDITS_I18N;
  const STORAGE_LANG = "wpcredits_lang";
  const STORAGE_TRACK = "wpcredits_track";
  const STORAGE_CHECKS_PREFIX = "wpcredits_checks_";

  let currentLang = localStorage.getItem(STORAGE_LANG) || "fa";
  if (!I18N[currentLang]) currentLang = "fa";

  let currentTrack = localStorage.getItem(STORAGE_TRACK) || "150";
  if (currentTrack !== "50" && currentTrack !== "150") currentTrack = "150";

  function loadChecks(track) {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_CHECKS_PREFIX + track) || "{}");
    } catch {
      return {};
    }
  }

  function saveChecks(track, checks) {
    localStorage.setItem(STORAGE_CHECKS_PREFIX + track, JSON.stringify(checks));
  }

  function applyStaticStrings(t) {
    document.documentElement.lang = currentLang;
    document.documentElement.dir = t.dir;

    document.querySelectorAll("[data-i18n]").forEach((el) => {
      const key = el.getAttribute("data-i18n");
      if (t[key]) {
        el.textContent = t[key];
      }
    });

    document.querySelectorAll(".lang-btn").forEach((btn) => {
      btn.classList.toggle("active", btn.getAttribute("data-lang") === currentLang);
    });

    document.querySelectorAll(".track-btn").forEach((btn) => {
      const active = btn.getAttribute("data-track") === currentTrack;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-selected", active ? "true" : "false");
    });
  }

  function renderRules(t) {
    const list = document.getElementById("rules-list");
    list.innerHTML = "";
    t.rules.forEach((rule) => {
      const li = document.createElement("li");
      li.textContent = rule;
      list.appendChild(li);
    });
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
    const checks = loadChecks(currentTrack);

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
        const label = document.createElement("label");
        label.className = "check-item" + (checks[item.id] ? " done" : "");

        const checkbox = document.createElement("input");
        checkbox.type = "checkbox";
        checkbox.checked = Boolean(checks[item.id]);
        checkbox.addEventListener("change", () => {
          checks[item.id] = checkbox.checked;
          label.classList.toggle("done", checkbox.checked);
          saveChecks(currentTrack, checks);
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

        label.appendChild(checkbox);
        label.appendChild(textWrap);
        li.appendChild(label);
        ul.appendChild(li);
      });

      card.appendChild(ul);
      container.appendChild(card);
    });

    updateProgress(t, items, checks);
  }

  function renderCompare(t) {
    const tbody = document.getElementById("compare-tbody");
    tbody.innerHTML = "";

    t.compareRows.forEach((row) => {
      const tr = document.createElement("tr");
      if (row.diff) tr.className = "diff-row";

      const tdPhase = document.createElement("td");
      tdPhase.textContent = row.phase;

      const tdLesson = document.createElement("td");
      tdLesson.textContent = row.lesson;

      const td50 = document.createElement("td");
      td50.className = "col-check " + (row.c50 ? "mark-yes" : "mark-no");
      td50.textContent = row.c50 ? "✓" : "—";

      const td150 = document.createElement("td");
      td150.className = "col-check " + (row.c150 ? "mark-yes" : "mark-no");
      td150.textContent = row.c150 ? "✓" : "—";

      tr.appendChild(tdPhase);
      tr.appendChild(tdLesson);
      tr.appendChild(td50);
      tr.appendChild(td150);
      tbody.appendChild(tr);
    });
  }

  function renderTeams(t) {
    const grid = document.getElementById("teams-grid");
    grid.innerHTML = "";

    t.teams.forEach((team) => {
      const card = document.createElement("article");
      card.className = "team-card";

      const h3 = document.createElement("h3");
      h3.textContent = team.name;

      const p = document.createElement("p");
      p.textContent = team.desc;

      const a = document.createElement("a");
      a.href = team.url;
      a.target = "_blank";
      a.rel = "noopener";
      a.textContent = team.linkLabel + " →";

      card.appendChild(h3);
      card.appendChild(p);
      card.appendChild(a);
      grid.appendChild(card);
    });
  }

  function renderPitfalls(t) {
    const grid = document.getElementById("pitfalls-grid");
    grid.innerHTML = "";

    t.pitfalls.forEach((item) => {
      const card = document.createElement("article");
      card.className = "pitfall-card";

      const h3 = document.createElement("h3");
      h3.textContent = item.title;

      const p = document.createElement("p");
      p.textContent = item.body;

      card.appendChild(h3);
      card.appendChild(p);
      grid.appendChild(card);
    });
  }

  function renderPerks(t) {
    const tbody = document.getElementById("perks-tbody");
    tbody.innerHTML = "";

    t.perks.forEach((perk) => {
      const tr = document.createElement("tr");

      const tdCompany = document.createElement("td");
      tdCompany.textContent = perk.company;
      tdCompany.style.fontWeight = "600";

      const tdProduct = document.createElement("td");
      tdProduct.textContent = perk.product;

      const tdOffer = document.createElement("td");
      tdOffer.textContent = perk.offer;

      tr.appendChild(tdCompany);
      tr.appendChild(tdProduct);
      tr.appendChild(tdOffer);
      tbody.appendChild(tr);
    });
  }

  function updateIntroPreview() {
    const name = (document.getElementById("input-name").value || "[Your Name]").trim();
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

  function renderAll() {
    const t = I18N[currentLang];
    applyStaticStrings(t);
    renderRules(t);
    renderChecklist(t);
    renderCompare(t);
    renderTeams(t);
    renderPitfalls(t);
    renderPerks(t);
    updateIntroPreview();
  }

  // Event listeners
  document.querySelectorAll(".lang-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const lang = btn.getAttribute("data-lang");
      if (!I18N[lang]) return;
      currentLang = lang;
      localStorage.setItem(STORAGE_LANG, lang);
      document.getElementById("copy-feedback").textContent = "";
      renderAll();
    });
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
    localStorage.removeItem(STORAGE_CHECKS_PREFIX + currentTrack);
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

  renderAll();
})();
