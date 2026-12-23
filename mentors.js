(function () {
  let allMentors = [];
  let showNames = true;

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function getInitials(name) {
    const parts = String(name || "")
      .replace(/\([^)]*\)/g, "")
      .trim()
      .split(/\s+/)
      .filter(Boolean);
    if (!parts.length) return "WP";
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }

  function pickColor(name) {
    const palette = [
      "#2271b1", "#135e96", "#007a3d", "#6d28d9",
      "#b45309", "#0f766e", "#be123c", "#1d4ed8",
      "#4338ca", "#047857", "#a21caf", "#334155"
    ];
    let hash = 0;
    const s = String(name || "");
    for (let i = 0; i < s.length; i += 1) {
      hash = (hash * 31 + s.charCodeAt(i)) >>> 0;
    }
    return palette[hash % palette.length];
  }

  function renderMentors(query) {
    const grid = document.getElementById("mentors-grid");
    const countEl = document.getElementById("mentors-count");
    if (!grid) return;

    grid.classList.toggle("photos-only", !showNames);

    const q = (query || "").trim().toLowerCase();
    const filtered = allMentors.filter((m) => {
      if (!q) return true;
      const hay = [
        m.name,
        (m.countries || []).join(" "),
        (m.languages || []).join(" "),
        (m.areas || []).join(" ")
      ]
        .join(" ")
        .toLowerCase();
      return hay.includes(q);
    });

    if (countEl) {
      countEl.textContent =
        q && filtered.length !== allMentors.length
          ? `${filtered.length} / ${allMentors.length}`
          : `${filtered.length} mentors`;
    }

    grid.innerHTML = "";
    filtered.forEach((m) => {
      const tile = document.createElement("a");
      tile.className = "mentor-tile";
      tile.href = m.profileUrl || "#mentors";
      if (m.profileUrl) {
        tile.target = "_blank";
        tile.rel = "noopener";
      }
      tile.setAttribute("aria-label", m.name);

      const initials = getInitials(m.name);
      const bg = pickColor(m.name);

      const media = document.createElement("div");
      media.className = "mentor-avatar-wrap";
      media.style.background = bg;

      const fallback = document.createElement("span");
      fallback.className = "mentor-initials";
      fallback.textContent = initials;
      media.appendChild(fallback);

      if (m.avatarUrl) {
        const img = document.createElement("img");
        img.src = m.avatarUrl;
        img.alt = m.name;
        img.loading = "lazy";
        img.decoding = "async";
        img.addEventListener("load", () => {
          img.classList.add("loaded");
        });
        img.addEventListener("error", () => {
          img.remove();
        });
        media.appendChild(img);
      }

      const nameLabel = document.createElement("span");
      nameLabel.className = "mentor-tile-name";
      nameLabel.textContent = m.name;

      // Floating hover/focus detail card
      const countries = (m.countries || []).join(", ");
      const languages = (m.languages || []).join(", ");
      const areas = (m.areas || []).slice(0, 6);

      const card = document.createElement("div");
      card.className = "mentor-popover";
      card.innerHTML = `
        <strong class="popover-name">${escapeHtml(m.name)}</strong>
        ${countries ? `<div class="popover-line"><span>🌍</span> ${escapeHtml(countries)}</div>` : ""}
        ${languages ? `<div class="popover-line"><span>💬</span> ${escapeHtml(languages)}</div>` : ""}
        ${areas.length ? `<div class="popover-areas">${areas.map((a) => `<span class="chip chip-area">${escapeHtml(a)}</span>`).join("")}</div>` : ""}
        <div class="popover-cta">WordPress.org Profile ↗</div>
      `;

      tile.appendChild(media);
      tile.appendChild(nameLabel);
      tile.appendChild(card);
      grid.appendChild(tile);
    });
  }

  async function initMentors() {
    const searchInput = document.getElementById("mentors-search");
    const toggleBtn = document.getElementById("mentors-names-toggle");

    if (searchInput) {
      searchInput.addEventListener("input", () => renderMentors(searchInput.value));
    }

    if (toggleBtn) {
      const syncToggleLabel = () => {
        const isFa = document.documentElement.lang === "fa";
        toggleBtn.textContent = showNames
          ? isFa ? "فقط تصاویر" : "Photos only"
          : isFa ? "نمایش نام‌ها" : "Show names";
        toggleBtn.setAttribute("aria-pressed", showNames ? "true" : "false");
      };
      syncToggleLabel();
      toggleBtn.addEventListener("click", () => {
        showNames = !showNames;
        syncToggleLabel();
        renderMentors(searchInput ? searchInput.value : "");
      });
    }

    try {
      const res = await fetch(`./data/mentors.json?v=${Date.now()}`);
      if (!res.ok) throw new Error("Failed to load mentors.json");
      const json = await res.json();
      allMentors = (json.mentors || []).slice().sort((a, b) =>
        (a.name || "").localeCompare(b.name || "", "en", { sensitivity: "base" })
      );
      renderMentors("");
    } catch (err) {
      const grid = document.getElementById("mentors-grid");
      if (grid) {
        grid.innerHTML = `<p class="field-hint">Unable to load mentors directory right now.</p>`;
      }
      console.error(err);
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initMentors);
  } else {
    initMentors();
  }
})();
