import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  Activity,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Bell,
  BookOpen,
  Building2,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  Clock3,
  FileText,
  FlaskConical,
  GraduationCap,
  ListTodo,
  NotebookPen,
  Pencil,
  Save,
  Users,
  X,
} from "lucide-react";
import api from "../lib/api";
import { getApiError } from "../lib/errors";

const CARD_CLASS =
  "rounded-2xl border border-[#E5EBEB] bg-white shadow-sm";
const ROLE_LABELS = {
  admin: "Admin",
  faculty_incharge: "Faculty Incharge",
  hod: "Head of Department",
  faculty: "Faculty",
  coe: "KSI Exam Coordinator",
};

const QUICK_LINKS = [
  {
    label: "Academic Management",
    description: "Academic years and semesters",
    to: "/student/academic",
    icon: <GraduationCap className="h-[17px] w-[17px]" />,
    roles: ["admin", "faculty_incharge", "hod"],
  },
  {
    label: "Faculty Management",
    description: "Faculty directory and assignments",
    to: "/faculty",
    icon: <Users className="h-[17px] w-[17px]" />,
    roles: ["admin", "faculty_incharge"],
  },
  {
    label: "Time Table",
    description: "View and manage schedules",
    to: "/timetable",
    icon: <CalendarDays className="h-[17px] w-[17px]" />,
    roles: ["admin", "faculty_incharge", "hod"],
  },
  {
    label: "Venue",
    description: "Manage halls and venues",
    to: "/venue",
    icon: <Building2 className="h-[17px] w-[17px]" />,
    roles: ["admin", "faculty_incharge"],
  },
  {
    label: "Allotment",
    description: "Exam seating and faculty",
    to: "/allotment",
    icon: <ClipboardCheck className="h-[17px] w-[17px]" />,
    roles: ["admin", "faculty_incharge"],
  },
  {
    label: "LAB Exam Management",
    description: "Laboratory exam allotment",
    to: "/lab-allotment",
    icon: <FlaskConical className="h-[17px] w-[17px]" />,
    roles: ["admin", "faculty_incharge"],
  },
  {
    label: "Reports",
    description: "Exam and attendance reports",
    to: "/report",
    icon: <FileText className="h-[17px] w-[17px]" />,
    roles: ["admin", "faculty_incharge", "hod"],
  },
  {
    label: "Mutual Faculty Requests",
    description: "Review assignment requests",
    to: "/admin/attendance/transfers",
    icon: <ArrowDownRight className="h-[17px] w-[17px]" />,
    roles: ["admin", "faculty_incharge", "hod"],
  },
  {
    label: "Attendance",
    description: "Active and completed attendance",
    to: "/attendance",
    icon: <CheckCircle2 className="h-[17px] w-[17px]" />,
    roles: ["admin", "faculty_incharge", "hod", "faculty"],
  },
  {
    label: "QPAK",
    description: "Academic document repository",
    to: "/QPAK",
    icon: <BookOpen className="h-[17px] w-[17px]" />,
    roles: ["admin", "faculty_incharge", "hod", "faculty", "coe"],
  },
];

function readSessionUser() {
  try {
    return JSON.parse(sessionStorage.getItem("user") || "{}");
  } catch {
    return {};
  }
}

function getGreeting(hour) {
  if (hour >= 5 && hour < 12) return ["Good Morning", "🌅"];
  if (hour >= 12 && hour < 17) return ["Good Afternoon", "☀️"];
  if (hour >= 17 && hour < 21) return ["Good Evening", "🌇"];
  return ["Good Night", "🌙"];
}

function localDateKey(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function valueDateKey(value) {
  if (!value) return "";
  const text = String(value);
  if (/^\d{4}-\d{2}-\d{2}/.test(text)) return text.slice(0, 10);
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : localDateKey(date);
}

function formatDate(value, options = { weekday: "long", month: "long", day: "numeric", year: "numeric" }) {
  const dateKey = valueDateKey(value);
  if (!dateKey) return "Date unavailable";
  const date = new Date(`${dateKey}T12:00:00`);
  return date.toLocaleDateString(undefined, options);
}

function formatTime(value) {
  if (!value) return "Time not set";
  const text = String(value);
  const match = text.match(/^(\d{1,2}):(\d{2})/);
  if (!match) return text;
  const date = new Date();
  date.setHours(Number(match[1]), Number(match[2]), 0, 0);
  return date.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
}

function formatRole(role) {
  return ROLE_LABELS[role] || (role ? role.replaceAll("_", " ") : "Hallora member");
}

function StatusBadge({ status }) {
  const normalized = String(status || "").toLowerCase();
  const style = ["completed", "approved", "sent", "delivered"].includes(normalized)
    ? "bg-[#E6F5EF] text-[#16845B]"
    : ["pending", "scheduled", "queued", "active"].includes(normalized)
      ? "bg-[#D9F3F0] text-[#087F80]"
      : ["failed", "rejected", "cancelled"].includes(normalized)
        ? "bg-[#FFF0F0] text-[#DC4545]"
        : "bg-[#EDF2F7] text-[#596467]";

  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-[10px] font-semibold capitalize ${style}`}>
      {status || "Recorded"}
    </span>
  );
}

function SectionHeading({ title, subtitle, icon: Icon, action }) {
  return (
    <div className="mb-4 flex items-start justify-between gap-3">
      <div className="flex min-w-0 items-center gap-2.5">
        {Icon && (
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#D9F3F0] text-[#087F80]">
            <Icon className="h-[18px] w-[18px]" />
          </span>
        )}
        <div className="min-w-0">
          <h2 className="font-['Quicksand',sans-serif] text-base font-bold text-[#263238] sm:text-lg">
            {title}
          </h2>
          {subtitle && <p className="mt-0.5 text-xs text-[#6B7280]">{subtitle}</p>}
        </div>
      </div>
      {action}
    </div>
  );
}

function EmptyState({ children }) {
  return (
    <div className="rounded-xl border border-dashed border-[#DCE5E5] bg-[#FBFCFC] px-4 py-6 text-center text-xs leading-relaxed text-[#7C888B]">
      {children}
    </div>
  );
}

function WelcomeBanner({ user, now }) {
  const [greeting, emoji] = getGreeting(now.getHours());
  const name =
    user.name ||
    user.displayName ||
    user.username ||
    user.email?.split("@")[0] ||
    "there";
  const role = user.designation || formatRole(user.role);

  return (
    <section className="relative mb-4 overflow-hidden rounded-3xl bg-[#1A202C] px-5 py-6 text-white shadow-sm sm:px-7 sm:py-7">
      <div className="pointer-events-none absolute -right-10 -top-28 h-64 w-64 rounded-full border-[34px] border-white/[0.04]" />
      <div className="pointer-events-none absolute -bottom-20 right-48 h-48 w-48 rounded-full bg-[#16B8B0]/10 blur-2xl" />
      <div className="relative flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
        <div className="max-w-2xl">
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#7FCECA]">
            Hallora · Academic Management
          </p>
          <h1 className="mt-2 font-['Quicksand',sans-serif] text-2xl font-bold tracking-tight sm:text-3xl">
            {greeting} {emoji}, {name}!
          </h1>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-white/70">
            Welcome back! Here&apos;s what&apos;s happening with your academic activities today.
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <span className="rounded-lg border border-white/10 bg-white/[0.07] px-2.5 py-1 text-xs font-medium text-white/85">
              {role}
            </span>
            {user.department && (
              <span className="rounded-lg border border-white/10 bg-white/[0.07] px-2.5 py-1 text-xs text-white/70">
                {user.department}
              </span>
            )}
            {user.academicContext?.label && (
              <span className="rounded-lg border border-white/10 bg-white/[0.07] px-2.5 py-1 text-xs text-white/70">
                {user.academicContext.label}
              </span>
            )}
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.06] px-4 py-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#16B8B0]/15 text-[#7FCECA]">
            <CalendarDays className="h-5 w-5" />
          </div>
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-white/45">
              Today
            </p>
            <p className="mt-0.5 text-sm font-semibold text-white">
              {now.toLocaleDateString(undefined, {
                weekday: "long",
                month: "short",
                day: "numeric",
                year: "numeric",
              })}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}

function PersonalNote({ storageKey }) {
  const [note, setNote] = useState("");
  const [draft, setDraft] = useState("");
  const [editing, setEditing] = useState(false);
  const [storageError, setStorageError] = useState("");

  useEffect(() => {
    if (!storageKey) {
      setStorageError("A saved note requires a valid account identifier.");
      return;
    }
    try {
      const saved = localStorage.getItem(storageKey) || "";
      setNote(saved);
      setDraft(saved);
      setStorageError("");
    } catch {
      setStorageError("Notes could not be loaded from this browser.");
    }
  }, [storageKey]);

  const saveNote = () => {
    const nextNote = draft.trim();
    if (!storageKey) {
      setStorageError("A saved note requires a valid account identifier.");
      return;
    }
    try {
      if (nextNote) localStorage.setItem(storageKey, nextNote);
      else localStorage.removeItem(storageKey);
      setNote(nextNote);
      setDraft(nextNote);
      setEditing(false);
      setStorageError("");
    } catch {
      setStorageError("Your note could not be saved. Check browser storage settings and try again.");
    }
  };

  const clearNote = () => {
    if (!storageKey) {
      setStorageError("A saved note requires a valid account identifier.");
      return;
    }
    try {
      localStorage.removeItem(storageKey);
      setNote("");
      setDraft("");
      setEditing(false);
      setStorageError("");
    } catch {
      setStorageError("Your note could not be cleared. Check browser storage settings and try again.");
    }
  };

  return (
    <section className={`${CARD_CLASS} mb-5 p-4 sm:px-5`}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#D9F3F0] text-[#087F80]">
            <NotebookPen className="h-[18px] w-[18px]" />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="font-['Quicksand',sans-serif] text-sm font-bold text-[#263238]">
              Your note for today
            </h2>
            {editing ? (
              <textarea
                autoFocus
                maxLength={500}
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                placeholder="Write a reminder for yourself..."
                rows={3}
                className="mt-2 w-full resize-y rounded-xl border border-[#E5EBEB] bg-[#FBFCFC] px-3 py-2.5 text-sm text-[#263238] outline-none placeholder:text-[#9AA5A8] focus:border-[#16B8B0] focus:ring-2 focus:ring-[#16B8B0]/15"
              />
            ) : (
              <p className={`mt-1 text-sm leading-relaxed ${note ? "text-[#596467]" : "text-[#8B9699]"}`}>
                {note || "Add a personal reminder. Your note is saved privately in this browser."}
              </p>
            )}
            {storageError && <p role="alert" className="mt-2 text-xs font-medium text-[#DC4545]">{storageError}</p>}
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2 pl-12 sm:pl-0">
          {editing ? (
            <>
              <button
                type="button"
                onClick={() => {
                  setDraft(note);
                  setEditing(false);
                }}
                className="rounded-xl border border-[#E5EBEB] px-3 py-2 text-xs font-semibold text-[#596467] transition hover:bg-[#F5F8F8]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={saveNote}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#087F80] px-3 py-2 text-xs font-semibold text-white transition hover:bg-[#06696A]"
              >
                <Save className="h-3.5 w-3.5" />
                Save note
              </button>
            </>
          ) : (
            <>
              {note && (
                <button
                  type="button"
                  onClick={clearNote}
                  aria-label="Clear personal note"
                  className="rounded-lg p-2 text-[#8B9699] transition hover:bg-[#FFF0F0] hover:text-[#DC4545]"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setDraft(note);
                  setEditing(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#E5EBEB] px-3 py-2 text-xs font-semibold text-[#4B5659] transition hover:border-[#B5E5E1] hover:bg-[#F8FBFB]"
              >
                <Pencil className="h-3.5 w-3.5 text-[#087F80]" />
                {note ? "Edit note" : "Add a note"}
              </button>
            </>
          )}
        </div>
      </div>
    </section>
  );
}

function OverviewCard({ title, value, description, icon, tone, to }) {
  const card = (
    <>
      <div className="flex items-start justify-between gap-3">
        <span className={`flex h-10 w-10 items-center justify-center rounded-xl ${tone}`}>
          {icon}
        </span>
        {to && (
          <span className="rounded-lg p-1.5 text-[#9AA5A8] transition group-hover:bg-[#D9F3F0] group-hover:text-[#087F80]">
            <ArrowUpRight className="h-4 w-4" />
          </span>
        )}
      </div>
      <p className="mt-4 text-2xl font-bold tracking-tight text-[#263238]">{value}</p>
      <p className="mt-1 text-sm font-semibold text-[#435053]">{title}</p>
      <p className="mt-1 text-xs leading-relaxed text-[#7C888B]">{description}</p>
    </>
  );

  const className = `group block ${CARD_CLASS} p-4 transition ${
    to ? "hover:-translate-y-0.5 hover:border-[#B5E5E1] hover:shadow-md" : ""
  }`;

  return to ? <Link to={to} className={className}>{card}</Link> : <div className={className}>{card}</div>;
}

function QuickAccess({ role }) {
  const links = QUICK_LINKS.filter((item) => item.roles.includes(role)).map((item) =>
    item.label === "QPAK" && ["admin", "faculty_incharge"].includes(role)
      ? { ...item, to: "/admin/qpak", description: "Manage course documents" }
      : item
  );

  return (
    <section className={`${CARD_CLASS} p-4 sm:p-5`}>
      <SectionHeading
        title="Quick Access"
        subtitle="Jump back into the modules available to you"
        icon={Activity}
      />
      {links.length ? (
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {links.map(({ label, description, to, icon }) => (
            <Link
              key={label}
              to={to}
              className="group flex min-h-[94px] items-start gap-2.5 rounded-xl border border-[#E5EBEB] bg-white p-3 transition hover:border-[#A9DFDB] hover:bg-[#FBFEFE] hover:shadow-sm"
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#D9F3F0] text-[#087F80] transition group-hover:bg-[#16B8B0] group-hover:text-white">
                {icon}
              </span>
              <span className="min-w-0">
                <span className="block text-xs font-semibold leading-snug text-[#263238]">{label}</span>
                <span className="mt-1 block text-[10px] leading-relaxed text-[#879295]">{description}</span>
              </span>
            </Link>
          ))}
        </div>
      ) : (
        <EmptyState>No modules are currently available for this account.</EmptyState>
      )}
    </section>
  );
}

function Dashboard() {
  const user = useMemo(readSessionUser, []);
  const role = String(user.role || "").toLowerCase();
  const [now, setNow] = useState(() => new Date());
  const [loading, setLoading] = useState(true);
  const [dashboardData, setDashboardData] = useState({
    schedules: null,
    transfers: null,
    notifications: null,
    auditLogs: null,
  });
  const [sourceErrors, setSourceErrors] = useState({});

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    let active = true;
    const requests = [];
    if (["admin", "faculty_incharge", "hod"].includes(role)) {
      requests.push([
        "schedules",
        () => api.get("/timetable", { params: { status: "all" } }).then((res) =>
          Array.isArray(res.data) ? res.data : []
        ),
      ]);
    }
    if (["admin", "faculty_incharge", "hod"].includes(role)) {
      requests.push([
        "transfers",
        () => api.get("/faculty-transfers", { params: { status: "Pending" } }).then((res) =>
          res.data?.data?.requests ?? res.data?.requests ?? []
        ),
      ]);
    }
    if (["admin", "faculty_incharge"].includes(role)) {
      requests.push([
        "notifications",
        () => api.get("/hall-notifications/history", { params: { page: 1, limit: 5 } }).then((res) => ({
          notifications: res.data?.notifications ?? [],
          pagination: res.data?.pagination ?? null,
        })),
      ]);
    } else if (role === "hod") {
      requests.push([
        "auditLogs",
        () => api.get("/audit-logs", { params: { limit: 5 } }).then((res) => res.data?.logs ?? []),
      ]);
    }

    Promise.all(
      requests.map(async ([key, request]) => {
        try {
          return [key, { value: await request() }];
        } catch (error) {
          return [key, { error: getApiError(error, "This dashboard data could not be loaded.") }];
        }
      })
    ).then((results) => {
      if (!active) return;
      const nextData = {};
      const nextErrors = {};
      for (const [key, result] of results) {
        if (result.error) nextErrors[key] = result.error;
        else nextData[key] = result.value;
      }
      setDashboardData((current) => ({ ...current, ...nextData }));
      setSourceErrors(nextErrors);
      setLoading(false);
    });

    return () => {
      active = false;
    };
  }, [role]);

  const schedules = dashboardData.schedules;
  const transfers = dashboardData.transfers;
  const scheduleRows = useMemo(() => (Array.isArray(schedules) ? schedules : []), [schedules]);
  const transferRows = useMemo(() => (Array.isArray(transfers) ? transfers : []), [transfers]);
  const actionableTransfers = role === "faculty"
    ? transferRows.filter((request) => request.direction === "incoming")
    : transferRows;
  const todayKey = localDateKey(now);
  const weekEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 7);
  const weekEndKey = localDateKey(weekEnd);
  const todaySchedules = scheduleRows
    .filter((schedule) => valueDateKey(schedule.date) === todayKey)
    .sort((a, b) => String(a.startTime || "").localeCompare(String(b.startTime || "")));
  const upcomingCount = scheduleRows.filter((schedule) => {
    const key = valueDateKey(schedule.date);
    return key >= todayKey && key < weekEndKey && String(schedule.status).toUpperCase() !== "COMPLETED";
  }).length;
  const completedCount = scheduleRows.filter(
    (schedule) => String(schedule.status).toUpperCase() === "COMPLETED"
  ).length;

  const recentActivities = useMemo(() => {
    if (dashboardData.auditLogs?.length) {
      return dashboardData.auditLogs.map((entry, index) => ({
        id: `${entry.created_at}-${index}`,
        title: String(entry.action || "Activity").replaceAll("_", " ").toLowerCase(),
        module: entry.entity_type || "Hallora",
        time: entry.created_at,
        status: "Recorded",
      }));
    }
    return transferRows.map((request) => ({
      id: request.uuid,
      title: `Mutual faculty request · ${request.exam?.code || request.exam?.name || "Exam"}`,
      module: request.venue?.name || "Faculty requests",
      time: request.requestedAt,
      status: request.status,
    }));
  }, [dashboardData.auditLogs, transferRows]);

  const noteIdentity = user.uuid || user.id || user.email || user.username;
  const noteStorageKey = noteIdentity
    ? `hallora:dashboard:note:${encodeURIComponent(String(noteIdentity))}`
    : "";
  const notificationRows = dashboardData.notifications?.notifications || [];
  const notificationCount =
    dashboardData.notifications?.pagination?.total ?? notificationRows.length;
  const hasScheduleAccess = ["admin", "faculty_incharge", "hod"].includes(role);
  const hasTransferAccess = ["admin", "faculty_incharge", "hod"].includes(role);
  const hasNotificationAccess = ["admin", "faculty_incharge"].includes(role);

  const metrics = [
    {
      title: "Pending Tasks",
      value: hasTransferAccess ? (sourceErrors.transfers ? "—" : (transfers ? actionableTransfers.length : "—")) : "—",
      description: hasTransferAccess
        ? sourceErrors.transfers || (transfers ? "Faculty requests awaiting review" : "Loading pending requests")
        : "No pending-task summary is available",
      icon: <ListTodo className="h-5 w-5" />,
      tone: "bg-[#FFF4E4] text-[#A9650A]",
      to: [ "admin", "faculty_incharge", "hod" ].includes(role) ? "/admin/attendance/transfers" : undefined,
    },
    {
      title: "Upcoming Activities",
      value: hasScheduleAccess ? (sourceErrors.schedules ? "—" : (schedules ? upcomingCount : "—")) : "—",
      description: hasScheduleAccess
        ? sourceErrors.schedules || (schedules ? "Scheduled in the next 7 days" : "Loading timetable")
        : "No timetable summary is available",
      icon: <CalendarDays className="h-5 w-5" />,
      tone: "bg-[#D9F3F0] text-[#087F80]",
      to: hasScheduleAccess ? "/timetable" : undefined,
    },
    {
      title: "Notifications",
      value: hasNotificationAccess ? (sourceErrors.notifications ? "—" : (dashboardData.notifications ? notificationCount : "—")) : "—",
      description: hasNotificationAccess
        ? sourceErrors.notifications || (dashboardData.notifications ? "Hall notification records" : "Loading notifications")
        : "No notification feed is available",
      icon: <Bell className="h-5 w-5" />,
      tone: "bg-[#EDF2F7] text-[#596467]",
      to: hasNotificationAccess ? "/admin/notifications" : undefined,
    },
    {
      title: "Completed Tasks",
      value: hasScheduleAccess ? (sourceErrors.schedules ? "—" : (schedules ? completedCount : "—")) : "—",
      description: hasScheduleAccess
        ? sourceErrors.schedules || (schedules ? "Completed timetable activities" : "Loading completed items")
        : "No completion summary is available",
      icon: <CheckCircle2 className="h-5 w-5" />,
      tone: "bg-[#E6F5EF] text-[#16845B]",
      to: hasScheduleAccess ? "/timetable/completed" : undefined,
    },
  ];

  return (
    <main className="mx-auto max-w-[1440px] font-['Inter',sans-serif] text-[#263238]">
      <WelcomeBanner user={user} now={now} />
      <PersonalNote storageKey={noteStorageKey} />

      <section aria-label="Dashboard overview" className="mb-5 grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        {metrics.map((metric) => <OverviewCard key={metric.title} {...metric} />)}
      </section>

      <div className="mb-5">
        <QuickAccess role={role} />
      </div>

      <div className="mb-5 grid gap-4 xl:grid-cols-2">
        <section className={`${CARD_CLASS} p-4 sm:p-5`}>
          <SectionHeading
            title="Today's Activities"
            subtitle={formatDate(now)}
            icon={CalendarDays}
            action={
              hasScheduleAccess && (
                <Link to="/timetable" className="inline-flex items-center gap-1 text-xs font-semibold text-[#087F80] hover:text-[#06696A]">
                  Timetable <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              )
            }
          />
          {sourceErrors.schedules ? (
            <p role="alert" className="rounded-xl border border-[#F2CACA] bg-[#FFF7F7] px-3 py-2.5 text-xs text-[#A73737]">
              {sourceErrors.schedules}
            </p>
          ) : !hasScheduleAccess ? (
            <EmptyState>Timetable activities are not available for this role.</EmptyState>
          ) : loading && !schedules ? (
            <p className="py-6 text-center text-xs text-[#8B9699]">Loading today&apos;s timetable…</p>
          ) : todaySchedules.length ? (
            <ol className="space-y-2">
              {todaySchedules.slice(0, 5).map((schedule) => (
                <li key={schedule.uuid} className="flex items-start gap-3 rounded-xl border border-[#EEF1F1] bg-[#FBFCFC] p-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#D9F3F0] text-[#087F80]">
                    <Clock3 className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-[#263238]">
                      {schedule.courseName || schedule.courseCode || "Timetable activity"}
                    </p>
                    <p className="mt-1 truncate text-xs text-[#6B7280]">
                      {formatTime(schedule.startTime)} · {schedule.examType || "Exam"} · {schedule.department || "Department"}
                    </p>
                  </div>
                  <StatusBadge status={schedule.status || "Scheduled"} />
                </li>
              ))}
            </ol>
          ) : (
            <EmptyState>
              {hasScheduleAccess
                ? "No timetable activities are scheduled for today."
                : "No schedule data is available for this account."}
            </EmptyState>
          )}
        </section>

        <section className={`${CARD_CLASS} p-4 sm:p-5`}>
          <SectionHeading
            title="Pending Actions"
            subtitle="Items that may need your attention"
            icon={ListTodo}
            action={
              hasTransferAccess && (
                <Link to="/admin/attendance/transfers" className="inline-flex items-center gap-1 text-xs font-semibold text-[#087F80] hover:text-[#06696A]">
                  View requests <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              )
            }
          />
          {sourceErrors.transfers ? (
            <p role="alert" className="rounded-xl border border-[#F2CACA] bg-[#FFF7F7] px-3 py-2.5 text-xs text-[#A73737]">
              {sourceErrors.transfers}
            </p>
          ) : !hasTransferAccess ? (
            <EmptyState>No pending-action summary is available for this role.</EmptyState>
          ) : loading && !transfers ? (
            <p className="py-6 text-center text-xs text-[#8B9699]">Checking pending requests…</p>
          ) : actionableTransfers.length ? (
            <div className="space-y-2">
              {actionableTransfers.slice(0, 5).map((request) => (
                <Link
                  key={request.uuid}
                  to="/admin/attendance/transfers"
                  className="flex items-start gap-3 rounded-xl border border-[#EEF1F1] bg-[#FBFCFC] p-3 transition hover:border-[#B5E5E1]"
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#FFF4E4] text-[#A9650A]">
                    <ArrowDownRight className="h-4 w-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-[#263238]">
                      Faculty request · {request.exam?.code || request.exam?.name || "Exam"}
                    </span>
                    <span className="mt-1 block truncate text-xs text-[#6B7280]">
                      {request.currentFaculty?.name || "Faculty"} · {request.venue?.name || "Venue"} · {formatDate(request.examDate, { month: "short", day: "numeric", year: "numeric" })}
                    </span>
                  </span>
                  <StatusBadge status={request.status} />
                </Link>
              ))}
            </div>
          ) : (
            <EmptyState>No pending faculty requests were returned for your access scope.</EmptyState>
          )}
        </section>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <section className={`${CARD_CLASS} p-4 sm:p-5`}>
          <SectionHeading
            title="Recent Activities"
            subtitle="Updates available to your account"
            icon={Activity}
            action={
              role === "admin" ? (
                <Link to="/logs" className="inline-flex items-center gap-1 text-xs font-semibold text-[#087F80] hover:text-[#06696A]">
                  Audit logs <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              ) : null
            }
          />
          {sourceErrors.auditLogs ? (
            <p role="alert" className="rounded-xl border border-[#F2CACA] bg-[#FFF7F7] px-3 py-2.5 text-xs text-[#A73737]">
              {sourceErrors.auditLogs}
            </p>
          ) : loading && !dashboardData.auditLogs && !transfers ? (
            <p className="py-6 text-center text-xs text-[#8B9699]">Loading recent activity…</p>
          ) : recentActivities.length ? (
            <ol className="space-y-3">
              {recentActivities.slice(0, 5).map((item) => (
                <li key={item.id} className="flex items-start gap-3">
                  <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-[#16B8B0] ring-4 ring-[#D9F3F0]" />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold capitalize text-[#263238]">{item.title}</p>
                    <p className="mt-0.5 truncate text-xs text-[#7C888B]">
                      {item.module} · {item.time ? new Date(item.time).toLocaleString() : "Time unavailable"}
                    </p>
                  </div>
                  <StatusBadge status={item.status} />
                </li>
              ))}
            </ol>
          ) : (
            <EmptyState>
              {role === "admin" || role === "hod"
                ? "No recent audit activity is available."
                : "No recent faculty request activity is available."}
            </EmptyState>
          )}
        </section>

        <section className={`${CARD_CLASS} p-4 sm:p-5`}>
          <SectionHeading
            title="Notifications"
            subtitle="Recent Hallora notification activity"
            icon={Bell}
            action={
              hasNotificationAccess && (
                <Link to="/admin/notifications" className="inline-flex items-center gap-1 text-xs font-semibold text-[#087F80] hover:text-[#06696A]">
                  Manage <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              )
            }
          />
          {sourceErrors.notifications ? (
            <p role="alert" className="rounded-xl border border-[#F2CACA] bg-[#FFF7F7] px-3 py-2.5 text-xs text-[#A73737]">
              {sourceErrors.notifications}
            </p>
          ) : !hasNotificationAccess ? (
            <EmptyState>No notification feed is available for your role.</EmptyState>
          ) : loading && !dashboardData.notifications ? (
            <p className="py-6 text-center text-xs text-[#8B9699]">Loading notifications…</p>
          ) : notificationRows.length ? (
            <ul className="space-y-2">
              {notificationRows.map((notification) => (
                <li key={notification.uuid || notification.id} className="flex items-start gap-3 rounded-xl border border-[#EEF1F1] bg-[#FBFCFC] p-3">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#D9F3F0] text-[#087F80]">
                    <Bell className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-[#263238]">
                      {notification.examType || notification.notificationType || "Hall notification"}
                      {notification.department ? ` · ${notification.department}` : ""}
                    </p>
                    <p className="mt-1 text-xs text-[#6B7280]">
                      {notification.examDate
                        ? `${formatDate(notification.examDate, { month: "short", day: "numeric", year: "numeric" })} · ${notification.examSession || ""}`
                        : notification.scheduledTime
                          ? new Date(notification.scheduledTime).toLocaleString()
                          : "Schedule details unavailable"}
                    </p>
                  </div>
                  <StatusBadge status={notification.status} />
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState>No hall notification records were found.</EmptyState>
          )}
        </section>
      </div>

      <p className="mt-5 flex items-center justify-center gap-1.5 pb-2 text-[11px] text-[#9AA5A8]">
        <Clock3 className="h-3.5 w-3.5" />
        Dashboard data reflects your available academic and role-based access.
      </p>
    </main>
  );
}

export default Dashboard;
