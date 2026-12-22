import { MIDWEEK_MEETINGS, WEEKEND_MEETINGS } from "./data.js";

const WEEKS = MIDWEEK_MEETINGS.map((mw) => {
  const mwDate = new Date(mw.id + "T00:00:00");
  const sunDate = new Date(mwDate);
  sunDate.setDate(mwDate.getDate() + 4);
  const y = sunDate.getFullYear();
  const m = String(sunDate.getMonth() + 1).padStart(2, "0");
  const d = String(sunDate.getDate()).padStart(2, "0");
  const sunId = `${y}-${m}-${d}`;
  const we = WEEKEND_MEETINGS.find((w) => w.id === sunId) || null;
  return { id: mw.id, midweek: mw, weekend: we };
});

const STORAGE_KEY = "congregation_signed_in_user";

let state = {
  activeTab: "home",
  weekIndex: Math.max(0, WEEKS.findIndex((w) => w.id === "2026-12-23")),
  signedInUser: localStorage.getItem(STORAGE_KEY) || "",
  peopleSearch: "",
};

const mainEl = document.getElementById("main-content");

function isMine(assigneeText) {
  if (!state.signedInUser || !assigneeText) return false;
  return assigneeText.toLowerCase().includes(state.signedInUser.toLowerCase());
}

function getInitials(name) {
  return name.split(" ").map((n) => n[0]).join("").slice(0, 2).toUpperCase();
}

function getAllPeople() {
  const counts = new Map();
  const addNames = (str) => {
    if (!str) return;
    str.split(/[&/]/).forEach((raw) => {
      const name = raw.replace(/#\d+.*$/, "").replace(/\(.*?\)/g, "").trim();
      if (name && !name.includes("Group") && !name.includes("TBD")) {
        counts.set(name, (counts.get(name) || 0) + 1);
      }
    });
  };
  MIDWEEK_MEETINGS.forEach((m) => {
    addNames(m.chairman);
    addNames(m.openingPrayer);
    addNames(m.closingPrayer);
    [...m.treasures, ...m.ministry, ...m.living].forEach((p) => addNames(p.assignee));
  });
  WEEKEND_MEETINGS.forEach((w) => {
    addNames(w.speaker);
    addNames(w.chairman);
    addNames(w.wtReader);
    addNames(w.awaySpeakers);
  });
  return Array.from(counts.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([name, count]) => ({ name, count }));
}

function getPersonAssignments(name) {
  const results = [];
  const match = (s) => s && s.toLowerCase().includes(name.toLowerCase());
  MIDWEEK_MEETINGS.forEach((m) => {
    if (match(m.chairman)) results.push({ date: m.date, type: "Midweek", role: "Chairman" });
    if (match(m.openingPrayer)) results.push({ date: m.date, type: "Midweek", role: "Opening Prayer" });
    if (match(m.closingPrayer)) results.push({ date: m.date, type: "Midweek", role: "Closing Prayer" });
    [...m.treasures, ...m.ministry, ...m.living].forEach((p) => {
      if (match(p.assignee)) results.push({ date: m.date, type: "Midweek", role: `${p.title} (${p.duration})` });
    });
  });
  WEEKEND_MEETINGS.forEach((w) => {
    if (match(w.speaker)) results.push({ date: w.date, type: "Weekend", role: `Public Talk: ${w.talkTitle}` });
    if (match(w.chairman)) results.push({ date: w.date, type: "Weekend", role: "Weekend Chairman" });
    if (match(w.wtReader)) results.push({ date: w.date, type: "Weekend", role: "Watchtower Reader" });
    if (match(w.awaySpeakers)) results.push({ date: w.date, type: "Weekend", role: `Away Speaker: ${w.awaySpeakers}` });
  });
  return results.sort((a, b) => a.date.localeCompare(b.date));
}

function renderWeekStrip() {
  return `
    <div class="week-strip" role="tablist" aria-label="Select Week">
      ${WEEKS.map((w, idx) => {
        const shortDate = w.midweek.date.slice(5);
        const isCurrent = w.id === "2026-12-23";
        return `
          <button class="week-pill ${idx === state.weekIndex ? "active" : ""}" data-week-idx="${idx}">
            <span class="week-pill-date">${shortDate}</span>
            <span class="week-pill-tag">${isCurrent ? "This Week" : w.midweek.bibleReading}</span>
          </button>
        `;
      }).join("")}
    </div>
  `;
}

function renderSignedInStrip(week) {
  if (!state.signedInUser) return "";
  const weekParts = [];
  const mw = week.midweek;
  const we = week.weekend;

  if (isMine(mw.chairman)) weekParts.push("Midweek Chairman");
  if (isMine(mw.openingPrayer)) weekParts.push("Opening Prayer");
  if (isMine(mw.closingPrayer)) weekParts.push("Closing Prayer");
  [...mw.treasures, ...mw.ministry, ...mw.living].forEach((p) => {
    if (isMine(p.assignee)) weekParts.push(p.title);
  });
  if (we) {
    if (isMine(we.speaker)) weekParts.push("Public Talk");
    if (isMine(we.chairman)) weekParts.push("Weekend Chairman");
    if (isMine(we.wtReader)) weekParts.push("WT Reader");
  }

  return `
    <div class="my-strip">
      <div class="my-strip-left">
        <div class="avatar">${getInitials(state.signedInUser)}</div>
        <div>
          <div class="my-strip-name">${state.signedInUser}</div>
          <div class="my-strip-parts">${weekParts.length ? weekParts.join(" · ") : "No parts this week"}</div>
        </div>
      </div>
      <button class="signout-btn" id="quick-signout">Sign Out</button>
    </div>
  `;
}

function renderHome() {
  const week = WEEKS[state.weekIndex];
  const mw = week.midweek;
  const we = week.weekend;

  return `
    ${renderWeekStrip()}
    ${renderSignedInStrip(week)}
    <div class="bento-grid">
      <section class="bento-card midweek">
        <div class="bento-top">
          <span class="pill-badge teal">Midweek</span>
          <span class="bento-date">${mw.date}</span>
        </div>
        <div>
          <h2 class="bento-title">${mw.bibleReading}</h2>
          <p class="bento-sub">Our Christian Life and Ministry</p>
        </div>
        <div class="stage-chips">
          <div class="stage-chip ${isMine(mw.chairman) ? "mine" : ""}">
            <div class="stage-role">Chairman</div>
            <div class="stage-name">${mw.chairman}</div>
          </div>
          <div class="stage-chip ${isMine(mw.openingPrayer) ? "mine" : ""}">
            <div class="stage-role">Opening Prayer</div>
            <div class="stage-name">${mw.openingPrayer}</div>
          </div>
          <div class="stage-chip ${isMine(mw.living[mw.living.length - 1].assignee) ? "mine" : ""}">
            <div class="stage-role">Bible Study</div>
            <div class="stage-name">${mw.living[mw.living.length - 1].assignee}</div>
          </div>
          <div class="stage-chip ${isMine(mw.closingPrayer) ? "mine" : ""}">
            <div class="stage-role">Closing Prayer</div>
            <div class="stage-name">${mw.closingPrayer}</div>
          </div>
        </div>
        <button class="bento-action" data-jump="midweek">
          <span>Open Timeline (${mw.treasures.length + mw.ministry.length + mw.living.length} parts)</span>
          <span>→</span>
        </button>
      </section>

      <section class="bento-card weekend">
        ${we && we.talkNum ? `<div class="watermark-num">#${we.talkNum}</div>` : ""}
        <div class="bento-top">
          <span class="pill-badge indigo">Weekend</span>
          <span class="bento-date">${we ? we.date : "TBD"}</span>
        </div>
        ${
          we
            ? `
          <div>
            <h2 class="bento-title">${we.talkTitle}</h2>
            <p class="bento-sub">Public Talk & Watchtower Study</p>
          </div>
          <div class="stage-chips">
            <div class="stage-chip ${isMine(we.speaker) ? "mine" : ""}">
              <div class="stage-role">Speaker</div>
              <div class="stage-name">${we.speaker || "TBD"}</div>
            </div>
            <div class="stage-chip ${isMine(we.chairman) ? "mine" : ""}">
              <div class="stage-role">Chairman</div>
              <div class="stage-name">${we.chairman || "TBD"}</div>
            </div>
            <div class="stage-chip ${isMine(we.wtReader) ? "mine" : ""}">
              <div class="stage-role">Watchtower Study · Reader</div>
              <div class="stage-name">${we.wtReader || "TBD"}</div>
              ${we.wtTitle ? `<div style="font-size:0.74rem;color:var(--indigo);margin-top:3px;font-weight:500;">${we.wtTitle}</div>` : ""}
            </div>
            <div class="stage-chip">
              <div class="stage-role">Hospitality</div>
              <div class="stage-name">${we.hospitality || "—"}</div>
            </div>
          </div>
          <button class="bento-action" data-jump="weekend">
            <span>View All Public Talks</span>
            <span>→</span>
          </button>
        `
            : `<p class="bento-sub">No weekend schedule listed.</p>`
        }
      </section>
    </div>
  `;
}

function renderTimelineParts(parts) {
  return parts
    .map(
      (p) => `
      <div class="timeline-item ${isMine(p.assignee) ? "highlighted" : ""}">
        <div class="tl-top">
          <span class="tl-title" style="display:flex;align-items:center;"><span class="tl-num-badge">${p.num}</span><span>${p.title}${p.subtitle ? ` (${p.subtitle})` : ""}</span></span>
          <span class="tl-time">${p.duration}</span>
        </div>
        ${p.detail ? `<div style="font-size:0.78rem;color:var(--text-muted);">${p.detail}</div>` : ""}
        <div class="tl-bottom">
          <span class="tl-person">${p.assignee}</span>
          ${p.hall ? `<span class="tl-hall">${p.hall}</span>` : ""}
        </div>
      </div>
    `
    )
    .join("");
}

function renderMidweek() {
  const week = WEEKS[state.weekIndex];
  const mw = week.midweek;

  return `
    ${renderWeekStrip()}
    <div class="stage-chips">
      <div class="stage-chip"><div class="stage-role">Bible Reading</div><div class="stage-name">${mw.bibleReading}</div></div>
      <div class="stage-chip ${isMine(mw.chairman) ? "mine" : ""}"><div class="stage-role">Chairman</div><div class="stage-name">${mw.chairman}</div></div>
      <div class="stage-chip ${isMine(mw.openingPrayer) ? "mine" : ""}"><div class="stage-role">Opening Prayer</div><div class="stage-name">${mw.openingPrayer}</div></div>
      <div class="stage-chip ${isMine(mw.closingPrayer) ? "mine" : ""}"><div class="stage-role">Closing Prayer</div><div class="stage-name">${mw.closingPrayer}</div></div>
    </div>

    <div class="timeline-group">
      <div class="timeline-label teal">Treasures From God’s Word</div>
      <div class="timeline-list">${renderTimelineParts(mw.treasures)}</div>
    </div>

    <div class="timeline-group">
      <div class="timeline-label amber">Apply Yourself to the Field Ministry</div>
      <div class="timeline-list">${renderTimelineParts(mw.ministry)}</div>
    </div>

    <div class="timeline-group">
      <div class="timeline-label crimson">Living as Christians</div>
      <div class="timeline-list">${renderTimelineParts(mw.living)}</div>
    </div>
  `;
}

function renderWeekend() {
  const week = WEEKS[state.weekIndex];
  const we = week.weekend;

  return `
    ${renderWeekStrip()}
    ${
      we
        ? `
      <section class="bento-card weekend">
        ${we.talkNum ? `<div class="watermark-num">#${we.talkNum}</div>` : ""}
        <div class="bento-top">
          <span class="pill-badge indigo">Selected Weekend</span>
          <span class="bento-date">${we.date}</span>
        </div>
        <div>
          <h2 class="bento-title">${we.talkTitle}</h2>
          ${we.openingSong ? `<p class="bento-sub">Opening Song: ${we.openingSong}</p>` : ""}
        </div>
        <div class="stage-chips">
          <div class="stage-chip ${isMine(we.speaker) ? "mine" : ""}">
            <div class="stage-role">Speaker</div>
            <div class="stage-name">${we.speaker || "TBD"}</div>
          </div>
          <div class="stage-chip ${isMine(we.chairman) ? "mine" : ""}">
            <div class="stage-role">Chairman</div>
            <div class="stage-name">${we.chairman || "TBD"}</div>
          </div>
          <div class="stage-chip ${isMine(we.wtReader) ? "mine" : ""}">
            <div class="stage-role">Watchtower Study · Reader</div>
            <div class="stage-name">${we.wtReader || "TBD"}</div>
            ${we.wtTitle ? `<div style="font-size:0.74rem;color:var(--indigo);margin-top:3px;font-weight:500;">${we.wtTitle}</div>` : ""}
          </div>
          <div class="stage-chip">
            <div class="stage-role">Hospitality</div>
            <div class="stage-name">${we.hospitality || "—"}</div>
          </div>
        </div>
      </section>
    `
        : ""
    }

    <div class="timeline-group">
      <div class="timeline-label indigo">All Scheduled Public Talks (Dec 2026 – Feb 2027)</div>
      <div class="timeline-list">
        ${WEEKEND_MEETINGS.map(
          (w) => `
          <div class="timeline-item ${isMine(w.speaker) || isMine(w.chairman) || isMine(w.wtReader) ? "highlighted" : ""}">
            <div class="tl-top">
              <span class="tl-title">${w.talkNum ? `#${w.talkNum} — ` : ""}${w.talkTitle}</span>
              <span class="tl-time">${w.date}</span>
            </div>
            <div class="tl-bottom">
              <span class="tl-person">${w.speaker}${w.speakerCong ? ` (${w.speakerCong})` : ""}</span>
              ${w.chairman ? `<span class="tl-hall">Chair: ${w.chairman}</span>` : ""}
            </div>
          </div>
        `
        ).join("")}
      </div>
    </div>
  `;
}

function renderSignIn() {
  const people = getAllPeople().filter((p) =>
    p.name.toLowerCase().includes(state.peopleSearch.toLowerCase())
  );
  const myAssignments = state.signedInUser ? getPersonAssignments(state.signedInUser) : [];

  return `
    <div class="bento-card midweek">
      <h2 class="bento-title">${state.signedInUser ? `Signed in as ${state.signedInUser}` : "Sign In"}</h2>
      <p class="bento-sub">${state.signedInUser ? "Your parts are automatically highlighted everywhere." : "Tap your name to personalize your schedule."}</p>
    </div>

    ${
      state.signedInUser
        ? `
      <div class="timeline-group">
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <div class="timeline-label teal">Your Upcoming Parts (${myAssignments.length})</div>
          <button class="signout-btn" id="signin-page-signout">Sign Out</button>
        </div>
        <div class="timeline-list">
          ${myAssignments
            .map(
              (a) => `
            <div class="timeline-item highlighted">
              <div class="tl-top">
                <span class="tl-title">${a.role}</span>
                <span class="tl-time">${a.date}</span>
              </div>
              <div class="tl-bottom">
                <span class="tl-hall">${a.type}</span>
              </div>
            </div>
          `
            )
            .join("")}
        </div>
      </div>
    `
        : ""
    }

    <input type="search" id="people-search" class="search-input" placeholder="Search your name..." value="${state.peopleSearch}" />

    <div class="people-grid">
      ${people
        .map(
          (p) => `
        <button class="person-chip ${state.signedInUser === p.name ? "active" : ""}" data-person="${p.name}">
          <span class="person-avatar-mini">${getInitials(p.name)}</span>
          <div style="display:flex;flex-direction:column;gap:1px;">
            <span class="person-name">${p.name}</span>
            <span class="person-count">${p.count} part${p.count === 1 ? "" : "s"}</span>
          </div>
        </button>
      `
        )
        .join("")}
    </div>
  `;
}

function updateNavLabels() {
  const shortName = state.signedInUser ? state.signedInUser.split(" ")[0] : "Sign In";
  const mobileLabel = document.getElementById("mobile-signin-label");
  const desktopBtn = document.getElementById("desktop-signin-btn");
  if (mobileLabel) mobileLabel.textContent = shortName;
  if (desktopBtn) desktopBtn.textContent = state.signedInUser ? `Hi, ${shortName}` : "Sign In";
}

function render() {
  updateNavLabels();
  document.querySelectorAll("[data-tab]").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.tab === state.activeTab);
  });

  if (state.activeTab === "home") mainEl.innerHTML = renderHome();
  else if (state.activeTab === "midweek") mainEl.innerHTML = renderMidweek();
  else if (state.activeTab === "weekend") mainEl.innerHTML = renderWeekend();
  else if (state.activeTab === "signin") mainEl.innerHTML = renderSignIn();

  attachEvents();
}

function signOut() {
  state.signedInUser = "";
  localStorage.removeItem(STORAGE_KEY);
  const themeBtn = document.getElementById("theme-toggle");
function applyTheme(dark) {
  document.documentElement.classList.toggle("dark", dark);
  if (themeBtn) themeBtn.textContent = dark ? "Light" : "Dark";
}
applyTheme(localStorage.getItem("congregation_dark_mode") === "1");
themeBtn?.addEventListener("click", () => {
  const next = !document.documentElement.classList.contains("dark");
  localStorage.setItem("congregation_dark_mode", next ? "1" : "0");
  applyTheme(next);
});

render();
}

function attachEvents() {
  document.querySelectorAll("[data-week-idx]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.weekIndex = Number(btn.dataset.weekIdx);
      const themeBtn = document.getElementById("theme-toggle");
function applyTheme(dark) {
  document.documentElement.classList.toggle("dark", dark);
  if (themeBtn) themeBtn.textContent = dark ? "Light" : "Dark";
}
applyTheme(localStorage.getItem("congregation_dark_mode") === "1");
themeBtn?.addEventListener("click", () => {
  const next = !document.documentElement.classList.contains("dark");
  localStorage.setItem("congregation_dark_mode", next ? "1" : "0");
  applyTheme(next);
});

render();
    });
  });

  document.getElementById("quick-signout")?.addEventListener("click", signOut);
  document.getElementById("signin-page-signout")?.addEventListener("click", signOut);

  document.querySelectorAll("[data-jump]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.activeTab = btn.dataset.jump;
      const themeBtn = document.getElementById("theme-toggle");
function applyTheme(dark) {
  document.documentElement.classList.toggle("dark", dark);
  if (themeBtn) themeBtn.textContent = dark ? "Light" : "Dark";
}
applyTheme(localStorage.getItem("congregation_dark_mode") === "1");
themeBtn?.addEventListener("click", () => {
  const next = !document.documentElement.classList.contains("dark");
  localStorage.setItem("congregation_dark_mode", next ? "1" : "0");
  applyTheme(next);
});

render();
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  });

  const searchInput = document.getElementById("people-search");
  if (searchInput) {
    searchInput.addEventListener("input", (e) => {
      state.peopleSearch = e.target.value;
      const themeBtn = document.getElementById("theme-toggle");
function applyTheme(dark) {
  document.documentElement.classList.toggle("dark", dark);
  if (themeBtn) themeBtn.textContent = dark ? "Light" : "Dark";
}
applyTheme(localStorage.getItem("congregation_dark_mode") === "1");
themeBtn?.addEventListener("click", () => {
  const next = !document.documentElement.classList.contains("dark");
  localStorage.setItem("congregation_dark_mode", next ? "1" : "0");
  applyTheme(next);
});

render();
      const el = document.getElementById("people-search");
      if (el) {
        el.focus();
        el.setSelectionRange(el.value.length, el.value.length);
      }
    });
  }

  document.querySelectorAll("[data-person]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.signedInUser = btn.dataset.person;
      localStorage.setItem(STORAGE_KEY, state.signedInUser);
      const themeBtn = document.getElementById("theme-toggle");
function applyTheme(dark) {
  document.documentElement.classList.toggle("dark", dark);
  if (themeBtn) themeBtn.textContent = dark ? "Light" : "Dark";
}
applyTheme(localStorage.getItem("congregation_dark_mode") === "1");
themeBtn?.addEventListener("click", () => {
  const next = !document.documentElement.classList.contains("dark");
  localStorage.setItem("congregation_dark_mode", next ? "1" : "0");
  applyTheme(next);
});

render();
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  });
}

document.querySelectorAll("[data-tab]").forEach((btn) => {
  btn.addEventListener("click", () => {
    state.activeTab = btn.dataset.tab;
    const themeBtn = document.getElementById("theme-toggle");
function applyTheme(dark) {
  document.documentElement.classList.toggle("dark", dark);
  if (themeBtn) themeBtn.textContent = dark ? "Light" : "Dark";
}
applyTheme(localStorage.getItem("congregation_dark_mode") === "1");
themeBtn?.addEventListener("click", () => {
  const next = !document.documentElement.classList.contains("dark");
  localStorage.setItem("congregation_dark_mode", next ? "1" : "0");
  applyTheme(next);
});

render();
    window.scrollTo({ top: 0, behavior: "smooth" });
  });
});

const themeBtn = document.getElementById("theme-toggle");
function applyTheme(dark) {
  document.documentElement.classList.toggle("dark", dark);
  if (themeBtn) themeBtn.textContent = dark ? "Light" : "Dark";
}
applyTheme(localStorage.getItem("congregation_dark_mode") === "1");
themeBtn?.addEventListener("click", () => {
  const next = !document.documentElement.classList.contains("dark");
  localStorage.setItem("congregation_dark_mode", next ? "1" : "0");
  applyTheme(next);
});

render();
