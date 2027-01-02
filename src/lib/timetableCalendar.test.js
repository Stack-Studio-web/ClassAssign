import assert from "node:assert/strict";
import test from "node:test";
import {
  filterScheduleRows,
  getCalendarDates,
  getLocalDateKey,
  getScheduleConflictMap,
  groupSchedulesByDateAndSession,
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

test("grouping preserves multiple schedules in the same date and session", () => {
  const schedules = [
    { uuid: "exam-1", date: "2027-01-02", session: "FN" },
    { uuid: "exam-2", date: "2027-01-02T00:00:00.000Z", session: "FN" },
    { uuid: "exam-3", date: "2027-01-02", session: "AN" },
  ];
  const grouped = groupSchedulesByDateAndSession(schedules);

  assert.deepEqual(
    grouped.get("2027-01-02").get("FN").map((schedule) => schedule.uuid),
    ["exam-1", "exam-2"]
  );
  assert.equal(grouped.get("2027-01-02").get("AN").length, 1);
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
  assert.equal(conflicts.get(first).crossDepartmentSameSlots.length, 1);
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
