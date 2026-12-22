(function () {
  let allMentors = [];

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function renderMentors(query) {
    const tbody = document.getElementById("mentors-tbody");
    const countEl = document.getElementById("mentors-count");
    if (!tbody) return;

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

    tbody.innerHTML = "";
    filtered.forEach((m, idx) => {
      const tr = document.createElement("tr");
      const nameHtml = m.profileUrl
        ? `<a href="${escapeHtml(m.profileUrl)}" target="_blank" rel="noopener"><strong>${escapeHtml(m.name)}</strong></a>`
        : `<strong>${escapeHtml(m.name)}</strong>`;

      const countries = (m.countries || []).join(", ") || "—";
      const languages = (m.languages || []).join(", ") || "—";
      const areas = (m.areas || [])
        .map((a) => `<span class="chip chip-area">${escapeHtml(a)}</span>`)
        .join(" ") || "—";

      tr.innerHTML = `
        <td class="col-num">${idx + 1}</td>
        <td>${nameHtml}</td>
        <td>${escapeHtml(countries)}</td>
        <td>${escapeHtml(languages)}</td>
        <td><div class="areas-cell">${areas}</div></td>
      `;
      tbody.appendChild(tr);
    });
  }

  async function initMentors() {
    const searchInput = document.getElementById("mentors-search");
    if (searchInput) {
      searchInput.addEventListener("input", () => renderMentors(searchInput.value));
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
      const tbody = document.getElementById("mentors-tbody");
      if (tbody) {
        tbody.innerHTML = `<tr><td colspan="5">Unable to load mentors directory right now.</td></tr>`;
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
