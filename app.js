import { CONGREGATION_NAME, MIDWEEK_MEETINGS, WEEKEND_MEETINGS } from "./data.js?v=20261226i";

function toIsoDate(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

const WEEKS = MIDWEEK_MEETINGS.map((mw) => {
  const mwDate = new Date(`${mw.id}T00:00:00`);
  const sunDate = new Date(mwDate);
  sunDate.setDate(mwDate.getDate() + 4);
  const sunId = toIsoDate(sunDate);
  const we = WEEKEND_MEETINGS.find((w) => w.id === sunId) || null;
  return { id: mw.id, sunId, midweek: mw, weekend: we };
});

function getCurrentWeekIndex() {
  const todayId = toIsoDate(new Date());
  const idx = WEEKS.findIndex((w) => todayId <= w.sunId);
  return idx >= 0 ? idx : Math.max(0, WEEKS.length - 1);
}

const CURRENT_WEEK_INDEX = getCurrentWeekIndex();
const CURRENT_WEEK_ID = WEEKS[CURRENT_WEEK_INDEX]?.id || null;

const STORAGE_KEY = "congregation_signed_in_user";
const THEME_KEY = "congregation_dark_mode";
const CHAIRMAN_KEY = "congregation_chairman_mode";

const state = {
  activeTab: "home",
  weekIndex: CURRENT_WEEK_INDEX,
  signedInUser: localStorage.getItem(STORAGE_KEY) || "",
  peopleSearch: "",
  chairmanMode: localStorage.getItem(CHAIRMAN_KEY) === "1",
};

const mainEl = document.getElementById("main-content");
const congNameEl = document.getElementById("congregation-name");
const themeMetaEl = document.querySelector('meta[name="theme-color"]');
const themeBtn = document.getElementById("theme-toggle");

if (CONGREGATION_NAME) {
  if (congNameEl) congNameEl.textContent = CONGREGATION_NAME;
  document.title = "Kyoto Kamogawa Congregation Meeting";
}

const MONTH_ABBR = ["Jan.", "Feb.", "Mar.", "Apr.", "May", "June", "July", "Aug.", "Sept.", "Oct.", "Nov.", "Dec."];

function formatDate(dateStr) {
  if (!dateStr) return "";
  const m = String(dateStr).match(/(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (!m) return dateStr;
  const year = Number(m[1]);
  const month = Number(m[2]) - 1;
  const day = Number(m[3]);
  return `${MONTH_ABBR[month] || ""} ${day}, ${year}`;
}

function formatShortDate(dateStr) {
  if (!dateStr) return "";
  const m = String(dateStr).match(/(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (!m) return dateStr;
  const month = Number(m[2]) - 1;
  const day = Number(m[3]);
  return `${MONTH_ABBR[month] || ""} ${day}`;
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}


function parseCbs(assignee) {
  if (!assignee || !assignee.includes("/")) return null;
  const [conductor, reader] = assignee.split("/").map((s) => s.trim());
  if (!conductor || !reader) return null;
  return { conductor, reader };
}

function parseMinistryPair(assignee) {
  if (!assignee || !assignee.includes("&")) return null;
  const [publisher, assistant] = assignee.split("&").map((s) => s.trim());
  if (!publisher || !assistant) return null;
  return { publisher, assistant };
}

function isMine(assigneeText) {
  if (!state.signedInUser || !assigneeText) return false;
  return assigneeText.toLowerCase().includes(state.signedInUser.toLowerCase());
}

function getInitials(name) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .map((n) => n[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

const DUTY_LABELS = {
  security: "Security",
  stage: "Stage",
  microphones: "Microphones",
  sound: "Sound",
};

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
    if (m.duties) Object.values(m.duties).forEach(addNames);
  });
  WEEKEND_MEETINGS.forEach((w) => {
    addNames(w.speaker);
    addNames(w.chairman);
    addNames(w.wtReader);
    addNames(w.awaySpeakers);
    if (w.duties) Object.values(w.duties).forEach(addNames);
  });
  return Array.from(counts.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([name, count]) => ({ name, count }));
}

function isWeekendNext() {
  const day = new Date().getDay();
  return day === 4 || day === 5 || day === 6 || day === 0;
}

function getPersonAssignments(name) {
  const results = [];
  const match = (s) => s && s.toLowerCase().includes(name.toLowerCase());
  MIDWEEK_MEETINGS.forEach((m) => {
    if (match(m.chairman)) results.push({ isoDate: m.id, date: m.date, type: "Midweek", role: "Chairman" });
    if (match(m.openingPrayer)) results.push({ isoDate: m.id, date: m.date, type: "Midweek", role: "Opening Prayer" });
    if (match(m.closingPrayer)) results.push({ isoDate: m.id, date: m.date, type: "Midweek", role: "Closing Prayer" });
    [...m.treasures, ...m.ministry, ...m.living].forEach((p) => {
      if (p.title === "Congregation Bible Study") {
        const cbs = parseCbs(p.assignee);
        if (cbs) {
          if (match(cbs.conductor)) results.push({ isoDate: m.id, date: m.date, type: "Midweek", role: `${p.title} — Conductor (${p.duration})` });
          if (match(cbs.reader)) results.push({ isoDate: m.id, date: m.date, type: "Midweek", role: `${p.title} — Reader (${p.duration})` });
          return;
        }
      }
      if (m.ministry.includes(p)) {
        const pair = parseMinistryPair(p.assignee);
        if (pair) {
          if (match(pair.publisher)) results.push({ isoDate: m.id, date: m.date, type: "Midweek", role: `${p.title} — Publisher (${p.duration})` });
          if (match(pair.assistant)) results.push({ isoDate: m.id, date: m.date, type: "Midweek", role: `${p.title} — Assistant (${p.duration})` });
          return;
        }
      }
      if (match(p.assignee)) results.push({ isoDate: m.id, date: m.date, type: "Midweek", role: `${p.title} (${p.duration})` });
    });
    if (m.duties) {
      Object.entries(DUTY_LABELS).forEach(([key, label]) => {
        if (match(m.duties[key])) results.push({ isoDate: m.id, date: m.date, type: "Midweek Duty", role: label });
      });
    }
  });
  WEEKEND_MEETINGS.forEach((w) => {
    if (match(w.speaker)) results.push({ isoDate: w.id, date: w.date, type: "Weekend", role: `Public Talk: ${w.talkTitle}` });
    if (match(w.chairman)) results.push({ isoDate: w.id, date: w.date, type: "Weekend", role: "Weekend Chairman" });
    if (match(w.wtReader)) results.push({ isoDate: w.id, date: w.date, type: "Weekend", role: "Watchtower Reader" });
    if (match(w.awaySpeakers)) results.push({ isoDate: w.id, date: w.date, type: "Weekend", role: `Away Speaker: ${w.awaySpeakers}` });
    if (w.duties) {
      Object.entries(DUTY_LABELS).forEach(([key, label]) => {
        if (match(w.duties[key])) results.push({ isoDate: w.id, date: w.date, type: "Weekend Duty", role: label });
      });
    }
  });
  return results.sort((a, b) => a.isoDate.localeCompare(b.isoDate));
}

function getSplitAssignments(name) {
  const todayId = toIsoDate(new Date());
  const all = getPersonAssignments(name);
  const upcoming = all.filter((a) => a.isoDate >= todayId);
  const completed = all.filter((a) => a.isoDate < todayId).reverse();
  return { upcoming, completed };
}

function renderWeekStrip() {
  return `
    <div class="week-strip" role="tablist" aria-label="Select Week">
      ${WEEKS.map((w, idx) => {
        const shortDate = formatShortDate(w.midweek.date);
        const isCurrent = w.id === CURRENT_WEEK_ID;
        const isActive = idx === state.weekIndex;
        return `
          <button
            class="week-pill ${isActive ? "active" : ""} ${isCurrent ? "is-current" : ""}"
            data-week-idx="${idx}"
            type="button"
            role="tab"
            aria-selected="${isActive}"
          >
            <span class="week-pill-date">${escapeHtml(shortDate)}</span>
            <span class="week-pill-tag">${isCurrent ? "This Week" : escapeHtml(w.midweek.bibleReading)}</span>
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
  const isCurrentWeek = week.id === CURRENT_WEEK_ID;
  const includeMidweek = !isCurrentWeek || !isWeekendNext();

  if (includeMidweek) {
    if (isMine(mw.chairman)) weekParts.push("Midweek Chairman");
    if (isMine(mw.openingPrayer)) weekParts.push("Opening Prayer");
    if (isMine(mw.closingPrayer)) weekParts.push("Closing Prayer");
    [...mw.treasures, ...mw.ministry, ...mw.living].forEach((p) => {
      if (p.title === "Congregation Bible Study") {
        const cbs = parseCbs(p.assignee);
        if (cbs) {
          if (isMine(cbs.conductor)) weekParts.push("Bible Study (Conductor)");
          if (isMine(cbs.reader)) weekParts.push("Bible Study (Reader)");
          return;
        }
      }
      if (mw.ministry.includes(p)) {
        const pair = parseMinistryPair(p.assignee);
        if (pair) {
          if (isMine(pair.publisher)) weekParts.push(`${p.title} (Publisher)`);
          if (isMine(pair.assistant)) weekParts.push(`${p.title} (Assistant)`);
          return;
        }
      }
      if (isMine(p.assignee)) weekParts.push(p.title);
    });
    if (mw.duties) {
      Object.entries(DUTY_LABELS).forEach(([key, label]) => {
        if (isMine(mw.duties[key])) weekParts.push(`Midweek ${label}`);
      });
    }
  }
  if (we) {
    if (isMine(we.speaker)) weekParts.push("Public Talk");
    if (isMine(we.chairman)) weekParts.push("Weekend Chairman");
    if (isMine(we.wtReader)) weekParts.push("WT Reader");
    if (isMine(we.awaySpeakers)) weekParts.push("Away Speaker");
    if (we.duties) {
      Object.entries(DUTY_LABELS).forEach(([key, label]) => {
        if (isMine(we.duties[key])) weekParts.push(`Weekend ${label}`);
      });
    }
  }

  let stripSummary = weekParts.join(" · ");
  if (!stripSummary) {
    if (isCurrentWeek) {
      const { upcoming } = getSplitAssignments(state.signedInUser);
      if (upcoming.length) {
        const next = upcoming[0];
        stripSummary = `Next: ${formatShortDate(next.date)} · ${next.role}`;
      } else {
        stripSummary = "No upcoming parts";
      }
    } else {
      stripSummary = "No parts this week";
    }
  }

  return `
    <div class="my-strip">
      <div class="my-strip-text">
        <div class="my-strip-name">${escapeHtml(state.signedInUser)}</div>
        <div class="my-strip-parts">${escapeHtml(stripSummary)}</div>
      </div>
      <div class="my-strip-right">
        <div class="avatar">${escapeHtml(getInitials(state.signedInUser))}</div>
        <button class="signout-btn" id="quick-signout" type="button">Sign Out</button>
      </div>
    </div>
  `;
}

function renderAwaySpeakerChip(awaySpeakers) {
  if (!awaySpeakers) return "";
  return `
    <div class="stage-chip full ${isMine(awaySpeakers) ? "mine" : ""}">
      <div class="stage-role">Away Speaker</div>
      <div class="stage-name">${escapeHtml(awaySpeakers)}</div>
    </div>
  `;
}

function getMyDutiesList(duties) {
  if (!state.signedInUser || !duties) return [];
  return Object.entries(DUTY_LABELS)
    .filter(([key]) => isMine(duties[key]))
    .map(([, label]) => label);
}

function renderMyDutiesChip(duties) {
  const mine = getMyDutiesList(duties);
  if (!mine.length) return "";
  return `
    <div class="stage-chip full mine">
      <div class="stage-role">Your Duties</div>
      <div class="stage-name">${escapeHtml(mine.join(" · "))}</div>
    </div>
  `;
}

function renderDutiesSection(duties, heading = "Duties") {
  if (!duties) return "";
  const entries = Object.entries(DUTY_LABELS).filter(([key]) => duties[key]);
  if (!entries.length) return "";

  return `
    <div class="timeline-group">
      <div class="timeline-label sage">${escapeHtml(heading)}</div>
      <div class="stage-chips">
        ${entries
          .map(([key, label]) => {
            const val = duties[key];
            const names = val
              .split("&")
              .map((n) => escapeHtml(n.trim()))
              .join(' <span class="duty-sep">&amp;</span> ');
            return `
              <div class="stage-chip ${isMine(val) ? "mine" : ""}">
                <div class="stage-role">${escapeHtml(label)}</div>
                <div class="duty-names">${names}</div>
              </div>
            `;
          })
          .join("")}
      </div>
    </div>
  `;
}

function renderHome() {
  const week = WEEKS[state.weekIndex];
  const mw = week.midweek;
  const we = week.weekend;
  const bibleStudyAssignee = mw.living[mw.living.length - 1]?.assignee || "TBD";
  const isCurrentWeek = week.id === CURRENT_WEEK_ID;
  const weekendFirst = isCurrentWeek && isWeekendNext();

  const midweekCard = `
      <section class="bento-card midweek">
        <div class="bento-top">
          <span class="pill-badge teal">Midweek${isCurrentWeek && !weekendFirst ? " · Next" : ""}</span>
          <span class="bento-date">${escapeHtml(formatDate(mw.date))}</span>
        </div>
        <div>
          <h2 class="bento-title">${escapeHtml(mw.bibleReading)}</h2>
          <p class="bento-sub">Our Christian Life and Ministry</p>
        </div>
        <div class="stage-chips">
          <div class="stage-chip ${isMine(mw.chairman) ? "mine" : ""}">
            <div class="stage-role">Chairman</div>
            <div class="stage-name">${escapeHtml(mw.chairman)}</div>
          </div>
          <div class="stage-chip ${isMine(mw.openingPrayer) ? "mine" : ""}">
            <div class="stage-role">Opening Prayer</div>
            <div class="stage-name">${escapeHtml(mw.openingPrayer)}</div>
          </div>
          <div class="stage-chip ${isMine(bibleStudyAssignee) ? "mine" : ""}">
            <div class="stage-role">Bible Study</div>
            ${(() => {
              const cbs = parseCbs(bibleStudyAssignee);
              if (!cbs) return `<div class="stage-name">${escapeHtml(bibleStudyAssignee)}</div>`;
              return `
                <div class="cbs-chip-lines">
                  <div class="cbs-chip-line"><span class="cbs-chip-label">Conductor</span> <span class="cbs-chip-name">${escapeHtml(cbs.conductor)}</span></div>
                  <div class="cbs-chip-line"><span class="cbs-chip-label">Reader</span> <span class="cbs-chip-name">${escapeHtml(cbs.reader)}</span></div>
                </div>
              `;
            })()}
          </div>
          <div class="stage-chip ${isMine(mw.closingPrayer) ? "mine" : ""}">
            <div class="stage-role">Closing Prayer</div>
            <div class="stage-name">${escapeHtml(mw.closingPrayer)}</div>
          </div>
          ${renderMyDutiesChip(mw.duties)}
        </div>
        <button class="bento-action" data-jump="midweek" type="button">
          <span>Open Timeline (${mw.treasures.length + mw.ministry.length + mw.living.length} parts)</span>
          <span>→</span>
        </button>
      </section>`;

  const weekendCard = `
      <section class="bento-card weekend">
        <div class="bento-top">
          <span class="pill-badge indigo">Weekend${weekendFirst ? " · Next" : ""}</span>
          <span class="bento-date">${we ? escapeHtml(formatDate(we.date)) : "TBD"}</span>
        </div>
        ${
          we
            ? `
          <div>
            <h2 class="bento-title">${escapeHtml(we.talkTitle)}</h2>
            <p class="bento-sub">Public Talk &amp; Watchtower Study</p>
          </div>
          <div class="stage-chips">
            <div class="stage-chip ${isMine(we.speaker) ? "mine" : ""}">
              <div class="stage-role">Speaker</div>
              <div class="stage-name">${escapeHtml(we.speaker || "TBD")}</div>
            </div>
            <div class="stage-chip ${isMine(we.chairman) ? "mine" : ""}">
              <div class="stage-role">Chairman</div>
              <div class="stage-name">${escapeHtml(we.chairman || "TBD")}</div>
            </div>
            <div class="stage-chip ${isMine(we.wtReader) ? "mine" : ""}">
              <div class="stage-role">Watchtower Study · Reader</div>
              <div class="stage-name">${escapeHtml(we.wtReader || "TBD")}</div>
              ${we.wtTitle ? `<div class="wt-title">${escapeHtml(we.wtTitle)}</div>` : ""}
            </div>
            <div class="stage-chip">
              <div class="stage-role">Hospitality</div>
              <div class="stage-name">${escapeHtml(we.hospitality || "—")}</div>
            </div>
            ${renderAwaySpeakerChip(we.awaySpeakers)}
            ${renderMyDutiesChip(we.duties)}
          </div>
          <button class="bento-action" data-jump="weekend" type="button">
            <span>View All Public Talks</span>
            <span>→</span>
          </button>
        `
            : `<p class="bento-sub">No weekend schedule listed.</p>`
        }
      </section>`;

  return `
    ${renderWeekStrip()}
    ${renderSignedInStrip(week)}
    <div class="bento-grid">
      ${weekendFirst ? `${weekendCard}${midweekCard}` : `${midweekCard}${weekendCard}`}
    </div>
  `;
}

function formatCompactDetail(detail) {
  if (!detail) return "";
  const cleaned = detail.replace(/\s*—\s*Theme:.*$/i, "").trim();
  const sentences = cleaned.split(/\.\s+/);
  const first = sentences[0].replace(/\.$/, "").trim();
  if (/^(Discussion|Demonstration|Talk)$/i.test(first) && sentences[1]) {
    const second = sentences[1].replace(/\.$/, "").trim();
    return `${first} · ${second.length > 42 ? second.slice(0, 40).trimEnd() + "…" : second}`;
  }
  return first;
}

function formatAssignee(assignee, isMinistry, title = "") {
  if (!assignee) return "TBD";
  if (title === "Congregation Bible Study") {
    const cbs = parseCbs(assignee);
    if (cbs) {
      return `<span class="cbs-inline"><span class="cbs-pair"><span class="cbs-role-tag">Conductor</span> ${escapeHtml(cbs.conductor)}</span><span class="cbs-sep" aria-hidden="true">·</span><span class="cbs-pair"><span class="cbs-role-tag">Reader</span> ${escapeHtml(cbs.reader)}</span></span>`;
    }
  }
  if (!isMinistry || !assignee.includes("&")) return escapeHtml(assignee);
  const [main, ...rest] = assignee.split("&");
  return `<span class="ministry-main">${escapeHtml(main.trim())}</span> <span class="ministry-partner">&amp;&nbsp;${escapeHtml(rest.join("&").trim())}</span>`;
}

function renderTimelineParts(parts, isMinistry = false) {
  return parts
    .map(
      (p) => `
      <div class="timeline-item ${isMine(p.assignee) ? "highlighted" : ""}">
        <div class="tl-top">
          <span class="tl-title">
            <span class="tl-num-badge">${escapeHtml(p.num)}</span>
            <span>${escapeHtml(p.title)}${p.subtitle ? ` (${escapeHtml(p.subtitle)})` : ""}</span>
          </span>
          <span class="tl-time">${escapeHtml(p.duration)}</span>
        </div>
        ${(() => {
          const detailText = isMinistry && !state.chairmanMode ? formatCompactDetail(p.detail) : p.detail;
          return detailText ? `<div class="tl-detail">${escapeHtml(detailText)}</div>` : "";
        })()}
        ${(!isMinistry || state.chairmanMode) && p.studyPoint ? `<div class="tl-study-point">${escapeHtml(p.studyPoint)}</div>` : ""}
        ${
          state.chairmanMode && p.chairmanNote
            ? `<div class="chairman-note"><strong>Chairman Note:</strong> ${escapeHtml(p.chairmanNote)}</div>`
            : ""
        }
        <div class="tl-bottom">
          <span class="tl-person">${formatAssignee(p.assignee, isMinistry, p.title)}</span>
          ${p.hall ? `<span class="tl-hall">${escapeHtml(p.hall)}</span>` : ""}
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
    ${
      state.chairmanMode
        ? `<div class="chairman-banner">
            <div>
              <div>Chairman Mode</div>
              <div class="chairman-banner-sub">Full notes &amp; study points shown · Hold Midweek to exit</div>
            </div>
            <button class="chairman-exit-btn" id="chairman-exit-btn" type="button">Turn Off</button>
          </div>`
        : ""
    }
    <div class="stage-chips">
      <div class="stage-chip"><div class="stage-role">Bible Reading</div><div class="stage-name">${escapeHtml(mw.bibleReading)}</div></div>
      <div class="stage-chip ${isMine(mw.chairman) ? "mine" : ""}"><div class="stage-role">Chairman</div><div class="stage-name">${escapeHtml(mw.chairman)}</div></div>
      <div class="stage-chip ${isMine(mw.openingPrayer) ? "mine" : ""}"><div class="stage-role">Opening Prayer</div><div class="stage-name">${escapeHtml(mw.openingPrayer)}</div></div>
      <div class="stage-chip ${isMine(mw.closingPrayer) ? "mine" : ""}"><div class="stage-role">Closing Prayer</div><div class="stage-name">${escapeHtml(mw.closingPrayer)}</div></div>
    </div>

    <div class="timeline-group">
      <div class="timeline-label teal">Treasures From God’s Word</div>
      <div class="timeline-list">${renderTimelineParts(mw.treasures)}</div>
    </div>

    <div class="timeline-group">
      <div class="timeline-label amber">Apply Yourself to the Field Ministry</div>
      <div class="timeline-list">${renderTimelineParts(mw.ministry, true)}</div>
    </div>

    <div class="timeline-group">
      <div class="timeline-label crimson">Living as Christians</div>
      <div class="timeline-list">${renderTimelineParts(mw.living)}</div>
    </div>

    ${renderDutiesSection(mw.duties, "Midweek Duties")}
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
        <div class="bento-top">
          <span class="pill-badge indigo">Selected Weekend</span>
          <span class="bento-date">${escapeHtml(formatDate(we.date))}</span>
        </div>
        <div>
          <h2 class="bento-title">${escapeHtml(we.talkTitle)}</h2>
          ${we.openingSong ? `<p class="bento-sub">Opening Song: ${escapeHtml(we.openingSong)}</p>` : ""}
        </div>
        <div class="stage-chips">
          <div class="stage-chip ${isMine(we.speaker) ? "mine" : ""}">
            <div class="stage-role">Speaker</div>
            <div class="stage-name">${escapeHtml(we.speaker || "TBD")}</div>
          </div>
          <div class="stage-chip ${isMine(we.chairman) ? "mine" : ""}">
            <div class="stage-role">Chairman</div>
            <div class="stage-name">${escapeHtml(we.chairman || "TBD")}</div>
          </div>
          <div class="stage-chip ${isMine(we.wtReader) ? "mine" : ""}">
            <div class="stage-role">Watchtower Study · Reader</div>
            <div class="stage-name">${escapeHtml(we.wtReader || "TBD")}</div>
            ${we.wtTitle ? `<div class="wt-title">${escapeHtml(we.wtTitle)}</div>` : ""}
          </div>
          <div class="stage-chip">
            <div class="stage-role">Hospitality</div>
            <div class="stage-name">${escapeHtml(we.hospitality || "—")}</div>
          </div>
          ${renderAwaySpeakerChip(we.awaySpeakers)}
        </div>
      </section>
      ${renderDutiesSection(we.duties, "Weekend Duties")}
    `
        : ""
    }

    <div class="timeline-group">
      <div class="timeline-label indigo">All Scheduled Public Talks (Dec 2026 – Mar 2027)</div>
      <div class="timeline-list">
        ${WEEKEND_MEETINGS.map(
          (w) => `
          <div class="timeline-item ${isMine(w.speaker) || isMine(w.chairman) || isMine(w.wtReader) || isMine(w.awaySpeakers) ? "highlighted" : ""}">
            <div class="tl-top">
              <span class="tl-title">${w.talkNum ? `#${escapeHtml(w.talkNum)} — ` : ""}${escapeHtml(w.talkTitle)}</span>
              <span class="tl-time">${escapeHtml(formatDate(w.date))}</span>
            </div>
            <div class="tl-bottom">
              <span class="tl-person">${escapeHtml(w.speaker || "TBD")}${w.speakerCong ? ` (${escapeHtml(w.speakerCong)})` : ""}</span>
              ${w.chairman ? `<span class="tl-hall">Chair: ${escapeHtml(w.chairman)}</span>` : ""}
            </div>
            ${w.awaySpeakers ? `<div class="tl-away">Away: ${escapeHtml(w.awaySpeakers)}</div>` : ""}
          </div>
        `
        ).join("")}
      </div>
    </div>
  `;
}

function renderPeopleGrid() {
  const query = state.peopleSearch.trim().toLowerCase();
  const people = getAllPeople().filter((p) => p.name.toLowerCase().includes(query));

  if (!people.length) {
    return `<div class="empty-state">No matching names found for “${escapeHtml(state.peopleSearch)}”.</div>`;
  }

  return people
    .map(
      (p) => `
        <button class="person-chip ${state.signedInUser === p.name ? "active" : ""}" data-person="${escapeHtml(p.name)}" type="button">
          <span class="person-avatar-mini">${escapeHtml(getInitials(p.name))}</span>
          <div class="person-info">
            <span class="person-name">${escapeHtml(p.name)}</span>
            <span class="person-count">${p.count} part${p.count === 1 ? "" : "s"}</span>
          </div>
        </button>
      `
    )
    .join("");
}

function renderSignIn() {
  const { upcoming, completed } = state.signedInUser
    ? getSplitAssignments(state.signedInUser)
    : { upcoming: [], completed: [] };

  return `
    <div class="bento-card midweek">
      <h2 class="bento-title">${state.signedInUser ? `Signed in as ${escapeHtml(state.signedInUser)}` : "Sign In"}</h2>
      <p class="bento-sub">${state.signedInUser ? "Your parts are automatically highlighted everywhere." : "Tap your name to personalize your schedule."}</p>
    </div>

    ${
      state.signedInUser
        ? `
      <div class="timeline-group">
        <div class="section-header-row">
          <div class="timeline-label teal">Your Upcoming Parts (${upcoming.length})</div>
          <button class="signout-btn" id="signin-page-signout" type="button">Sign Out</button>
        </div>
        <div class="timeline-list">
          ${
            upcoming.length
              ? upcoming
                  .map(
                    (a, idx) => `
            <div class="timeline-item highlighted">
              <div class="tl-top">
                <span class="tl-title">${idx === 0 ? `<span class="next-tag">Next</span>` : ""}${escapeHtml(a.role)}</span>
                <span class="tl-time">${escapeHtml(formatDate(a.date))}</span>
              </div>
              <div class="tl-bottom">
                <span class="tl-hall">${escapeHtml(a.type)}</span>
              </div>
            </div>
          `
                  )
                  .join("")
              : `<div class="empty-state">No upcoming parts scheduled.</div>`
          }
        </div>
      </div>

      ${
        completed.length
          ? `
      <div class="timeline-group">
        <div class="timeline-label indigo">Completed Parts (${completed.length})</div>
        <div class="timeline-list">
          ${completed
            .map(
              (a) => `
            <div class="timeline-item completed">
              <div class="tl-top">
                <span class="tl-title">${escapeHtml(a.role)}</span>
                <span class="tl-time">${escapeHtml(formatDate(a.date))}</span>
              </div>
              <div class="tl-bottom">
                <span class="tl-hall">${escapeHtml(a.type)}</span>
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
    `
        : ""
    }

    <input
      type="search"
      id="people-search"
      class="search-input"
      placeholder="Search your name..."
      aria-label="Search your name"
      value="${escapeHtml(state.peopleSearch)}"
    />

    <div class="people-grid" id="people-grid">
      ${renderPeopleGrid()}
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

let hasCenteredInitialWeek = false;
let toastTimer = null;

function showToast(message) {
  let toast = document.getElementById("app-toast");
  if (!toast) {
    toast = document.createElement("div");
    toast.id = "app-toast";
    toast.className = "toast";
    toast.setAttribute("role", "status");
    toast.setAttribute("aria-live", "polite");
    document.body.appendChild(toast);
  }
  toast.textContent = message;
  toast.classList.add("visible");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("visible"), 2200);
}

function setChairmanMode(next) {
  state.chairmanMode = next;
  localStorage.setItem(CHAIRMAN_KEY, next ? "1" : "0");
  state.activeTab = "midweek";
  navigator.vibrate?.(35);
  showToast(next ? "Chairman Mode ON" : "Chairman Mode OFF");
  render();
}

function restoreWeekStripScroll(prevScrollLeft, centerInitial = false) {
  const strip = mainEl.querySelector(".week-strip");
  if (!strip) return;
  const activePill = strip.querySelector(".week-pill.active");

  if (typeof prevScrollLeft === "number") {
    strip.scrollLeft = prevScrollLeft;
  }

  if (!activePill) return;

  if (centerInitial) {
    activePill.scrollIntoView({ inline: "center", block: "nearest", behavior: "auto" });
    return;
  }

  const stripRect = strip.getBoundingClientRect();
  const pillRect = activePill.getBoundingClientRect();
  if (pillRect.left < stripRect.left + 8 || pillRect.right > stripRect.right - 8) {
    activePill.scrollIntoView({ inline: "nearest", block: "nearest", behavior: "smooth" });
  }
}

const MOON_ICON = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>`;
const SUN_ICON = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/></svg>`;

function applyTheme(dark) {
  document.documentElement.classList.toggle("dark", dark);
  if (themeBtn) {
    themeBtn.innerHTML = dark ? SUN_ICON : MOON_ICON;
    themeBtn.setAttribute("aria-label", dark ? "Switch to Light Mode" : "Switch to Dark Mode");
    themeBtn.setAttribute("title", dark ? "Switch to Light Mode" : "Switch to Dark Mode");
    themeBtn.setAttribute("aria-pressed", String(dark));
  }
  const brandIconImg = document.getElementById("brand-icon-img");
  if (brandIconImg) {
    brandIconImg.src = dark ? "icon-dark.png?v=20261226i" : "icon.png?v=20261226i";
  }
  if (themeMetaEl) {
    themeMetaEl.setAttribute("content", dark ? "#1f1e1c" : "#f5ebd9");
  }
}

if ("serviceWorker" in navigator) {
  let hasController = Boolean(navigator.serviceWorker.controller);
  let reloading = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (!hasController) {
      hasController = true;
      return;
    }
    if (reloading) return;
    reloading = true;
    window.location.reload();
  });

  window.addEventListener("load", () => {
    navigator.serviceWorker
      .register("./sw.js?v=20261226i", { updateViaCache: "none" })
      .then((reg) => {
        reg.update().catch(() => {});
        document.addEventListener("visibilitychange", () => {
          if (document.visibilityState === "visible") {
            reg.update().catch(() => {});
          }
        });
      })
      .catch(() => {});
  });
}

function bindPersonChips() {
  document.querySelectorAll("[data-person]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.signedInUser = btn.dataset.person;
      localStorage.setItem(STORAGE_KEY, state.signedInUser);
      render();
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  });
}

function signOut() {
  state.signedInUser = "";
  localStorage.removeItem(STORAGE_KEY);
  render();
}

function attachEvents() {
  document.querySelectorAll("[data-week-idx]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.weekIndex = Number(btn.dataset.weekIdx);
      render();
    });
  });

  document.getElementById("quick-signout")?.addEventListener("click", signOut);
  document.getElementById("chairman-exit-btn")?.addEventListener("click", () => setChairmanMode(false));
  document.getElementById("signin-page-signout")?.addEventListener("click", signOut);

  document.querySelectorAll("[data-jump]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.activeTab = btn.dataset.jump;
      render();
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  });

  const searchInput = document.getElementById("people-search");
  if (searchInput) {
    searchInput.addEventListener("input", (e) => {
      state.peopleSearch = e.target.value;
      const grid = document.getElementById("people-grid");
      if (grid) {
        grid.innerHTML = renderPeopleGrid();
        bindPersonChips();
      }
    });
  }

  bindPersonChips();
}

const headerDateEl = document.getElementById("header-date");

function getHeaderDateText() {
  const week = WEEKS[state.weekIndex];
  if (!week) return "";
  if (state.activeTab === "midweek") return formatShortDate(week.midweek.date);
  if (state.activeTab === "weekend") return formatShortDate(week.weekend.date);
  if (state.activeTab === "home") return formatShortDate(week.midweek.date);
  return "";
}

function updateHeaderDate() {
  if (!headerDateEl) return;
  const text = getHeaderDateText();
  headerDateEl.textContent = text;
  const show = Boolean(text) && window.scrollY > 70;
  headerDateEl.classList.toggle("visible", show);
  headerDateEl.setAttribute("aria-hidden", String(!show));
}

window.addEventListener("scroll", updateHeaderDate, { passive: true });

function render() {
  const prevStrip = mainEl.querySelector(".week-strip");
  const prevScrollLeft = prevStrip ? prevStrip.scrollLeft : null;

  updateNavLabels();
  document.querySelectorAll("[data-tab]").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.tab === state.activeTab);
  });

  if (state.activeTab === "home") mainEl.innerHTML = renderHome();
  else if (state.activeTab === "midweek") mainEl.innerHTML = renderMidweek();
  else if (state.activeTab === "weekend") mainEl.innerHTML = renderWeekend();
  else if (state.activeTab === "signin") mainEl.innerHTML = renderSignIn();

  attachEvents();

  if (mainEl.querySelector(".week-strip")) {
    restoreWeekStripScroll(prevScrollLeft, !hasCenteredInitialWeek);
    hasCenteredInitialWeek = true;
  }

  updateHeaderDate();
}

// One-time global listeners
document.querySelectorAll("[data-tab]").forEach((btn) => {
  let pressTimer = null;
  let longPressed = false;

  if (btn.dataset.tab === "midweek") {
    const cancelPress = () => {
      if (pressTimer) {
        clearTimeout(pressTimer);
        pressTimer = null;
      }
    };

    btn.addEventListener("pointerdown", (e) => {
      if (e.button && e.button !== 0) return;
      longPressed = false;
      pressTimer = setTimeout(() => {
        longPressed = true;
        pressTimer = null;
        setChairmanMode(!state.chairmanMode);
      }, 550);
    });

    btn.addEventListener("pointerup", cancelPress);
    btn.addEventListener("pointerleave", cancelPress);
    btn.addEventListener("pointercancel", cancelPress);
    btn.addEventListener("contextmenu", (e) => e.preventDefault());
  }

  btn.addEventListener("click", (e) => {
    if (longPressed) {
      longPressed = false;
      e.preventDefault();
      return;
    }
    state.activeTab = btn.dataset.tab;
    render();
    window.scrollTo({ top: 0, behavior: "smooth" });
  });
});

applyTheme(localStorage.getItem(THEME_KEY) === "1");
themeBtn?.addEventListener("click", () => {
  const next = !document.documentElement.classList.contains("dark");
  localStorage.setItem(THEME_KEY, next ? "1" : "0");
  applyTheme(next);
});

// Left-right swipe to switch between bottom menu tabs
const TAB_ORDER = ["home", "midweek", "weekend", "signin"];
let touchStartX = 0;
let touchStartY = 0;
let touchIgnore = false;

document.addEventListener(
  "touchstart",
  (e) => {
    if (e.touches.length !== 1) {
      touchIgnore = true;
      return;
    }
    const target = e.target;
    touchIgnore = Boolean(
      target.closest?.(".week-strip, input, textarea, select, [data-no-swipe]")
    );
    touchStartX = e.touches[0].clientX;
    touchStartY = e.touches[0].clientY;
  },
  { passive: true }
);

document.addEventListener(
  "touchend",
  (e) => {
    if (touchIgnore || e.changedTouches.length !== 1) return;
    const dx = e.changedTouches[0].clientX - touchStartX;
    const dy = e.changedTouches[0].clientY - touchStartY;
    if (Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.5) return;

    const currentIdx = TAB_ORDER.indexOf(state.activeTab);
    if (currentIdx === -1) return;
    const nextIdx = dx < 0 ? currentIdx + 1 : currentIdx - 1;
    if (nextIdx < 0 || nextIdx >= TAB_ORDER.length) return;

    state.activeTab = TAB_ORDER[nextIdx];
    render();
    window.scrollTo({ top: 0, behavior: "smooth" });
  },
  { passive: true }
);

render();
