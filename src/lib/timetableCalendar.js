import {
  collapseExamTypeOptions,
  examTypesMatch,
} from "./examTypeNormalize.js";

export const CALENDAR_TIME_SLOTS = [
  { key: "08-10", label: "08:00 AM – 10:00 AM", shortLabel: "08–10 AM", start: 8 * 3600, end: 10 * 3600 },
  { key: "10-12", label: "10:00 AM – 12:00 PM", shortLabel: "10 AM–12 PM", start: 10 * 3600, end: 12 * 3600 },
  { key: "12-14", label: "12:00 PM – 02:00 PM", shortLabel: "12–2 PM", start: 12 * 3600, end: 14 * 3600 },
  { key: "14-16", label: "02:00 PM – 04:00 PM", shortLabel: "2–4 PM", start: 14 * 3600, end: 16 * 3600 },
  { key: "16-18", label: "04:00 PM – 06:00 PM", shortLabel: "4–6 PM", start: 16 * 3600, end: 18 * 3600 },
];

export function toLocalDateKey(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function getLocalDateKey(value) {
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? "" : toLocalDateKey(value);
  }

  const raw = String(value ?? "").trim();
  if (!raw) return "";

  const datePrefix = raw.match(/^(\d{4}-\d{2}-\d{2})/);
  if (datePrefix) return datePrefix[1];

  const parsed = new Date(raw);
  return Number.isNaN(parsed.getTime()) ? "" : toLocalDateKey(parsed);
}

export function dateFromLocalKey(value) {
  const match = String(value || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;
  return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12);
}

export function addCalendarDays(date, amount) {
  return new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate() + amount,
    12
  );
}

export function getCalendarDates(mode, anchorDate) {
  const anchor = new Date(
    anchorDate.getFullYear(),
    anchorDate.getMonth(),
    anchorDate.getDate(),
    12
  );

  if (mode === "week") {
    const mondayOffset = (anchor.getDay() + 6) % 7;
    const firstDay = addCalendarDays(anchor, -mondayOffset);
    return Array.from({ length: 7 }, (_, index) =>
      addCalendarDays(firstDay, index)
    );
  }

  if (mode === "12days") {
    return Array.from({ length: 12 }, (_, index) =>
      addCalendarDays(anchor, index)
    );
  }

  const firstOfMonth = new Date(anchor.getFullYear(), anchor.getMonth(), 1, 12);
  const lastDate = new Date(anchor.getFullYear(), anchor.getMonth() + 1, 0).getDate();
  const firstGridDay = addCalendarDays(firstOfMonth, -firstOfMonth.getDay());
  const numberOfWeeks = Math.ceil((firstOfMonth.getDay() + lastDate) / 7);

  return Array.from({ length: numberOfWeeks * 7 }, (_, index) =>
    addCalendarDays(firstGridDay, index)
  );
}

export function getScheduleBatchLabel(schedule) {
  const name = String(schedule?.batchName ?? schedule?.batch ?? "").trim();
  if (name) return name;

  const batchId = schedule?.batchId;
  return batchId == null || batchId === "" ? "" : `Batch ${batchId}`;
}

export function getScheduleSessionKey(schedule) {
  return String(schedule?.session ?? "").trim().toUpperCase() || "UNASSIGNED";
}

export function getSessionFromStartTime(value) {
  const seconds = parseTimeSeconds(value);
  if (seconds == null) return "";
  return seconds < 12 * 3600 ? "FN" : "AN";
}

export function isScheduleCompleted(schedule) {
  return String(schedule?.status ?? "").trim().toUpperCase() === "COMPLETED";
}

export function getScheduleIdentity(schedule, index = 0) {
  const uuid = String(schedule?.uuid ?? "").trim();
  if (uuid) return uuid;
  return [
    "schedule",
    getLocalDateKey(schedule?.date),
    String(schedule?.startTime ?? ""),
    String(schedule?.endTime ?? ""),
    String(schedule?.courseCode ?? ""),
    String(schedule?.department ?? ""),
    getScheduleSessionKey(schedule),
    String(schedule?.examType ?? ""),
    String(schedule?.batchId ?? schedule?.batch ?? ""),
    index,
  ].join(":");
}

export function filterScheduleRows(schedules, filters) {
  const search = String(filters.search || "").trim().toLocaleLowerCase();
  const department = String(filters.department || "").trim().toLocaleLowerCase();
  const batch = String(filters.batch || "").trim().toLocaleLowerCase();

  return schedules.filter((schedule) => {
    const date = getLocalDateKey(schedule?.date);
    if (filters.dateFrom && (!date || date < filters.dateFrom)) return false;
    if (filters.dateTo && (!date || date > filters.dateTo)) return false;

    if (
      filters.session &&
      getScheduleSessionKey(schedule) !== String(filters.session).toUpperCase()
    ) {
      return false;
    }

    if (
      department &&
      !String(schedule?.department ?? "").toLocaleLowerCase().includes(department)
    ) {
      return false;
    }

    if (
      filters.examType &&
      !examTypesMatch(schedule?.examType, filters.examType)
    ) {
      return false;
    }

    if (
      batch &&
      !getScheduleBatchLabel(schedule).toLocaleLowerCase().includes(batch)
    ) {
      return false;
    }

    if (search) {
      const searchable = `${schedule?.courseCode ?? ""} ${schedule?.courseName ?? ""}`
        .toLocaleLowerCase();
      if (!searchable.includes(search)) return false;
    }

    return true;
  });
}

export function getScheduleFilterOptions(schedules) {
  const uniqueSorted = (values) =>
    [...new Set(values.map((value) => String(value ?? "").trim()).filter(Boolean))]
      .sort((left, right) => left.localeCompare(right));

  return {
    departments: uniqueSorted(schedules.map((schedule) => schedule?.department)),
    examTypes: collapseExamTypeOptions(
      schedules.map((schedule) => schedule?.examType)
    ).sort((left, right) => left.localeCompare(right)),
    batches: uniqueSorted(schedules.map(getScheduleBatchLabel)),
    sessions: uniqueSorted([
      "FN",
      "AN",
      ...schedules.map(getScheduleSessionKey).filter((session) => session !== "UNASSIGNED"),
    ]),
  };
}

export function getScheduleTimeSlotIndexes(schedule) {
  const start = parseTimeSeconds(schedule?.startTime);
  const end = parseTimeSeconds(schedule?.endTime);
  if (start == null || end == null || start >= end) return [];

  return CALENDAR_TIME_SLOTS.flatMap((slot, index) =>
    start < slot.end && end > slot.start ? [index] : []
  );
}

export function getScheduleRangeNote(schedule) {
  const start = parseTimeSeconds(schedule?.startTime);
  const end = parseTimeSeconds(schedule?.endTime);
  if (start == null || end == null || start >= end) {
    return "Invalid time · shown outside the time slots";
  }

  const startsBefore = start < CALENDAR_TIME_SLOTS[0].start;
  const endsAfter =
    end > CALENDAR_TIME_SLOTS[CALENDAR_TIME_SLOTS.length - 1].end;
  if (startsBefore && endsAfter) return "Starts before 08:00 AM · ends after 06:00 PM";
  if (startsBefore) return "Starts before 08:00 AM";
  if (endsAfter) return "Ends after 06:00 PM";
  if (!getScheduleTimeSlotIndexes(schedule).length) {
    return "Outside 08:00 AM–06:00 PM · shown below";
  }
  return "";
}

export function groupSchedulesByDateAndTimeSlot(schedules) {
  const groups = new Map();
  const undated = [];

  for (const schedule of schedules) {
    const dateKey = getLocalDateKey(schedule?.date);
    if (!dateKey) {
      undated.push(schedule);
      continue;
    }

    if (!groups.has(dateKey)) {
      groups.set(dateKey, {
        slots: new Map(CALENDAR_TIME_SLOTS.map((slot) => [slot.key, []])),
        overflow: [],
      });
    }
    const dateGroup = groups.get(dateKey);
    const slotIndexes = getScheduleTimeSlotIndexes(schedule);
    if (!slotIndexes.length) {
      dateGroup.overflow.push(schedule);
      continue;
    }
    for (const slotIndex of slotIndexes) {
      dateGroup.slots.get(CALENDAR_TIME_SLOTS[slotIndex].key).push(schedule);
    }
  }

  for (const dateGroup of groups.values()) {
    const rowsBySlot = [...dateGroup.slots.values(), dateGroup.overflow];
    for (const rows of rowsBySlot) {
      rows.sort((left, right) => {
        const leftTime = parseTimeSeconds(left?.startTime);
        const rightTime = parseTimeSeconds(right?.startTime);
        if (leftTime == null && rightTime == null) return 0;
        if (leftTime == null) return 1;
        if (rightTime == null) return -1;
        return leftTime - rightTime;
      });
    }
  }

  return { byDate: groups, undated };
}

export function parseTimeSeconds(value) {
  const match = String(value ?? "")
    .trim()
    .match(/^(\d{1,2}):(\d{2})(?::(\d{2})(?:\.(\d+))?)?$/);
  if (!match) return null;

  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  const seconds = Number(match[3] || 0);
  const fractional = match[4] ? Number(`0.${match[4]}`) : 0;
  if (hours > 23 || minutes > 59 || seconds > 59) return null;

  return hours * 3600 + minutes * 60 + seconds + fractional;
}

export function isValidTimeRange(startTime, endTime) {
  const start = parseTimeSeconds(startTime);
  const end = parseTimeSeconds(endTime);
  return start != null && end != null && end > start;
}

export function schedulesOverlap(left, right) {
  if (getLocalDateKey(left?.date) !== getLocalDateKey(right?.date)) return false;

  const startLeft = parseTimeSeconds(left?.startTime);
  const endLeft = parseTimeSeconds(left?.endTime);
  const startRight = parseTimeSeconds(right?.startTime);
  const endRight = parseTimeSeconds(right?.endTime);
  if (
    startLeft == null ||
    endLeft == null ||
    startRight == null ||
    endRight == null ||
    startLeft >= endLeft ||
    startRight >= endRight
  ) {
    return false;
  }

  return startLeft < endRight && startRight < endLeft;
}

function sameBatch(left, right) {
  const leftId = left?.batchId;
  const rightId = right?.batchId;
  if (leftId != null && leftId !== "" && rightId != null && rightId !== "") {
    return String(leftId) === String(rightId);
  }

  const leftName = getScheduleBatchLabel(left).toLocaleLowerCase();
  const rightName = getScheduleBatchLabel(right).toLocaleLowerCase();
  return Boolean(leftName && rightName && leftName === rightName);
}

function sameCourseDuplicate(left, right) {
  const leftCourse = String(left?.courseCode ?? "").trim().toLocaleLowerCase();
  const rightCourse = String(right?.courseCode ?? "").trim().toLocaleLowerCase();
  const leftDepartment = String(left?.department ?? "").trim().toLocaleLowerCase();
  const rightDepartment = String(right?.department ?? "").trim().toLocaleLowerCase();
  const leftSession = getScheduleSessionKey(left);
  const rightSession = getScheduleSessionKey(right);

  return Boolean(
    leftCourse &&
    leftCourse === rightCourse &&
    leftDepartment &&
    leftDepartment === rightDepartment &&
    sameBatch(left, right) &&
    leftSession !== "UNASSIGNED" &&
    leftSession === rightSession &&
    examTypesMatch(left?.examType, right?.examType)
  );
}

function differentDepartments(left, right) {
  const leftDepartment = String(left?.department ?? "").trim().toLocaleLowerCase();
  const rightDepartment = String(right?.department ?? "").trim().toLocaleLowerCase();
  return Boolean(
    leftDepartment &&
    rightDepartment &&
    leftDepartment !== rightDepartment
  );
}

function emptyConflicts() {
  return {
    timeOverlaps: [],
    sameBatchOverlaps: [],
    sameCourseDuplicates: [],
    crossDepartmentOverlaps: [],
  };
}

export function getScheduleConflictMap(schedules) {
  const conflicts = new Map(schedules.map((schedule) => [schedule, emptyConflicts()]));
  const schedulesByDate = new Map();

  for (const schedule of schedules) {
    const dateKey = getLocalDateKey(schedule?.date);
    if (!dateKey) continue;
    if (!schedulesByDate.has(dateKey)) schedulesByDate.set(dateKey, []);
    schedulesByDate.get(dateKey).push(schedule);
  }

  const addPair = (left, right, field) => {
    conflicts.get(left)?.[field].push(right);
    conflicts.get(right)?.[field].push(left);
  };

  for (const sameDateSchedules of schedulesByDate.values()) {
    for (let leftIndex = 0; leftIndex < sameDateSchedules.length; leftIndex += 1) {
      for (
        let rightIndex = leftIndex + 1;
        rightIndex < sameDateSchedules.length;
        rightIndex += 1
      ) {
        const left = sameDateSchedules[leftIndex];
        const right = sameDateSchedules[rightIndex];
        const overlaps = schedulesOverlap(left, right);

        if (overlaps) {
          addPair(left, right, "timeOverlaps");
          if (sameBatch(left, right)) {
            addPair(left, right, "sameBatchOverlaps");
          }
        }

        if (sameCourseDuplicate(left, right)) {
          addPair(left, right, "sameCourseDuplicates");
        }

        if (overlaps && differentDepartments(left, right)) {
          addPair(left, right, "crossDepartmentOverlaps");
        }
      }
    }
  }

  return conflicts;
}
