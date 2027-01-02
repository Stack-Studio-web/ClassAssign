import React, { useEffect, useMemo, useState } from "react";
import {
  CalendarDaysIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ExclamationTriangleIcon,
  XMarkIcon,
} from "@heroicons/react/24/outline";
import {
  addCalendarDays,
  dateFromLocalKey,
  getCalendarDates,
  getLocalDateKey,
  getScheduleBatchLabel,
  getScheduleConflictMap,
  getScheduleIdentity,
  getScheduleSessionKey,
  groupSchedulesByDateAndSession,
  toLocalDateKey,
} from "../../lib/timetableCalendar";
import { examTypesMatch } from "../../lib/examTypeNormalize";

const MODES = [
  { value: "week", label: "Week" },
  { value: "12days", label: "12 Days" },
  { value: "month", label: "Month" },
];

const BASE_SESSIONS = ["FN", "AN"];

function localToday() {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12);
}

function formatDay(date) {
  return date.toLocaleDateString(undefined, { weekday: "short" });
}

function formatMonth(date) {
  return date.toLocaleDateString(undefined, { month: "short" });
}

function formatDateLong(dateKey) {
  const date = dateFromLocalKey(dateKey);
  return date
    ? date.toLocaleDateString(undefined, {
        weekday: "long",
        year: "numeric",
        month: "long",
        day: "numeric",
      })
    : "Date not available";
}

function formatTime(value) {
  const raw = String(value ?? "").trim();
  return raw ? raw.slice(0, 5) : "—";
}

function getExamPalette(value) {
  const raw = String(value ?? "").trim().toUpperCase();
  const compact = raw.replace(/[\s\-_/]+/g, "");

  if (compact === "CAT1" || compact === "CATI") {
    return "border-teal-200 bg-teal-50 text-teal-900";
  }
  if (compact === "CAT2" || compact === "CATII") {
    return "border-blue-200 bg-blue-50 text-blue-900";
  }
  if (examTypesMatch(raw, "SA1")) {
    return "border-violet-200 bg-violet-50 text-violet-900";
  }
  if (examTypesMatch(raw, "SA2")) {
    return "border-orange-200 bg-orange-50 text-orange-900";
  }
  return "border-[#BDE7E2] bg-[#EAF8F6] text-[#087F80]";
}

function sessionLabel(session) {
  if (session === "FN") return "FN · Forenoon";
  if (session === "AN") return "AN · Afternoon";
  return session === "UNASSIGNED" ? "Session not set" : session;
}

function getSessions(schedules) {
  const otherSessions = [
    ...new Set(
      schedules
        .map(getScheduleSessionKey)
        .filter((session) => !BASE_SESSIONS.includes(session))
    ),
  ].sort((left, right) => left.localeCompare(right));
  return [...BASE_SESSIONS, ...otherSessions];
}

function getRangeLabel(mode, dates, anchorDate) {
  if (mode === "month") {
    return anchorDate.toLocaleDateString(undefined, {
      month: "long",
      year: "numeric",
    });
  }

  const first = dates[0];
  const last = dates[dates.length - 1];
  if (!first || !last) return "";

  const firstMonth = first.toLocaleDateString(undefined, { month: "short" });
  const lastMonth = last.toLocaleDateString(undefined, { month: "short" });
  const firstYear = first.getFullYear();
  const lastYear = last.getFullYear();

  if (firstYear === lastYear && firstMonth === lastMonth) {
    return `${firstMonth} ${first.getDate()}–${last.getDate()}, ${firstYear}`;
  }
  return `${firstMonth} ${first.getDate()}, ${firstYear} – ${lastMonth} ${last.getDate()}, ${lastYear}`;
}

function ConflictWarning({ conflicts }) {
  if (!conflicts?.timeOverlaps?.length) return null;

  return (
    <span
      className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800"
      title="This schedule overlaps another schedule by time. This does not confirm a student-level conflict."
      aria-label="Potential schedule time overlap"
    >
      <ExclamationTriangleIcon className="h-3.5 w-3.5" />
      Overlap
    </span>
  );
}

function ExamScheduleCard({ schedule, conflicts, onClick, compact = false }) {
  const courseCode = String(schedule?.courseCode ?? "").trim() || "Course";
  const courseName = String(schedule?.courseName ?? "").trim();
  const department = String(schedule?.department ?? "").trim();
  const batch = getScheduleBatchLabel(schedule);
  const examType = String(schedule?.examType ?? "").trim() || "Exam";

  return (
    <button
      type="button"
      onClick={() => onClick(schedule)}
      className={`w-full min-w-0 rounded-lg border text-left transition hover:-translate-y-0.5 hover:shadow-sm focus:outline-none focus:ring-2 focus:ring-[#16B8B0] ${getExamPalette(
        schedule?.examType
      )} ${compact ? "px-2 py-1.5" : "px-2.5 py-2"}`}
      aria-label={`View ${courseCode}${courseName ? `, ${courseName}` : ""}`}
      title={`${courseCode}${courseName ? ` · ${courseName}` : ""}`}
    >
      <div className="flex min-w-0 items-start justify-between gap-1.5">
        <div className="min-w-0">
          <p className="truncate text-xs font-bold">{courseCode}</p>
          {courseName && (
            <p className="mt-0.5 line-clamp-1 text-[11px] opacity-80">
              {courseName}
            </p>
          )}
        </div>
        <span className="shrink-0 rounded-full bg-white/75 px-1.5 py-0.5 text-[9px] font-bold">
          {examType}
        </span>
      </div>
      <div className="mt-1 flex min-w-0 items-center justify-between gap-1.5 text-[10px] opacity-80">
        <span className="truncate">
          {formatTime(schedule?.startTime)}–{formatTime(schedule?.endTime)}
        </span>
        <ConflictWarning conflicts={conflicts} />
      </div>
      {!compact && (department || batch) && (
        <p className="mt-1 truncate text-[10px] opacity-75">
          {[department, batch].filter(Boolean).join(" · ")}
        </p>
      )}
    </button>
  );
}

function ConflictDetails({ conflicts }) {
  if (!conflicts) return null;

  const items = [
    ["Actual time overlaps", conflicts.timeOverlaps],
    ["Same-batch overlaps", conflicts.sameBatchOverlaps],
    ["Same-course duplicates", conflicts.sameCourseDuplicates],
    ["Different departments in the same slot", conflicts.crossDepartmentSameSlots],
  ].filter(([, schedules]) => schedules.length > 0);

  if (!items.length) {
    return (
      <p className="rounded-xl bg-[#F5F8F8] px-3 py-2 text-xs text-[#6B7280]">
        No schedule-level conflicts detected in the loaded active schedules.
      </p>
    );
  }

  return (
    <div className="space-y-2">
      {items.map(([label, schedules]) => (
        <div
          key={label}
          className="rounded-xl border border-amber-100 bg-amber-50/70 px-3 py-2"
        >
          <p className="text-xs font-semibold text-amber-900">
            {label} · {schedules.length}
          </p>
          <p className="mt-0.5 text-xs text-amber-800">
            {schedules
              .map((item) => String(item?.courseCode ?? "").trim() || "Course")
              .join(", ")}
          </p>
        </div>
      ))}
      <p className="text-[11px] text-[#6B7280]">
        These are schedule-level indicators only; student-level conflicts are not verified.
      </p>
    </div>
  );
}

function ScheduleFields({ schedule }) {
  const fields = [
    ["Course name", schedule?.courseName],
    ["Course code", schedule?.courseCode],
    ["Department", schedule?.department],
    ["Batch", getScheduleBatchLabel(schedule)],
    ["Exam type", schedule?.examType],
    ["Session", sessionLabel(getScheduleSessionKey(schedule))],
    ["Date", formatDateLong(getLocalDateKey(schedule?.date))],
    [
      "Time",
      `${formatTime(schedule?.startTime)} – ${formatTime(schedule?.endTime)}`,
    ],
  ];

  return (
    <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      {fields.map(([label, rawValue]) => {
        const value = String(rawValue ?? "").trim() || "—";
        return (
          <div key={label} className="min-w-0 rounded-xl bg-[#F5F8F8] px-3 py-2">
            <dt className="text-[10px] font-semibold uppercase tracking-wide text-[#6B7280]">
              {label}
            </dt>
            <dd className="mt-1 break-words text-sm font-medium text-[#263238]">
              {value}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}

function ScheduleDetailsModal({ schedule, conflicts, onClose }) {
  useEffect(() => {
    if (!schedule) return undefined;
    const closeOnEscape = (event) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [schedule, onClose]);

  if (!schedule) return null;

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-[#111827]/45 p-3 sm:p-6"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="timetable-exam-details-title"
        className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[#E5EBEB] bg-white p-4 shadow-2xl sm:p-6"
      >
        <div className="mb-4 flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-[#087F80]">
              Examination details
            </p>
            <h3
              id="timetable-exam-details-title"
              className="mt-1 font-[Quicksand,sans-serif] text-xl font-bold text-[#263238]"
            >
              {String(schedule?.courseName ?? "").trim() ||
                String(schedule?.courseCode ?? "").trim() ||
                "Scheduled examination"}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-[#6B7280] hover:bg-[#EDF2F7]"
            aria-label="Close examination details"
          >
            <XMarkIcon className="h-5 w-5" />
          </button>
        </div>
        <ScheduleFields schedule={schedule} />
        <div className="mt-4">
          <h4 className="mb-2 text-sm font-semibold text-[#263238]">
            Schedule checks
          </h4>
          <ConflictDetails conflicts={conflicts} />
        </div>
      </section>
    </div>
  );
}

function MultipleExamModal({ dateKey, session, schedules, conflicts, onClose, onOpenSchedule }) {
  useEffect(() => {
    if (!dateKey) return undefined;
    const closeOnEscape = (event) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [dateKey, onClose]);

  if (!dateKey) return null;

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-[#111827]/45 p-3 sm:p-6"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="timetable-multiple-exams-title"
        className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-[#E5EBEB] bg-white p-4 shadow-2xl sm:p-6"
      >
        <div className="mb-4 flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-[#087F80]">
              {sessionLabel(session)}
            </p>
            <h3
              id="timetable-multiple-exams-title"
              className="mt-1 font-[Quicksand,sans-serif] text-xl font-bold text-[#263238]"
            >
              Examinations · {formatDateLong(dateKey)}
            </h3>
            <p className="mt-1 text-xs text-[#6B7280]">
              {schedules.length} schedule{schedules.length === 1 ? "" : "s"}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-[#6B7280] hover:bg-[#EDF2F7]"
            aria-label="Close examinations"
          >
            <XMarkIcon className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-3">
          {schedules.map((schedule, index) => (
            <article
              key={schedule?.uuid || getScheduleIdentity(schedule, index)}
              className="rounded-xl border border-[#E5EBEB] p-3 sm:p-4"
            >
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`rounded-full border px-2 py-1 text-[10px] font-bold ${getExamPalette(
                      schedule?.examType
                    )}`}
                  >
                    {String(schedule?.examType ?? "").trim() || "Exam"}
                  </span>
                  <span className="text-sm font-semibold text-[#263238]">
                    {String(schedule?.courseCode ?? "").trim() || "Course"}
                  </span>
                </div>
                <ConflictWarning conflicts={conflicts.get(schedule)} />
              </div>
              <ScheduleFields schedule={schedule} />
              <div className="mt-3">
                <ConflictDetails conflicts={conflicts.get(schedule)} />
              </div>
              <button
                type="button"
                onClick={() => onOpenSchedule(schedule)}
                className="mt-3 text-xs font-semibold text-[#087F80] hover:underline"
              >
                Open schedule details
              </button>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}

function SessionSchedules({
  dateKey,
  session,
  schedules,
  conflicts,
  compact,
  onOpenSchedule,
  onShowAll,
}) {
  const visibleSchedules = schedules.slice(0, 2);
  const hiddenCount = Math.max(0, schedules.length - visibleSchedules.length);

  return (
    <div className="min-h-[78px] space-y-1.5">
      {visibleSchedules.map((schedule, index) => (
        <ExamScheduleCard
          key={schedule?.uuid || getScheduleIdentity(schedule, index)}
          schedule={schedule}
          conflicts={conflicts.get(schedule)}
          onClick={onOpenSchedule}
          compact={compact}
        />
      ))}
      {hiddenCount > 0 && (
        <button
          type="button"
          onClick={() => onShowAll({ dateKey, session, schedules })}
          className="rounded-md px-1 py-1 text-xs font-semibold text-[#087F80] hover:bg-[#D9F3F0]"
        >
          +{hiddenCount} more
        </button>
      )}
    </div>
  );
}

function WeeklyCalendarGrid({
  dates,
  sessions,
  grouped,
  todayKey,
  selectedDateKey,
  conflicts,
  onSelectDate,
  onOpenSchedule,
  onShowAll,
}) {
  const gridStyle = {
    gridTemplateColumns: `108px repeat(${dates.length}, minmax(150px, 1fr))`,
  };

  return (
    <div className="overflow-x-auto">
      <div className="grid min-w-max" style={gridStyle}>
        <div className="sticky left-0 z-20 flex items-end border-b border-r border-[#E5EBEB] bg-[#F5F8F8] px-3 pb-3 text-[10px] font-bold uppercase tracking-wide text-[#6B7280]">
          Session
        </div>
        {dates.map((date) => {
          const key = toLocalDateKey(date);
          const isWeekend = date.getDay() === 0 || date.getDay() === 6;
          return (
            <button
              type="button"
              key={key}
              onClick={() => onSelectDate(date)}
              className={`min-h-[82px] border-b border-r border-[#E5EBEB] px-2 py-3 text-left transition ${
                isWeekend ? "bg-[#F8FAFA]" : "bg-white"
              } ${
                key === todayKey
                  ? "ring-2 ring-inset ring-[#16B8B0]"
                  : key === selectedDateKey
                    ? "bg-[#D9F3F0]/60"
                    : ""
              }`}
            >
              <span className="block text-xs font-semibold text-[#6B7280]">
                {formatDay(date)}
              </span>
              <span className="mt-0.5 block font-[Quicksand,sans-serif] text-lg font-bold text-[#263238]">
                {date.getDate()}
              </span>
              <span className="block text-[10px] text-[#6B7280]">
                {formatMonth(date)} {date.getFullYear()}
              </span>
            </button>
          );
        })}

        {sessions.map((session) => (
          <React.Fragment key={session}>
            <div className="sticky left-0 z-10 flex min-h-[82px] flex-col justify-center border-b border-r border-[#E5EBEB] bg-[#F5F8F8] px-3">
              <span className="font-[Quicksand,sans-serif] text-sm font-bold text-[#263238]">
                {session === "UNASSIGNED" ? "—" : session}
              </span>
              <span className="text-[10px] text-[#6B7280]">
                {sessionLabel(session).replace(`${session} · `, "")}
              </span>
            </div>
            {dates.map((date) => {
              const dateKey = toLocalDateKey(date);
              const isWeekend = date.getDay() === 0 || date.getDay() === 6;
              const items = grouped.get(dateKey)?.get(session) || [];
              return (
                <div
                  key={`${dateKey}-${session}`}
                  className={`min-h-[82px] border-b border-r border-[#E5EBEB] p-1.5 ${
                    isWeekend ? "bg-[#FBFCFC]" : "bg-white"
                  }`}
                >
                  <SessionSchedules
                    dateKey={dateKey}
                    session={session}
                    schedules={items}
                    conflicts={conflicts}
                    onOpenSchedule={onOpenSchedule}
                    onShowAll={onShowAll}
                  />
                </div>
              );
            })}
          </React.Fragment>
        ))}
      </div>
    </div>
  );
}

function MonthlyCalendarGrid({
  dates,
  sessions,
  grouped,
  anchorDate,
  todayKey,
  selectedDateKey,
  conflicts,
  onSelectDate,
  onOpenSchedule,
  onShowAll,
}) {
  const month = anchorDate.getMonth();
  const headers = Array.from({ length: 7 }, (_, index) =>
    new Date(2024, 0, 7 + index, 12).toLocaleDateString(undefined, {
      weekday: "short",
    })
  );

  return (
    <div className="overflow-x-auto">
      <div className="min-w-[980px]">
        <div className="grid grid-cols-7 border-b border-[#E5EBEB] bg-[#F5F8F8]">
          {headers.map((label) => (
            <div
              key={label}
              className="px-2 py-2 text-center text-xs font-semibold text-[#6B7280]"
            >
              {label}
            </div>
          ))}
        </div>
        <div className="grid grid-cols-7">
          {dates.map((date) => {
            const dateKey = toLocalDateKey(date);
            const inMonth = date.getMonth() === month;
            const isWeekend = date.getDay() === 0 || date.getDay() === 6;
            const isToday = dateKey === todayKey;
            const isSelected = dateKey === selectedDateKey;
            const sessionGroups = grouped.get(dateKey);

            return (
              <div
                key={dateKey}
                className={`min-h-[206px] border-b border-r border-[#E5EBEB] p-1.5 sm:p-2 ${
                  isWeekend ? "bg-[#FAFBFB]" : "bg-white"
                } ${!inMonth ? "opacity-55" : ""} ${
                  isToday ? "ring-2 ring-inset ring-[#16B8B0]" : ""
                } ${isSelected && !isToday ? "bg-[#D9F3F0]/50" : ""}`}
              >
                <button
                  type="button"
                  onClick={() => onSelectDate(date)}
                  className="mb-2 flex w-full items-baseline justify-between rounded-md px-1 py-0.5 text-left hover:bg-[#D9F3F0]/70"
                  aria-label={`Select ${formatDateLong(dateKey)}`}
                >
                  <span className="font-[Quicksand,sans-serif] text-sm font-bold text-[#263238]">
                    {date.getDate()}
                  </span>
                  {(!inMonth || date.getDate() === 1) && (
                    <span className="text-[10px] text-[#6B7280]">
                      {formatMonth(date)}
                    </span>
                  )}
                </button>

                <div className="space-y-2">
                  {sessions.map((session) => {
                    const items = sessionGroups?.get(session) || [];
                    return (
                      <div
                        key={`${dateKey}-${session}`}
                        className="border-t border-dashed border-[#E5EBEB] pt-1.5 first:border-t-0 first:pt-0"
                      >
                        <p className="mb-1 text-[9px] font-bold uppercase tracking-wide text-[#6B7280]">
                          {session === "UNASSIGNED" ? "Other" : session}
                        </p>
                        <SessionSchedules
                          dateKey={dateKey}
                          session={session}
                          schedules={items}
                          conflicts={conflicts}
                          compact
                          onOpenSchedule={onOpenSchedule}
                          onShowAll={onShowAll}
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export default function TimetableCalendar({ schedules, allSchedules }) {
  const [mode, setMode] = useState("week");
  const [anchorDate, setAnchorDate] = useState(localToday);
  const [selectedDateKey, setSelectedDateKey] = useState(() =>
    toLocalDateKey(localToday())
  );
  const [selectedSchedule, setSelectedSchedule] = useState(null);
  const [expandedCell, setExpandedCell] = useState(null);

  const dates = useMemo(
    () => getCalendarDates(mode, anchorDate),
    [mode, anchorDate]
  );
  const grouped = useMemo(
    () => groupSchedulesByDateAndSession(schedules),
    [schedules]
  );
  const conflicts = useMemo(
    () => getScheduleConflictMap(allSchedules),
    [allSchedules]
  );
  const sessions = useMemo(() => getSessions(schedules), [schedules]);
  const todayKey = getLocalDateKey(new Date());
  const overlapCount = schedules.filter(
    (schedule) => conflicts.get(schedule)?.timeOverlaps.length
  ).length;

  const changeMode = (nextMode) => {
    setMode(nextMode);
  };

  const navigate = (direction) => {
    if (mode === "month") {
      const next = new Date(
        anchorDate.getFullYear(),
        anchorDate.getMonth() + direction,
        1,
        12
      );
      setAnchorDate(next);
      setSelectedDateKey(toLocalDateKey(next));
      return;
    }

    const step = mode === "week" ? 7 : 12;
    const next = addCalendarDays(anchorDate, direction * step);
    setAnchorDate(next);
    setSelectedDateKey(toLocalDateKey(next));
  };

  const goToToday = () => {
    const today = localToday();
    setAnchorDate(today);
    setSelectedDateKey(toLocalDateKey(today));
  };

  const selectDate = (date) => {
    setAnchorDate(date);
    setSelectedDateKey(toLocalDateKey(date));
  };

  const openMoreSchedules = ({ dateKey, session, schedules: cellSchedules }) => {
    setExpandedCell({ dateKey, session, schedules: cellSchedules });
  };

  const closeMoreSchedules = () => setExpandedCell(null);
  const closeScheduleDetails = () => setSelectedSchedule(null);

  return (
    <section className="overflow-hidden rounded-2xl border border-[#E5EBEB] bg-white shadow-sm">
      <div className="flex flex-col gap-3 border-b border-[#E5EBEB] p-3 sm:p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#D9F3F0] text-[#087F80]">
            <CalendarDaysIcon className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h3 className="font-[Quicksand,sans-serif] text-lg font-bold text-[#263238]">
              Exam calendar
            </h3>
            <p className="truncate text-xs text-[#6B7280]">
              {getRangeLabel(mode, dates, anchorDate)} · {schedules.length} shown
              {overlapCount > 0 && (
                <span className="ml-2 inline-flex items-center gap-1 font-medium text-amber-700">
                  <ExclamationTriangleIcon className="h-3.5 w-3.5" />
                  {overlapCount} with time overlaps
                </span>
              )}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-[#E5EBEB] bg-[#F5F8F8] p-1">
            {MODES.map((item) => (
              <button
                type="button"
                key={item.value}
                onClick={() => changeMode(item.value)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  mode === item.value
                    ? "bg-white text-[#087F80] shadow-sm"
                    : "text-[#6B7280] hover:text-[#263238]"
                }`}
                aria-pressed={mode === item.value}
              >
                {item.label}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => navigate(-1)}
              className="rounded-lg border border-[#E5EBEB] p-2 text-[#263238] hover:bg-[#F5F8F8]"
              aria-label="Previous calendar period"
            >
              <ChevronLeftIcon className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={goToToday}
              className="rounded-lg border border-[#E5EBEB] px-3 py-2 text-xs font-semibold text-[#263238] hover:bg-[#F5F8F8]"
            >
              Today
            </button>
            <button
              type="button"
              onClick={() => navigate(1)}
              className="rounded-lg border border-[#E5EBEB] p-2 text-[#263238] hover:bg-[#F5F8F8]"
              aria-label="Next calendar period"
            >
              <ChevronRightIcon className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {schedules.length === 0 && (
        <p className="border-b border-[#E5EBEB] bg-[#F5F8F8] px-4 py-2 text-xs text-[#6B7280]">
          No schedules match the selected filters.
        </p>
      )}

      {mode === "month" ? (
        <MonthlyCalendarGrid
          dates={dates}
          sessions={sessions}
          grouped={grouped}
          anchorDate={anchorDate}
          todayKey={todayKey}
          selectedDateKey={selectedDateKey}
          conflicts={conflicts}
          onSelectDate={selectDate}
          onOpenSchedule={setSelectedSchedule}
          onShowAll={openMoreSchedules}
        />
      ) : (
        <WeeklyCalendarGrid
          dates={dates}
          sessions={sessions}
          grouped={grouped}
          todayKey={todayKey}
          selectedDateKey={selectedDateKey}
          conflicts={conflicts}
          onSelectDate={selectDate}
          onOpenSchedule={setSelectedSchedule}
          onShowAll={openMoreSchedules}
        />
      )}

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-[#E5EBEB] bg-[#F5F8F8]/70 px-4 py-3 text-[10px] text-[#6B7280]">
        <span className="font-semibold text-[#263238]">Exam key</span>
        <span className="rounded-full border border-teal-200 bg-teal-50 px-2 py-0.5 text-teal-900">
          CAT 1
        </span>
        <span className="rounded-full border border-blue-200 bg-blue-50 px-2 py-0.5 text-blue-900">
          CAT 2
        </span>
        <span className="rounded-full border border-violet-200 bg-violet-50 px-2 py-0.5 text-violet-900">
          SA 1
        </span>
        <span className="rounded-full border border-orange-200 bg-orange-50 px-2 py-0.5 text-orange-900">
          SA 2
        </span>
        <span className="ml-auto inline-flex items-center gap-1">
          <ExclamationTriangleIcon className="h-3.5 w-3.5 text-amber-700" />
          Time overlap indicator
        </span>
      </div>

      <ScheduleDetailsModal
        schedule={selectedSchedule}
        conflicts={selectedSchedule ? conflicts.get(selectedSchedule) : null}
        onClose={closeScheduleDetails}
      />
      <MultipleExamModal
        dateKey={expandedCell?.dateKey}
        session={expandedCell?.session}
        schedules={expandedCell?.schedules || []}
        conflicts={conflicts}
        onClose={closeMoreSchedules}
        onOpenSchedule={(schedule) => {
          setExpandedCell(null);
          setSelectedSchedule(schedule);
        }}
      />
    </section>
  );
}
