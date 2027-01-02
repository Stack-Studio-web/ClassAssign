import assert from "node:assert/strict";
import test from "node:test";
import {
  CALENDAR_TIME_SLOTS,
  filterScheduleRows,
  getCalendarDates,
  getLocalDateKey,
  getScheduleConflictMap,
  getScheduleRangeNote,
  getScheduleTimeSlotIndexes,
  getSessionFromStartTime,
  groupSchedulesByDateAndTimeSlot,
  isScheduleCompleted,
  isValidTimeRange,
  schedulesOverlap,
  toLocalDateKey,
} from "./timetableCalendar.js";

test("calendar modes produce the requested consecutive dates", () => {
  const anchor = new Date(2027, 0, 2, 12);
  const week = getCalendarDates("week", anchor);
  const twelveDays = getCalendarDates("12days", anchor);

  assert.equal(week.length, 7);
  assert.equal(toLocalDateKey(week[0]), "2026-12-28");
  assert.equal(toLocalDateKey(week[6]), "2027-01-03");
  assert.equal(twelveDays.length, 12);
  assert.equal(toLocalDateKey(twelveDays[0]), "2027-01-02");
  assert.equal(toLocalDateKey(twelveDays[11]), "2027-01-13");
});

test("month mode includes each calendar date without UTC day shifts", () => {
  const dates = getCalendarDates("month", new Date(2027, 0, 15, 12));
  const monthDates = dates
    .filter((date) => date.getMonth() === 0)
    .map((date) => date.getDate());

  assert.deepEqual(monthDates, Array.from({ length: 31 }, (_, index) => index + 1));
  assert.equal(getLocalDateKey("2027-01-02T00:00:00.000Z"), "2027-01-02");
});

test("automatic manual-entry session follows the selected 24-hour start time", () => {
  assert.equal(getSessionFromStartTime("09:00"), "FN");
  assert.equal(getSessionFromStartTime("11:59"), "FN");
  assert.equal(getSessionFromStartTime("12:00"), "AN");
  assert.equal(getSessionFromStartTime("14:00"), "AN");
  assert.equal(getSessionFromStartTime("10:00"), "FN");
  assert.equal(getSessionFromStartTime("13:00"), "AN");
  assert.equal(getSessionFromStartTime(""), "");
  assert.equal(getSessionFromStartTime("invalid"), "");
  assert.equal(isValidTimeRange("09:00", "10:00"), true);
  assert.equal(isValidTimeRange("09:00", "09:00"), false);
  assert.equal(isValidTimeRange("10:00", "09:00"), false);
  assert.equal(isValidTimeRange("invalid", "10:00"), false);
});

test("calendar has five two-hour slots and places schedules by interval overlap", () => {
  assert.deepEqual(
    CALENDAR_TIME_SLOTS.map((slot) => slot.label),
    [
      "08:00 AM – 10:00 AM",
      "10:00 AM – 12:00 PM",
      "12:00 PM – 02:00 PM",
      "02:00 PM – 04:00 PM",
      "04:00 PM – 06:00 PM",
    ]
  );

  const nineToTwelve = {
    uuid: "nine-to-twelve",
    date: "2027-01-02",
    startTime: "09:00",
    endTime: "12:00",
  };
  const boundaryOnly = {
    uuid: "boundary",
    date: "2027-01-02",
    startTime: "08:00",
    endTime: "10:00",
  };
  const beforeOpen = {
    uuid: "before-open",
    date: "2027-01-02",
    startTime: "07:00",
    endTime: "09:00",
  };
  const outsideHours = {
    uuid: "outside",
    date: "2027-01-02",
    startTime: "19:00",
    endTime: "20:00",
  };
  const invalidTime = {
    uuid: "invalid",
    date: "2027-01-02",
    startTime: "bad",
    endTime: "10:00",
  };
  const noDate = { uuid: "undated", startTime: "09:00", endTime: "10:00" };

  assert.deepEqual(getScheduleTimeSlotIndexes(nineToTwelve), [0, 1]);
  assert.deepEqual(getScheduleTimeSlotIndexes(boundaryOnly), [0]);
  assert.deepEqual(getScheduleTimeSlotIndexes(beforeOpen), [0]);
  assert.deepEqual(getScheduleTimeSlotIndexes(outsideHours), []);
  assert.match(getScheduleRangeNote(beforeOpen), /before 08:00 AM/);
  assert.match(getScheduleRangeNote(outsideHours), /after 06:00 PM/);

  const grouped = groupSchedulesByDateAndTimeSlot([
    nineToTwelve,
    boundaryOnly,
    beforeOpen,
    outsideHours,
    invalidTime,
    noDate,
  ]);
  const day = grouped.byDate.get("2027-01-02");

  assert.deepEqual(
    day.slots.get("08-10").map((schedule) => schedule.uuid),
    ["before-open", "boundary", "nine-to-twelve"]
  );
  assert.deepEqual(
    day.slots.get("10-12").map((schedule) => schedule.uuid),
    ["nine-to-twelve"]
  );
  assert.deepEqual(
    day.overflow.map((schedule) => schedule.uuid),
    ["outside", "invalid"]
  );
  assert.deepEqual(grouped.undated.map((schedule) => schedule.uuid), ["undated"]);
});

test("grouping preserves multiple schedules sharing a date and time slot", () => {
  const schedules = [
    { uuid: "exam-1", date: "2027-01-02", startTime: "09:00", endTime: "10:00" },
    { uuid: "exam-2", date: "2027-01-02T00:00:00.000Z", startTime: "09:30", endTime: "10:30" },
    { uuid: "exam-3", date: "2027-01-02", startTime: "12:00", endTime: "13:00" },
  ];
  const grouped = groupSchedulesByDateAndTimeSlot(schedules);

  assert.deepEqual(
    grouped.byDate.get("2027-01-02").slots.get("08-10").map((schedule) => schedule.uuid),
    ["exam-1", "exam-2"]
  );
  assert.deepEqual(
    grouped.byDate.get("2027-01-02").slots.get("10-12").map((schedule) => schedule.uuid),
    ["exam-2"]
  );
  assert.equal(grouped.byDate.get("2027-01-02").slots.get("12-14").length, 1);
});

test("completed presentation depends on the backend schedule status", () => {
  assert.equal(isScheduleCompleted({ status: "COMPLETED" }), true);
  assert.equal(isScheduleCompleted({ status: "completed" }), true);
  assert.equal(isScheduleCompleted({ status: "ACTIVE" }), false);
  assert.equal(isScheduleCompleted({}), false);
});

test("time conflicts use strict interval overlap and classify conflict kinds", () => {
  const first = {
    uuid: "first",
    date: "2027-01-02",
    startTime: "09:00",
    endTime: "10:00",
    courseCode: "CS101",
    department: "CS",
    batch: "2026-30",
    batchId: 12,
    examType: "CAT 1",
    session: "FN",
  };
  const adjacent = {
    uuid: "adjacent",
    date: "2027-01-02",
    startTime: "10:00",
    endTime: "11:00",
    courseCode: "CS102",
    department: "CS",
    batch: "2026-30",
    batchId: 12,
    examType: "CAT 1",
    session: "FN",
  };
  const overlap = {
    uuid: "overlap",
    date: "2027-01-02",
    startTime: "09:30",
    endTime: "10:30",
    courseCode: "CS101",
    department: "CS",
    batch: "2026-30",
    batchId: 12,
    examType: "SA1",
    session: "FN",
  };
  const otherDepartment = {
    uuid: "other-department",
    date: "2027-01-02",
    startTime: "09:00",
    endTime: "10:00",
    courseCode: "EE101",
    department: "EE",
    batch: "2026-30",
    batchId: 30,
    examType: "SEM",
    session: "AN",
  };
  const conflicts = getScheduleConflictMap([
    first,
    adjacent,
    overlap,
    otherDepartment,
  ]);

  assert.equal(schedulesOverlap(first, adjacent), false);
  assert.equal(schedulesOverlap(first, overlap), true);
  assert.equal(conflicts.get(first).timeOverlaps.length, 2);
  assert.equal(conflicts.get(first).sameBatchOverlaps.length, 1);
  assert.equal(conflicts.get(first).sameCourseDuplicates.length, 1);
  assert.equal(conflicts.get(first).crossDepartmentOverlaps.length, 1);
  assert.equal(schedulesOverlap(first, { ...overlap, date: "2027-01-03" }), false);
  assert.equal(schedulesOverlap(first, { ...overlap, startTime: null }), false);
});

test("filters support exam aliases, batches, session, and course search", () => {
  const schedules = [
    {
      uuid: "one",
      date: "2027-01-02",
      session: "FN",
      department: "Applied Science",
      examType: "CAT 1",
      batch: "2026-2030",
      courseCode: "AS101",
      courseName: "Foundations of Science",
    },
    {
      uuid: "two",
      date: "2027-01-03",
      session: "AN",
      department: "Engineering",
      examType: "SEM",
      batchName: "2025-2029",
      courseCode: "EN201",
      courseName: "Engineering Systems",
    },
  ];

  const result = filterScheduleRows(schedules, {
    dateFrom: "2027-01-02",
    dateTo: "",
    session: "FN",
    department: "applied",
    examType: "SA1",
    batch: "2026-2030",
    search: "foundations",
  });

  assert.deepEqual(result.map((schedule) => schedule.uuid), ["one"]);
});
