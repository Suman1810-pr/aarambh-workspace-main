/*
 * Behaviour for the Phase 0 static prototypes: shell, icons, theme toggle,
 * tabs, star rating, timer dock, and the day timeline.
 * Sample content only. Nothing here talks to a server.
 */
(function () {
  "use strict";

  // Lucide-style outlines, 24px grid, 1.5 stroke (set in CSS).
  var ICONS = {
    dashboard:
      '<rect width="7" height="9" x="3" y="3" rx="1"/><rect width="7" height="5" x="14" y="3" rx="1"/><rect width="7" height="9" x="14" y="12" rx="1"/><rect width="7" height="5" x="3" y="16" rx="1"/>',
    home: '<path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M9 22V12h6v10"/>',
    tasks: '<path d="m9 11 3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/>',
    clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
    calendar: '<rect width="18" height="18" x="3" y="4" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
    users:
      '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
    user: '<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
    folder:
      '<path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/>',
    chart: '<path d="M3 3v18h18"/><path d="M8 17V9M13 17V5M18 17v-3"/>',
    star: '<path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/>',
    target: '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>',
    bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>',
    search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/>',
    moon: '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>',
    play: '<path d="M6 3l14 9-14 9V3z"/>',
    pause: '<rect x="14" y="4" width="4" height="16" rx="1"/><rect x="6" y="4" width="4" height="16" rx="1"/>',
    stop: '<rect width="14" height="14" x="5" y="5" rx="2"/>',
    swap: '<path d="m16 3 4 4-4 4"/><path d="M20 7H4"/><path d="m8 21-4-4 4-4"/><path d="M4 17h16"/>',
    "chevron-right": '<path d="m9 18 6-6-6-6"/>',
    "chevron-left": '<path d="m15 18-6-6 6-6"/>',
    "chevron-down": '<path d="m6 9 6 6 6-6"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    x: '<path d="M18 6 6 18M6 6l12 12"/>',
    plus: '<path d="M5 12h14M12 5v14"/>',
    alert:
      '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><path d="M12 9v4M12 17h.01"/>',
    info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/>',
    "arrow-up": '<path d="M7 7h10v10"/><path d="M7 17 17 7"/>',
    "arrow-down": '<path d="m7 7 10 10"/><path d="M17 7v10H7"/>',
    "arrow-right": '<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>',
    link: '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',
    image:
      '<rect width="18" height="18" x="3" y="3" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.09-3.09a2 2 0 0 0-2.82 0L6 21"/>',
    file: '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4M10 9H8M16 13H8M16 17H8"/>',
    branch:
      '<path d="M6 3v12"/><circle cx="18" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M18 9a9 9 0 0 1-9 9"/>',
    message: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
    login: '<path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4"/><path d="m10 17 5-5-5-5"/><path d="M15 12H3"/>',
    filter: '<path d="M22 3H2l8 9.46V19l4 2v-8.54L22 3z"/>',
    more: '<circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="12" r="1"/>',
    panel: '<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M9 3v18"/>',
    award: '<circle cx="12" cy="8" r="6"/><path d="M15.48 12.89 17 22l-5-3-5 3 1.52-9.11"/>',
    plane: '<path d="M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.500 5.300c.3.4.8.5 1.300.3l.5-.2c.4-.3.6-.7.5-1.200z"/>',
  };

  function iconSvg(name, large) {
    return (
      '<svg class="icon' +
      (large ? " lg" : "") +
      '" viewBox="0 0 24 24" aria-hidden="true" focusable="false">' +
      (ICONS[name] || "") +
      "</svg>"
    );
  }

  function renderIcons(root) {
    root.querySelectorAll("i[data-icon]").forEach(function (el) {
      el.outerHTML = iconSvg(el.dataset.icon, el.dataset.size === "20");
    });
  }

  // ---- Shell -------------------------------------------------------------

  var NAV = {
    management: {
      user: { initials: "AM", name: "Anita Mehra", role: "Management" },
      groups: [
        {
          label: "Overview",
          items: [
            { id: "command-center", icon: "dashboard", text: "Command Center", href: "command-center.html" },
            { id: "approvals", icon: "check", text: "Approvals", badge: "9" },
            { id: "review-workspace", icon: "star", text: "Reviews", href: "review-workspace.html", badge: "6" },
          ],
        },
        {
          label: "Work",
          items: [
            { id: "projects", icon: "folder", text: "Projects" },
            { id: "task-drawer", icon: "tasks", text: "Tasks", href: "task-drawer.html" },
            { id: "timesheets", icon: "clock", text: "Timesheets", badge: "4" },
          ],
        },
        {
          label: "People",
          items: [
            { id: "employees", icon: "users", text: "Employees" },
            { id: "attendance", icon: "calendar", text: "Attendance and leave" },
          ],
        },
        {
          label: "Performance",
          items: [
            { id: "targets", icon: "target", text: "KPI and targets" },
            { id: "score-anatomy", icon: "award", text: "Appraisals", href: "score-anatomy.html" },
            { id: "reports", icon: "chart", text: "Reports" },
          ],
        },
      ],
    },
    employee: {
      user: { initials: "RD", name: "Rohan Deshmukh", role: "Employee" },
      groups: [
        {
          label: "My work",
          items: [
            { id: "my-day", icon: "home", text: "My Day", href: "my-day.html" },
            { id: "my-tasks", icon: "tasks", text: "My tasks", badge: "5" },
            { id: "timesheet-week", icon: "clock", text: "Timesheet", href: "timesheet-week.html" },
          ],
        },
        {
          label: "Me",
          items: [
            { id: "attendance", icon: "calendar", text: "Attendance" },
            { id: "leave", icon: "plane", text: "Leave" },
            { id: "appraisals", icon: "award", text: "Appraisals" },
          ],
        },
      ],
    },
  };

  function renderSidebar() {
    var el = document.querySelector("[data-sidebar]");
    if (!el) return;
    var role = document.body.dataset.role || "management";
    var active = document.body.dataset.page;
    var nav = NAV[role];
    var html =
      '<a class="brand" href="index.html"><span class="brand-mark" aria-hidden="true">A</span>' +
      "<span>AarambhGrow</span></a>" +
      '<nav aria-label="Main">';
    nav.groups.forEach(function (group) {
      html += '<div class="nav-group"><div class="nav-label">' + group.label + "</div>";
      group.items.forEach(function (item) {
        html +=
          '<a class="nav-item" href="' +
          (item.href || "#") +
          '"' +
          (item.id === active ? ' aria-current="page"' : "") +
          ">" +
          iconSvg(item.icon) +
          "<span>" +
          item.text +
          "</span>" +
          (item.badge
            ? '<span class="nav-badge" aria-label="' + item.badge + ' waiting">' + item.badge + "</span>"
            : "") +
          "</a>";
      });
      html += "</div>";
    });
    html +=
      "</nav>" +
      '<div class="user-menu"><span class="avatar lg" aria-hidden="true">' +
      nav.user.initials +
      '</span><div class="grow"><div class="strong truncate">' +
      nav.user.name +
      '</div><div class="small muted">' +
      nav.user.role +
      "</div></div></div>";
    el.innerHTML = html;
  }

  function renderTopbar() {
    var el = document.querySelector("[data-topbar]");
    if (!el) return;
    var crumbs = (el.dataset.crumbs || "").split("/").map(function (s) {
      return s.trim();
    });
    var html = '<nav class="crumbs" aria-label="Breadcrumb">';
    crumbs.forEach(function (crumb, i) {
      var last = i === crumbs.length - 1;
      html += "<span" + (last ? ' class="here" aria-current="page"' : "") + ">" + crumb + "</span>";
      if (!last) html += iconSvg("chevron-right");
    });
    html +=
      "</nav>" +
      '<div class="topbar-end">' +
      '<span class="pill plain proto-tag">Prototype, sample data</span>' +
      '<button class="search-btn" type="button">' +
      iconSvg("search") +
      '<span class="label">Search tasks, people, projects</span><span class="kbd">Ctrl K</span></button>' +
      '<button class="icon-btn" type="button" aria-label="Notifications, 3 unread">' +
      iconSvg("bell") +
      '<span class="count" aria-hidden="true">3</span></button>' +
      '<button class="icon-btn" type="button" data-theme-toggle></button>' +
      "</div>";
    el.innerHTML = html;
  }

  // ---- Theme ---------------------------------------------------------------

  function currentTheme() {
    return document.documentElement.dataset.theme === "dark" ? "dark" : "light";
  }

  function paintThemeToggles() {
    var next = currentTheme() === "dark" ? "light" : "dark";
    document.querySelectorAll("[data-theme-toggle]").forEach(function (btn) {
      btn.setAttribute("aria-label", "Switch to " + next + " theme");
      btn.innerHTML = iconSvg(next === "dark" ? "moon" : "sun");
    });
  }

  function initTheme() {
    paintThemeToggles();
    document.addEventListener("click", function (event) {
      var btn = event.target.closest("[data-theme-toggle]");
      if (!btn) return;
      var next = currentTheme() === "dark" ? "light" : "dark";
      document.documentElement.dataset.theme = next;
      try {
        localStorage.setItem("agpm-theme", next);
      } catch (e) {
        /* storage can be unavailable on file:// */
      }
      paintThemeToggles();
    });
  }

  // ---- Tabs ------------------------------------------------------------------

  function initTabs() {
    document.querySelectorAll('[role="tablist"]').forEach(function (list) {
      var tabs = Array.prototype.slice.call(list.querySelectorAll('[role="tab"]'));
      function select(tab) {
        tabs.forEach(function (t) {
          var on = t === tab;
          t.setAttribute("aria-selected", on ? "true" : "false");
          t.tabIndex = on ? 0 : -1;
          var panel = document.getElementById(t.getAttribute("aria-controls"));
          if (panel) panel.hidden = !on;
        });
      }
      list.addEventListener("click", function (event) {
        var tab = event.target.closest('[role="tab"]');
        if (tab) select(tab);
      });
      list.addEventListener("keydown", function (event) {
        var i = tabs.indexOf(document.activeElement);
        if (i < 0) return;
        var next = null;
        if (event.key === "ArrowRight") next = tabs[(i + 1) % tabs.length];
        if (event.key === "ArrowLeft") next = tabs[(i - 1 + tabs.length) % tabs.length];
        if (next) {
          event.preventDefault();
          select(next);
          next.focus();
        }
      });
    });
  }

  // ---- Segmented controls -------------------------------------------------------

  function initSegmented() {
    document.querySelectorAll(".segmented").forEach(function (group) {
      group.addEventListener("click", function (event) {
        var btn = event.target.closest("button");
        if (!btn) return;
        group.querySelectorAll("button").forEach(function (b) {
          b.setAttribute("aria-pressed", b === btn ? "true" : "false");
        });
      });
    });
  }

  // ---- Star rating: click, or keys 1 to 5 on the active criterion ------------------

  function initReview() {
    var panel = document.querySelector("[data-review]");
    if (!panel) return;
    var criteria = Array.prototype.slice.call(panel.querySelectorAll(".criterion"));
    var overall = panel.querySelector("[data-overall]");
    var overallStars = panel.querySelector("[data-overall-stars]");
    var active = 0;

    function setActive(i) {
      active = Math.max(0, Math.min(criteria.length - 1, i));
      criteria.forEach(function (c, n) {
        c.classList.toggle("active", n === active);
      });
    }

    function rate(criterion, value) {
      criterion.dataset.value = String(value);
      criterion.querySelectorAll(".star").forEach(function (star) {
        var n = Number(star.dataset.value);
        star.classList.toggle("on", n <= value);
        star.setAttribute("aria-checked", n === value ? "true" : "false");
      });
      var rated = criteria.filter(function (c) {
        return Number(c.dataset.value) > 0;
      });
      if (rated.length === criteria.length) {
        var mean =
          rated.reduce(function (sum, c) {
            return sum + Number(c.dataset.value);
          }, 0) / rated.length;
        overall.textContent = (mean * 20).toFixed(2);
        overallStars.textContent = mean.toFixed(2) + " stars average";
      } else {
        overall.textContent = "—";
        overallStars.textContent = rated.length + " of " + criteria.length + " criteria rated";
      }
    }

    criteria.forEach(function (criterion, i) {
      criterion.addEventListener("click", function (event) {
        setActive(i);
        var star = event.target.closest(".star");
        if (star) rate(criterion, Number(star.dataset.value));
      });
      criterion.addEventListener("focusin", function () {
        setActive(i);
      });
      rate(criterion, Number(criterion.dataset.value || 0));
    });
    setActive(0);

    document.addEventListener("keydown", function (event) {
      var tag = (event.target.tagName || "").toLowerCase();
      if (tag === "textarea" || tag === "input" || tag === "select") return;
      if (event.key >= "1" && event.key <= "5") {
        rate(criteria[active], Number(event.key));
        setActive(active + 1);
      }
    });

    var reason = panel.querySelector("[data-rework-fields]");
    panel.querySelectorAll('input[name="decision"]').forEach(function (input) {
      input.addEventListener("change", function () {
        reason.hidden = panel.querySelector('input[name="decision"]:checked').value !== "rework";
      });
    });
  }

  // ---- Timer dock -----------------------------------------------------------------------

  function initDock() {
    var dock = document.querySelector("[data-dock]");
    if (!dock) return;
    var out = dock.querySelector("[data-dock-time]");
    var base = Number(dock.dataset.elapsed || 0);
    var startedAt = Date.now();
    var paused = false;
    var held = base;

    function pad(n) {
      return (n < 10 ? "0" : "") + n;
    }
    function tick() {
      var total = paused ? held : base + Math.floor((Date.now() - startedAt) / 1000);
      out.textContent = pad(Math.floor(total / 3600)) + ":" + pad(Math.floor((total % 3600) / 60)) + ":" + pad(total % 60);
    }
    tick();
    setInterval(tick, 1000);

    var pauseBtn = dock.querySelector("[data-dock-pause]");
    if (pauseBtn) {
      pauseBtn.addEventListener("click", function () {
        if (paused) {
          base = held;
          startedAt = Date.now();
        } else {
          held = base + Math.floor((Date.now() - startedAt) / 1000);
        }
        paused = !paused;
        pauseBtn.setAttribute("aria-label", paused ? "Resume timer" : "Pause timer");
        pauseBtn.innerHTML = iconSvg(paused ? "play" : "pause");
        tick();
      });
    }

    var stopBtn = dock.querySelector("[data-dock-stop]");
    var fab = document.querySelector("[data-fab]");
    if (stopBtn) {
      stopBtn.addEventListener("click", function () {
        dock.hidden = true;
        if (fab) fab.hidden = false;
      });
    }
    if (fab) {
      fab.addEventListener("click", function () {
        base = 0;
        startedAt = Date.now();
        paused = false;
        dock.hidden = false;
        fab.hidden = true;
        tick();
      });
    }
  }

  // ---- Day timeline: place blocks from their start and end times --------------------------

  function minutes(hhmm) {
    var parts = hhmm.split(":");
    return Number(parts[0]) * 60 + Number(parts[1]);
  }

  function initDayTimeline() {
    document.querySelectorAll("[data-daybar]").forEach(function (bar) {
      var from = minutes(bar.dataset.from);
      var to = minutes(bar.dataset.to);
      var span = to - from;
      bar.querySelectorAll(".block").forEach(function (block) {
        var start = minutes(block.dataset.start);
        var end = minutes(block.dataset.end);
        block.style.left = ((start - from) / span) * 100 + "%";
        block.style.width = "calc(" + ((end - start) / span) * 100 + "% - 2px)";
      });
      var axis = document.querySelector('[data-dayaxis="' + bar.id + '"]');
      if (!axis) return;
      axis.querySelectorAll("span").forEach(function (label) {
        label.style.left = ((minutes(label.textContent.trim()) - from) / span) * 100 + "%";
      });
    });
  }

  // ---- Drawer: open from a row, close with the button, the scrim, or Escape ----------------

  function initDrawer() {
    var drawer = document.querySelector("[data-drawer]");
    if (!drawer) return;
    var scrim = document.querySelector("[data-scrim]");
    var opener = null;

    function set(open) {
      drawer.hidden = !open;
      if (scrim) scrim.hidden = !open;
      if (open) {
        var close = drawer.querySelector("[data-drawer-close]");
        if (close) close.focus();
      } else if (opener) {
        opener.focus();
      }
    }

    document.addEventListener("click", function (event) {
      var open = event.target.closest("[data-drawer-open]");
      if (open) {
        opener = open;
        set(true);
        return;
      }
      if (event.target.closest("[data-drawer-close]") || event.target === scrim) set(false);
    });
    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape" && !drawer.hidden) set(false);
    });
  }

  document.addEventListener("DOMContentLoaded", function () {
    initDrawer();
    renderSidebar();
    renderTopbar();
    renderIcons(document);
    initTheme();
    initTabs();
    initSegmented();
    initReview();
    initDock();
    initDayTimeline();
  });
})();
