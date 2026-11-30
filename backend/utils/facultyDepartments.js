/**
 * Faculty department list (./facultyDepartments.json — Docker-safe path).
 * Keep in sync with src/lib/facultyDepartments.json.
 * Stored representation on faculty.department: the department **code**
 * (e.g. CSE, IT, AD) — matches the Excel DEPT column convention.
 */
const FACULTY_DEPARTMENTS = require("./facultyDepartments.json");

/** Legacy Excel / UI aliases → stored code (normalized keys). */
const DEPARTMENT_ALIASES = {
  "AI & DS": "AD",
  "AI&DS": "AD",
  AIDS: "AD",
  "A.I. & D.S": "AD",
  "A.I.& D.S": "AD",
  "MASTER OF COMPUTER APPLICATIONS": "MCA",
  "MASTER OF COMPUTER APPLICATION": "MCA",
  "MASTER IN COMPUTER APPLICATIONS": "MCA",
  "MASTER IN COMPUTER APPLICATION": "MCA",
  "MASTER'S OF COMPUTER APPLICATIONS": "MCA",
  "MASTER'S OF COMPUTER APPLICATION": "MCA",
  "MASTER'S IN COMPUTER APPLICATIONS": "MCA",
  "MASTER'S IN COMPUTER APPLICATION": "MCA",
  "MASTERS OF COMPUTER APPLICATION": "MCA",
  "MASTERS OF COMPUTER APPLICATIONS": "MCA",
  "MASTERS IN COMPUTER APPLICATIONS": "MCA",
  "MASTERS IN COMPUTER APPLICATION": "MCA",
  "MASTER’S OF COMPUTER APPLICATION": "MCA",
  "MASTER’S OF COMPUTER APPLICATIONS": "MCA",
  "MASTER’S IN COMPUTER APPLICATION": "MCA",
  "MASTER’S IN COMPUTER APPLICATIONS": "MCA",
  "MASTER OF COMPUTER APPLICATIONS (MCA)": "MCA",
  "MCA - MASTER OF COMPUTER APPLICATIONS": "MCA",
  "M.C.A": "MCA",
  "M.C.A.": "MCA",
};

function normalizeDeptKey(value) {
  return String(value || "")
    .trim()
    .toUpperCase()
    .replace(/\u00A0/g, " ")
    .replace(/\s+/g, " ")
    .replace(/\s*&\s*/g, "&");
}

function buildLookup() {
  const byKey = new Map();
  for (const dept of FACULTY_DEPARTMENTS) {
    const codeKey = normalizeDeptKey(dept.code);
    const nameKey = normalizeDeptKey(dept.name);
    const labelKey = normalizeDeptKey(`${dept.name} (${dept.code})`);
    byKey.set(codeKey, dept);
    byKey.set(nameKey, dept);
    byKey.set(labelKey, dept);
  }
  for (const [alias, code] of Object.entries(DEPARTMENT_ALIASES)) {
    const dept = FACULTY_DEPARTMENTS.find((d) => d.code === code);
    if (dept) byKey.set(normalizeDeptKey(alias), dept);
  }
  return byKey;
}

const LOOKUP = buildLookup();

function listFacultyDepartments() {
  return FACULTY_DEPARTMENTS.map((d) => ({
    name: d.name,
    code: d.code,
    label: `${d.name} (${d.code})`,
  }));
}

/**
 * Resolve a raw Excel/UI department value to the stored code.
 * Empty / whitespace → { ok: true, code: null } (department remains optional).
 * Unknown → { ok: false, error }.
 */
function resolveFacultyDepartment(raw) {
  if (raw == null) return { ok: true, code: null, department: null };
  const trimmed = String(raw).trim();
  if (!trimmed) return { ok: true, code: null, department: null };

  const hit = LOOKUP.get(normalizeDeptKey(trimmed));
  if (!hit) {
    return {
      ok: false,
      error: `Unknown department "${trimmed}". Use a predefined department name or code.`,
      value: trimmed,
    };
  }
  return { ok: true, code: hit.code, department: hit, name: hit.name };
}

module.exports = {
  FACULTY_DEPARTMENTS,
  listFacultyDepartments,
  resolveFacultyDepartment,
  normalizeDeptKey,
};
