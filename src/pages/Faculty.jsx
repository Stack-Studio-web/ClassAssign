import React, { useState, useEffect, useMemo } from "react";
import api from "../lib/api";
import {
  ArrowDownTrayIcon,
  UserGroupIcon,
  BuildingOffice2Icon,
} from "@heroicons/react/24/outline";
import { useToast } from "../context/ToastContext";
import { useConfirm } from "../context/ConfirmContext";
import { useAuth } from "../hooks/useAuth";
import { getApiError, getApiErrorTitle } from "../lib/errors";
import { downloadTemplate } from "../lib/downloadTemplate";
import {
  downloadAllFacultyAllotmentPdf,
  downloadAvailableFacultyRemPdf,
} from "../lib/generateAvailableFacultyRemPdf";
import FacultyDepartmentSelect from "../Components/FacultyDepartmentSelect";
import { resolveFacultyDepartment } from "../lib/facultyDepartments";

const DEPT_ICON_COLORS = [
  { bg: "bg-emerald-100", text: "text-emerald-600" },
  { bg: "bg-violet-100", text: "text-violet-600" },
  { bg: "bg-amber-100", text: "text-amber-600" },
  { bg: "bg-rose-100", text: "text-rose-600" },
  { bg: "bg-cyan-100", text: "text-cyan-600" },
  { bg: "bg-indigo-100", text: "text-indigo-600" },
];

function membershipsOf(f) {
  if (Array.isArray(f?.departments) && f.departments.length > 0) {
    return f.departments.map((d) => String(d).trim().toUpperCase()).filter(Boolean);
  }
  return [String(f?.department || "").trim().toUpperCase() || "UNASSIGNED"];
}

/** Prefer backend membershipLabel ("CSE" / "Shared - CSE"); fall back for older payloads. */
function membershipDisplayOf(f) {
  if (f?.membershipLabel) return f.membershipLabel;
  const main = String(f?.mainDepartment || f?.department || "").trim().toUpperCase();
  const all = membershipsOf(f);
  if (all.length <= 1) return main || all[0] || "—";
  return main ? `Shared - ${main}` : "Shared";
}

export default function Faculty() {
  const toast = useToast();
  const showConfirm = useConfirm();
  const { user } = useAuth();
  const currentContextLabel = String(
    user?.academicContext?.label || user?.academicContext?.department || ""
  ).trim();
  const [totalFaculty, setTotalFaculty] = useState(0);
  const [faculty, setFaculty] = useState([]);
  const [activeTab, setActiveTab] = useState("add");
  const [facultyDepartmentOptions, setFacultyDepartmentOptions] = useState([]);

  // Edit States
  const [editingId, setEditingId] = useState(null);
  const [editForm, setEditForm] = useState({
    name: "",
    department: "",
    email: "",
    maxClassrooms: 1,
    isAvailable: true,
  });
  const [updatingId, setUpdatingId] = useState(null);

  // Import/Status States
  const [skippedEmails, setSkippedEmails] = useState([]);
  const [importIssues, setImportIssues] = useState([]);
  const [, setInsertedCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [message, setMessage] = useState("");
  const [createSuccess, setCreateSuccess] = useState(null);
  const [selectedFile, setSelectedFile] = useState(null);

  /* -------- Manual Entry State -------- */
  const [manualData, setManualData] = useState({
    name: "",
    department: "",
    email: "",
  });

  /* -------- Search & Sort State -------- */
  const [searchQuery, setSearchQuery] = useState("");
  const [departmentFilter, setDepartmentFilter] = useState("");
  const [sortOrder, setSortOrder] = useState("asc");
  const [exportingAllotmentPdf, setExportingAllotmentPdf] = useState(false);
  const [exportingRemPdf, setExportingRemPdf] = useState(false);

  /* ================= FETCH DATA ================= */
  const fetchFacultyStats = async () => {
    try {
      const res = await api.get("/faculty/stats");
      setTotalFaculty(res.data?.totalFaculty ?? res.data?.totalfaculty ?? 0);
    } catch {
      setTotalFaculty(0);
    }
  };

  const fetchFaculty = async () => {
    try {
      const res = await api.get("/faculty");
      setFaculty(res.data);
    } catch {
      setFaculty([]);
    }
  };

  const fetchLastImport = async () => {
    try {
      const res = await api.get("/import/last-faculty-import");
      setSkippedEmails(res.data.skippedEmails || []);
    } catch {
      // silent fail
    }
  };

  useEffect(() => {
    fetchFacultyStats();
    fetchFaculty();
    fetchLastImport();
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await api.get("/faculty/department-options");
        const data = res.data?.data ?? res.data ?? {};
        const list = data.departments ?? [];
        if (!cancelled) setFacultyDepartmentOptions(Array.isArray(list) ? list : []);
      } catch {
        if (!cancelled) setFacultyDepartmentOptions([]);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Keep Alloc/Done/Rem derived from backend after attendance or report updates.
  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === "visible") {
        fetchFaculty();
        fetchFacultyStats();
      }
    };
    const onFocus = () => {
      fetchFaculty();
      fetchFacultyStats();
    };
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("focus", onFocus);
    return () => {
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("focus", onFocus);
    };
  }, []);

  /* ================= EDIT LOGIC ================= */
  const isSharedRow = (f) => f?.canEditIdentity === false;

  const handleEditClick = (f) => {
    setEditingId(f.uuid);
    setEditForm({
      name: f.name || "",
      department: f.department || "",
      email: f.email || "",
      maxClassrooms: Number(f.maxClassrooms ?? f.max_classrooms ?? 1) || 1,
      isAvailable: f.isAvailable !== false,
    });
    setMessage("");
  };

  const handleEditFormChange = (field, value) => {
    setEditForm((prev) => ({ ...prev, [field]: value }));
  };

  const handleCancelEdit = () => {
    setEditingId(null);
    setMessage("");
  };

  const handleSaveFacultyDetails = async (f) => {
    const id = f.uuid;
    const name = editForm.name.trim();
    const email = editForm.email.trim().toLowerCase();
    const maxClassrooms = Number(editForm.maxClassrooms);

    if (isSharedRow(f)) {
      if (!Number.isFinite(maxClassrooms) || maxClassrooms < 1 || maxClassrooms > 20) {
        setMessage("⚠️ Max classrooms must be between 1 and 20");
        toast.error("Max classrooms must be between 1 and 20");
        return;
      }
      setUpdatingId(id);
      try {
        await api.put(`/faculty/${id}`, {
          maxClassrooms,
          isAvailable: editForm.isAvailable !== false,
        });
        toast.success(`Updated for ${f.scopedDepartment || "your department"}`);
        setMessage("✅ Department settings updated");
        setEditingId(null);
        await fetchFaculty();
      } catch (err) {
        toast.error(getApiError(err, "Failed to update faculty"), getApiErrorTitle(err, "Update failed"));
        setMessage(`❌ ${getApiError(err, "Failed to update faculty")}`);
      } finally {
        setUpdatingId(null);
      }
      return;
    }

    if (!name || !email) {
      setMessage("⚠️ Name and Email are required");
      toast.error("Name and Email are required");
      return;
    }
    if (!/^[^\s@]+@kct\.ac\.in$/i.test(email)) {
      setMessage("⚠️ Enter valid college email (@kct.ac.in)");
      toast.error("Enter a valid college email (@kct.ac.in)");
      return;
    }
    if (!Number.isFinite(maxClassrooms) || maxClassrooms < 1 || maxClassrooms > 20) {
      setMessage("⚠️ Max classrooms must be between 1 and 20");
      toast.error("Max classrooms must be between 1 and 20");
      return;
    }
    const deptResolved = resolveFacultyDepartment(editForm.department);
    if (!deptResolved.ok) {
      setMessage(`⚠️ ${deptResolved.error}`);
      toast.error(deptResolved.error);
      return;
    }

    setUpdatingId(id);
    try {
      await api.put(`/faculty/${id}`, {
        name,
        department: deptResolved.code || null,
        email,
        maxClassrooms,
        isAvailable: editForm.isAvailable !== false,
      });
      toast.success("Faculty details updated");
      setMessage("✅ Faculty details updated");
      setEditingId(null);
      await fetchFaculty();
      await fetchFacultyStats();
    } catch (err) {
      toast.error(getApiError(err, "Failed to update faculty"), getApiErrorTitle(err, "Update failed"));
      setMessage(`❌ ${getApiError(err, "Failed to update faculty")}`);
    } finally {
      setUpdatingId(null);
    }
  };

  const handleAvailableChange = async (f, checked) => {
    if (editingId === f.uuid) {
      handleEditFormChange("isAvailable", checked);
      return;
    }
    setFaculty((prev) =>
      prev.map((row) =>
        row.uuid === f.uuid ? { ...row, isAvailable: checked } : row
      )
    );
    setUpdatingId(f.uuid);
    try {
      await api.put(`/faculty/${f.uuid}/availability`, { isAvailable: checked });
      toast.success(checked ? "Marked available" : "Marked unavailable");
      await fetchFaculty();
    } catch (err) {
      toast.error(getApiError(err, "Failed to update availability"), getApiErrorTitle(err, "Update failed"));
      await fetchFaculty();
    } finally {
      setUpdatingId(null);
    }
  };

  /* ================= IMPORT LOGIC ================= */
  const handleFileChange = (e) => {
    const file = e.target.files[0];
    if (file && (file.name.endsWith(".xlsx") || file.name.endsWith(".xls"))) {
      setSelectedFile(file);
      setMessage("");
    } else {
      setMessage("⚠️ Please select a valid Excel (.xlsx) file");
      setSelectedFile(null);
    }
  };

  const handleImport = async () => {
    if (!selectedFile) return;

    setLoading(true);
    setMessage("⏳ Uploading faculty data...");

    const formData = new FormData();
    formData.append("file", selectedFile);

    try {
      const res = await api.post("/import/import-faculty", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });

      const inserted = res.data?.identitiesCreated ?? res.data?.inserted ?? 0;
      const membershipsUpdated = res.data?.membershipsUpdated ?? 0;
      const associated = res.data?.associated ?? 0;
      const merged = res.data?.duplicateRowsMerged ?? 0;
      const rejected = res.data?.rejected ?? 0;
      const skipped = res.data?.skipped ?? res.data?.skippedEmails?.length ?? 0;
      setInsertedCount(inserted);
      setSkippedEmails(res.data?.skippedEmails || []);
      setImportIssues(Array.isArray(res.data?.rowIssues) ? res.data.rowIssues : []);
      setMessage(
        [
          `New identities: ${inserted}`,
          `Memberships updated: ${membershipsUpdated}${associated ? ` (${associated} newly linked)` : ""}`,
          `Duplicate rows merged into MAX: ${merged}`,
          rejected > 0 || skipped > 0 ? `Rejected: ${rejected || skipped}` : null,
        ]
          .filter(Boolean)
          .join(" · ")
      );

      setSelectedFile(null);
      if (document.getElementById("fileInput")) {
        document.getElementById("fileInput").value = "";
      }

      await fetchFaculty();
      await fetchFacultyStats();
    } catch (err) {
      const data = err.response?.data;
      const rowErrors = Array.isArray(data?.errors) ? data.errors : [];
      if (rowErrors.length > 0) {
        const preview = rowErrors
          .slice(0, 5)
          .map((e) => e.message || `Row ${e.row}: ${e.value}`)
          .join(" · ");
        setMessage(
          `❌ ${data?.message || "Import validation failed"} — ${preview}${
            rowErrors.length > 5 ? ` (+${rowErrors.length - 5} more)` : ""
          }`
        );
        toast.error(preview, getApiErrorTitle(err, "Import failed"));
      } else {
        setMessage(`❌ ${getApiError(err, "Import failed. Check file format.")}`);
        toast.error(getApiError(err), getApiErrorTitle(err, "Import failed"));
      }
      await fetchFaculty();
      await fetchFacultyStats();
    } finally {
      setLoading(false);
    }
  };

  const handleUndo = async () => {
    const ok = await showConfirm("Undo last faculty import? This will remove records added in the last session.");
    if (!ok) return;

    setLoading(true);
    try {
      const res = await api.post("/import/undo-faculty-import");
      toast.success(res.data?.message || "Import undone");
      setInsertedCount(0);
      setSkippedEmails([]);
      setImportIssues([]);
      fetchFaculty();
      fetchFacultyStats();
    } catch (err) {
      toast.error(getApiError(err, "Undo failed"), getApiErrorTitle(err, "Undo failed"));
    } finally {
      setLoading(false);
    }
  };

  /* ================= MANUAL ENTRY ================= */
  const handleManualSubmit = async () => {
    const email = manualData.email.trim().toLowerCase();
    if (!manualData.name || !email) {
      setMessage("⚠️ Name and Email are required");
      setCreateSuccess(null);
      return;
    }
    if (!/^[^\s@]+@kct\.ac\.in$/i.test(email)) {
      setMessage("⚠️ Enter valid college email (@kct.ac.in)");
      setCreateSuccess(null);
      return;
    }
    const deptResolved = resolveFacultyDepartment(manualData.department);
    if (!deptResolved.ok || !deptResolved.code) {
      setMessage(`⚠️ ${deptResolved.error || "Select a faculty department (e.g. CSE, IT)."}`);
      setCreateSuccess(null);
      return;
    }

    setLoading(true);
    setCreateSuccess(null);
    try {
      const res = await api.post("/faculty", {
        ...manualData,
        email,
        department: deptResolved.code,
      });
      if (res.data.data?.associated) {
        setMessage(
          `${res.data.data.detailsMismatch ? "⚠️" : "✅"} ${res.data.message || "Existing faculty added to your department"}`
        );
        setCreateSuccess(null);
      } else {
        setMessage("✅ Faculty Added Successfully");
        setCreateSuccess({
          email: res.data.data?.email || res.data.email || email,
          generatedPassword: res.data.data?.generatedPassword || res.data.generatedPassword,
        });
      }
      setManualData({ name: "", department: "", email: "" });
      fetchFaculty();
      fetchFacultyStats();
    } catch (err) {
      setCreateSuccess(null);
      const msg = err.response?.data?.message;
      setMessage(msg ? `❌ ${msg}` : "❌ Failed to add faculty");
    } finally {
      setLoading(false);
    }
  };

  /* ================= DELETE ================= */
  const handleDelete = async (f) => {
    const id = f.uuid;
    const shared = isSharedRow(f);
    const ok = await showConfirm({
      title: shared ? `Remove from ${f.scopedDepartment || "your department"}?` : "Remove Faculty?",
      message: shared
        ? "This only removes the faculty member from your department. Their login, other department memberships, and exam history stay unchanged."
        : "This will remove the faculty from active faculty management and prevent new assignments.\n\nExisting seating plans, student allocations, attendance, reports, and exam history will be preserved.",
      confirmLabel: shared ? "Remove from Department" : "Remove Faculty",
      cancelLabel: "Cancel",
    });
    if (!ok) return;

    setDeletingId(id);
    try {
      const res = await api.delete(`/faculty/${id}`);
      toast.success(res.data?.message || "Faculty removed. Historical exam data was preserved.");
      fetchFaculty();
      fetchFacultyStats();
    } catch (err) {
      toast.error(getApiError(err, "Remove failed"), getApiErrorTitle(err, "Cannot remove faculty"));
    } finally {
      setDeletingId(null);
    }
  };

  const handleDeleteAllFaculty = async () => {
    if (loading || deletingId) return;
    const count = faculty.length;
    if (count === 0) {
      toast.info("There are no active faculty to remove.", "Nothing to delete");
      return;
    }
    const ok = await showConfirm({
      title: "Delete All Faculties?",
      message: `Are you sure you want to remove all ${count} active faculty from management?\n\nThey will no longer be available for new allotments. Existing seating plans, attendance, reports, and exam history will be preserved.\n\nThis action cannot be undone from this screen.`,
      confirmLabel: "Delete All Faculties",
      cancelLabel: "Cancel",
      destructive: true,
    });
    if (!ok) return;

    setLoading(true);
    setMessage("");
    try {
      const res = await api.delete("/import/delete-all-faculty");
      const removed = res.data?.removed ?? count;
      const msg =
        res.data?.message ||
        `Successfully removed ${removed} faculty record${removed === 1 ? "" : "s"}.`;
      toast.success(msg, "Deleted");
      setMessage(`✅ ${msg}`);
      await fetchFaculty();
      await fetchFacultyStats();
    } catch (err) {
      toast.error(
        getApiError(err, "Failed to delete all faculties"),
        getApiErrorTitle(err, "Delete failed")
      );
      setMessage(`❌ ${getApiError(err, "Failed to delete all faculties")}`);
    } finally {
      setLoading(false);
    }
  };

  /* ================= FILTER & SORT ================= */
  const filteredFaculty = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    const deptFilter = departmentFilter.trim().toUpperCase();
    return faculty
      .filter((f) => {
        const matchesSearch =
          !q ||
          String(f.name || "")
            .toLowerCase()
            .includes(q) ||
          String(f.email || "")
            .toLowerCase()
            .includes(q) ||
          membershipsOf(f).some((d) => d.toLowerCase().includes(q));
        const matchesDept = !deptFilter || membershipsOf(f).includes(deptFilter);
        return matchesSearch && matchesDept;
      })
      .sort((a, b) =>
        sortOrder === "asc"
          ? a.name.localeCompare(b.name)
          : b.name.localeCompare(a.name)
      );
  }, [faculty, searchQuery, departmentFilter, sortOrder]);

  const exportMeta = {
    departmentFilter: departmentFilter || undefined,
    contextLabel: currentContextLabel || undefined,
  };

  const fetchAllotmentDatesByUuid = async () => {
    try {
      const res = await api.get("/faculty/allotment-dates");
      return res.data?.data?.byUuid || res.data?.byUuid || {};
    } catch (datesErr) {
      console.warn("Allotment dates load:", datesErr?.message || datesErr);
      return {};
    }
  };

  const handleExportAllFacultyAllotmentPdf = async () => {
    setExportingAllotmentPdf(true);
    try {
      const datesByUuid = await fetchAllotmentDatesByUuid();
      const filename = await downloadAllFacultyAllotmentPdf(filteredFaculty, {
        ...exportMeta,
        datesByUuid,
      });
      toast.success(`Downloaded ${filename}`);
    } catch (err) {
      console.error(err);
      toast.error(
        getApiError(err, "Failed to export PDF"),
        getApiErrorTitle(err, "Export failed")
      );
    } finally {
      setExportingAllotmentPdf(false);
    }
  };

  const handleExportAvailableRemPdf = async () => {
    setExportingRemPdf(true);
    try {
      const filename = await downloadAvailableFacultyRemPdf(
        filteredFaculty,
        exportMeta
      );
      toast.success(`Downloaded ${filename}`);
    } catch (err) {
      console.error(err);
      toast.error(
        getApiError(err, "Failed to export PDF"),
        getApiErrorTitle(err, "Export failed")
      );
    } finally {
      setExportingRemPdf(false);
    }
  };

  const departmentCounts = useMemo(() => {
    const counts = new Map();
    for (const f of faculty) {
      for (const dept of membershipsOf(f)) {
        counts.set(dept, (counts.get(dept) || 0) + 1);
      }
    }
    return [...counts.entries()]
      .map(([department, count]) => ({ department, count }))
      .sort((a, b) => a.department.localeCompare(b.department));
  }, [faculty]);

  return (
    <div className="min-h-screen bg-gray-50 font-[Inter,sans-serif]">
      {/* Header — Venue style */}
      <div className="px-4 md:px-8 py-4 md:py-6">
        <h1 className="text-2xl md:text-3xl font-bold text-gray-800">Faculty Management</h1>
        <p className="text-sm text-gray-500 mt-0.5">Add faculty manually or bulk import from Excel. View and edit allocations.</p>
      </div>

      {/* Message — inline alert */}
      {message && (
        <div className="px-4 md:px-8 mb-4">
          <div
            className={`px-4 py-3 rounded-xl text-sm font-medium border shadow-sm ${
              message.includes("✅") || message.includes("🎉") ? "bg-green-50 text-green-800 border-green-200" :
              message.includes("⚠️") || message.includes("⏪") ? "bg-amber-50 text-amber-800 border-amber-200" :
              "bg-red-50 text-red-700 border-red-200"
            }`}
          >
            <p>{message}</p>
            {createSuccess && (
              <div className="mt-3 pt-3 border-t border-green-200 space-y-1 text-green-900">
                <p><span className="font-semibold">Email:</span> {createSuccess.email}</p>
                <p><span className="font-semibold">Generated Password:</span> {createSuccess.generatedPassword}</p>
                <p className="text-xs text-green-700 mt-2">Share these credentials securely. The faculty member must change this password on first login.</p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Stats — Total + per-department cards */}
      <div className="px-4 md:px-8 mb-6 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3 md:gap-4">
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4 md:p-5 hover:shadow-md transition-all duration-200">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-xs font-medium text-gray-500 uppercase tracking-wide">Total Faculty</p>
              <p className="text-2xl md:text-3xl font-bold text-gray-800 mt-1">{totalFaculty}</p>
            </div>
            <div className="w-10 h-10 rounded-xl bg-blue-100 flex items-center justify-center shrink-0">
              <UserGroupIcon className="h-5 w-5 text-blue-600" />
            </div>
          </div>
        </div>

        {departmentCounts.map(({ department, count }, index) => {
          const colors = DEPT_ICON_COLORS[index % DEPT_ICON_COLORS.length];
          const isActive = departmentFilter === department;
          return (
            <button
              type="button"
              key={department}
              onClick={() => {
                setActiveTab("all");
                setDepartmentFilter((prev) => (prev === department ? "" : department));
              }}
              className={`text-left bg-white rounded-2xl shadow-sm border p-4 md:p-5 hover:shadow-md transition-all duration-200 ${
                isActive ? "border-blue-400 ring-2 ring-blue-100" : "border-gray-100"
              }`}
              title={isActive ? "Clear department filter" : `Filter All Faculty by ${department}`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs font-medium text-gray-500 uppercase tracking-wide truncate" title={department}>
                    {department}
                  </p>
                  <p className="text-2xl md:text-3xl font-bold text-gray-800 mt-1">{count}</p>
                  <p className="text-xs text-gray-400 mt-0.5">
                    {count === 1 ? "member" : "members"}
                  </p>
                </div>
                <div className={`w-10 h-10 rounded-xl ${colors.bg} flex items-center justify-center shrink-0`}>
                  <BuildingOffice2Icon className={`h-5 w-5 ${colors.text}`} />
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Tabs — Venue style, scroll on mobile */}
      <div className="px-4 md:px-8 border-b border-gray-200 bg-white rounded-t-2xl">
        <div className="flex overflow-x-auto scrollbar-hide -mb-px">
          {["add", "all"].map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => { setActiveTab(tab); setMessage(""); setCreateSuccess(null); }}
              className={`py-4 px-4 md:px-6 text-sm font-medium whitespace-nowrap border-b-2 transition-all duration-200 ${
                activeTab === tab ? "border-blue-600 text-blue-600" : "border-transparent text-gray-500 hover:text-gray-700"
              }`}
            >
              {tab === "add" ? "Add Faculty" : "All Faculty"}
            </button>
          ))}
        </div>
      </div>

      {/* Tab: Add Faculty — Manual + Bulk on one page */}
      {activeTab === "add" && (
        <div className="px-4 md:px-8 py-6 md:py-8">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 md:gap-8">
            <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5 md:p-6 lg:p-8">
              <h2 className="text-lg font-semibold text-gray-800 mb-4">Manual Entry</h2>
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-600 mb-2">Faculty Full Name *</label>
                  <input
                    value={manualData.name}
                    onChange={(e) => setManualData({ ...manualData, name: e.target.value })}
                    placeholder="e.g. Dr. John Doe"
                    className="w-full h-12 px-4 rounded-xl border border-gray-200 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-all"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-600 mb-2">
                    Department
                  </label>
                  <FacultyDepartmentSelect
                    value={manualData.department}
                    onChange={(code) =>
                      setManualData({ ...manualData, department: code })
                    }
                    options={
                      facultyDepartmentOptions.length
                        ? facultyDepartmentOptions
                        : undefined
                    }
                    required
                    placeholder="Search faculty department (CSE, IT, …)"
                  />
                  {/* <p className="mt-1 text-xs text-gray-500">
                    {currentContextLabel
                      ? `Adds the faculty to Academic Context “${currentContextLabel}”. Department is the faculty's branch (CSE, IT), not the context name.`
                      : "Select the faculty's department (CSE, IT, …). Destination is your current Academic Context."}
                  </p> */}
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-600 mb-2">Email (@kct.ac.in) *</label>
                  <input
                    type="email"
                    value={manualData.email}
                    onChange={(e) => setManualData({ ...manualData, email: e.target.value })}
                    placeholder="name@kct.ac.in"
                    className="w-full h-12 px-4 rounded-xl border border-gray-200 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-all"
                  />
                </div>
                <button
                  onClick={handleManualSubmit}
                  disabled={loading}
                  className="w-full h-12 rounded-xl bg-green-600 hover:bg-green-700 text-white font-semibold shadow-sm hover:shadow-md transition-all duration-200 disabled:bg-gray-300 disabled:cursor-not-allowed"
                >
                  Add Faculty Member
                </button>
              </div>
            </div>
            <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5 md:p-6 lg:p-8">
              <h2 className="text-lg font-semibold text-gray-800 mb-4">Bulk Import</h2>
              <div className="space-y-4">
                <div className="p-3 rounded-lg bg-blue-50 border border-blue-100 text-xs sm:text-sm text-blue-900">
                  <p className="font-semibold mb-1">Download Template First</p>
                  <p className="mb-2">
                    Columns: NAME, DEPT, MAIL. See the template&apos;s{" "}
                    <strong>Instructions</strong> sheet for allowed department codes.
                  </p>
                  <button
                    type="button"
                    onClick={() => downloadTemplate("faculty").catch((e) => toast.error(e.message, "Download failed"))}
                    className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-medium shadow-sm transition-colors"
                  >
                    Download Faculty Template
                  </button>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-600 mb-2">Upload Excel (.xlsx / .xls)</label>
                  <input
                    id="fileInput"
                    type="file"
                    accept=".xlsx,.xls"
                    onChange={handleFileChange}
                    className="block w-full text-sm text-gray-500 file:mr-4 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-sm file:font-semibold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100 cursor-pointer border border-gray-200 rounded-xl"
                  />
                </div>
                <button
                  onClick={handleImport}
                  disabled={loading || !selectedFile}
                  className={`w-full h-12 rounded-xl font-semibold transition-all duration-200 ${
                    loading || !selectedFile
                      ? "bg-gray-300 cursor-not-allowed text-gray-500"
                      : "bg-blue-600 hover:bg-blue-700 text-white shadow-sm hover:shadow-md"
                  }`}
                >
                  {loading ? "Processing..." : "Import Faculty"}
                </button>
                <button
                  onClick={handleUndo}
                  className="w-full h-11 rounded-xl border border-red-200 text-red-600 hover:bg-red-50 font-medium text-sm transition-all duration-200"
                >
                  Undo Last Import
                </button>
                {skippedEmails.length > 0 && (
                  <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl">
                    <h4 className="font-semibold text-amber-800 mb-2 text-sm">Rejected emails</h4>
                    <div className="max-h-32 overflow-y-auto space-y-1">
                      {skippedEmails.map((email, index) => (
                        <div key={index} className="text-xs text-amber-700 bg-white/60 px-2 py-1 rounded">{email}</div>
                      ))}
                    </div>
                  </div>
                )}
                {importIssues.length > 0 && (
                  <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl">
                    <h4 className="font-semibold text-amber-800 mb-2 text-sm">Rejected rows / notes</h4>
                    <div className="max-h-40 overflow-y-auto space-y-1">
                      {importIssues.map((issue, index) => (
                        <div key={index} className="text-xs text-amber-700 bg-white/60 px-2 py-1 rounded">
                          {issue.message || `Row ${issue.row}: ${issue.email} — ${issue.status}`}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Tab: All Faculty */}
      {activeTab === "all" && (
        <div className="px-4 md:px-8 py-6 md:py-8">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
            <h2 className="text-lg font-semibold text-gray-800">All Faculty</h2>
            <div className="flex flex-wrap items-center gap-3">
              <select
                value={departmentFilter}
                onChange={(e) => setDepartmentFilter(e.target.value)}
                className="w-full sm:w-44 md:w-52 h-11 md:h-12 px-3 rounded-xl border border-gray-200 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none text-sm bg-white"
                aria-label="Filter by department"
              >
                <option value="">All Departments</option>
                {departmentCounts.map(({ department }) => (
                  <option key={department} value={department}>
                    {department}
                  </option>
                ))}
              </select>
              <input
                placeholder="Search by name or email..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full sm:w-56 md:w-64 h-11 md:h-12 px-4 rounded-xl border border-gray-200 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none text-sm"
              />
              <button
                type="button"
                onClick={() => setSortOrder(sortOrder === "asc" ? "desc" : "asc")}
                className="h-11 md:h-12 px-4 rounded-xl bg-white border border-gray-200 hover:bg-gray-50 text-gray-700 font-medium text-sm shadow-sm transition-all duration-200"
              >
                Sort: {sortOrder === "asc" ? "A–Z ↑" : "Z–A ↓"}
              </button>
              <button
                type="button"
                onClick={handleExportAllFacultyAllotmentPdf}
                disabled={
                  exportingAllotmentPdf ||
                  exportingRemPdf ||
                  filteredFaculty.length === 0
                }
                title="Export all faculty: Name, Allotted, Allotted Date"
                className="inline-flex items-center gap-2 h-11 md:h-12 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed text-white font-medium text-sm shadow-sm transition-all duration-200"
              >
                <ArrowDownTrayIcon className="h-4 w-4" />
                {exportingAllotmentPdf ? "Exporting…" : "Export Allotment PDF"}
              </button>
              <button
                type="button"
                onClick={handleExportAvailableRemPdf}
                disabled={
                  exportingRemPdf ||
                  exportingAllotmentPdf ||
                  filteredFaculty.length === 0
                }
                title="Export available faculty with remaining invigilation only"
                className="inline-flex items-center gap-2 h-11 md:h-12 px-4 rounded-xl bg-slate-700 hover:bg-slate-800 disabled:opacity-50 disabled:cursor-not-allowed text-white font-medium text-sm shadow-sm transition-all duration-200"
              >
                <ArrowDownTrayIcon className="h-4 w-4" />
                {exportingRemPdf ? "Exporting…" : "Export Rem PDF"}
              </button>
              <button
                type="button"
                onClick={handleDeleteAllFaculty}
                disabled={loading || faculty.length === 0}
                className="h-11 md:h-12 px-4 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-50 disabled:cursor-not-allowed text-white font-medium text-sm shadow-sm transition-all duration-200"
              >
                {loading ? "Removing…" : "Delete All Faculties"}
              </button>
            </div>
          </div>
          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="min-w-[900px] md:min-w-full">
                <thead>
                  <tr className="bg-gray-50 border-b border-gray-100">
                    <th className="px-4 md:px-6 py-3 md:py-4 text-left text-xs font-semibold text-gray-600 uppercase tracking-wide">Name</th>
                    <th className="px-4 md:px-6 py-3 md:py-4 text-left text-xs font-semibold text-gray-600 uppercase tracking-wide" title="Main department, or Shared - [main] when the faculty belongs to more than one department. Counters below are for your department.">Dept. Memberships</th>
                    <th className="px-4 md:px-6 py-3 md:py-4 text-left text-xs font-semibold text-gray-600 uppercase tracking-wide hidden sm:table-cell">Email</th>
                    <th className="px-4 md:px-6 py-3 md:py-4 text-center text-xs font-semibold text-gray-600 uppercase tracking-wide" title="Maximum concurrent exam halls">Max</th>
                    <th className="px-4 md:px-6 py-3 md:py-4 text-center text-xs font-semibold text-gray-600 uppercase tracking-wide" title="Active exams (attendance or report still pending)">Alloc</th>
                    <th className="px-4 md:px-6 py-3 md:py-4 text-center text-xs font-semibold text-gray-600 uppercase tracking-wide" title="Fully completed (attendance + report)">Done</th>
                    <th className="px-4 md:px-6 py-3 md:py-4 text-center text-xs font-semibold text-gray-600 uppercase tracking-wide" title="Free slots available now (Max − Alloc). Returns when an exam is fully completed.">Rem</th>
                    <th className="px-4 md:px-6 py-3 md:py-4 text-center text-xs font-semibold text-gray-600 uppercase tracking-wide" title="Faculty transfer requests (independent of allocation limit)">Transfers</th>
                    <th className="px-4 md:px-6 py-3 md:py-4 text-center text-xs font-semibold text-gray-600 uppercase tracking-wide">Available</th>
                    <th className="px-4 md:px-6 py-3 md:py-4 text-left text-xs font-semibold text-gray-600 uppercase tracking-wide">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {filteredFaculty.map((f) => {
                    const isEditing = editingId === f.uuid;
                    const shared = isSharedRow(f);
                    const editIdentity = isEditing && !shared;
                    return (
                    <tr key={f.uuid} className="hover:bg-gray-50/50 transition-colors">
                      <td className="px-4 md:px-6 py-3 md:py-4 font-medium text-gray-800">
                        {editIdentity ? (
                          <input
                            type="text"
                            value={editForm.name}
                            onChange={(e) => handleEditFormChange("name", e.target.value)}
                            className="w-full min-w-[140px] h-9 px-2 rounded-lg border border-gray-200 text-sm"
                            aria-label="Faculty name"
                          />
                        ) : (
                          f.name
                        )}
                      </td>
                      <td className="px-4 md:px-6 py-3 md:py-4 text-gray-600">
                        {editIdentity ? (
                          <div className="min-w-[220px]">
                            <FacultyDepartmentSelect
                              value={editForm.department || ""}
                              onChange={(code) =>
                                handleEditFormChange("department", code)
                              }
                              className="[&_input]:h-9 [&_input]:text-sm"
                              aria-label="Department"
                            />
                          </div>
                        ) : (
                          <span
                            title={
                              f.isShared || membershipsOf(f).length > 1
                                ? `Main department ${f.mainDepartment || membershipsOf(f)[0] || ""}. Shared across ${membershipsOf(f).join(", ")}.`
                                : undefined
                            }
                          >
                            {membershipDisplayOf(f)}
                          </span>
                        )}
                      </td>
                      <td className="px-4 md:px-6 py-3 md:py-4 text-gray-500 text-sm hidden sm:table-cell">
                        {editIdentity ? (
                          <input
                            type="email"
                            value={editForm.email}
                            onChange={(e) => handleEditFormChange("email", e.target.value)}
                            className="w-full min-w-[180px] h-9 px-2 rounded-lg border border-gray-200 text-sm"
                            aria-label="Email"
                          />
                        ) : (
                          f.email
                        )}
                      </td>
                      <td className="px-4 md:px-6 py-3 md:py-4 text-center">
                        {isEditing ? (
                          <input
                            type="number"
                            min={1}
                            max={20}
                            value={editForm.maxClassrooms}
                            onChange={(e) =>
                              handleEditFormChange("maxClassrooms", Number(e.target.value))
                            }
                            className="w-14 h-9 px-2 rounded-lg border border-gray-200 text-center text-sm mx-auto"
                            aria-label="Max classrooms"
                          />
                        ) : (
                          <span className="font-bold text-blue-800 bg-blue-100 px-2 py-1 rounded-lg text-xs">{f.maxClassrooms ?? f.max_classrooms ?? 0}</span>
                        )}
                      </td>
                      <td className="px-4 md:px-6 py-3 md:py-4 text-center">
                        <span className="font-bold text-orange-700 bg-orange-100 px-2 py-1 rounded-lg text-xs">{f.allocation ?? 0}</span>
                      </td>
                      <td className="px-4 md:px-6 py-3 md:py-4 text-center">
                        <span className="font-bold text-indigo-700 bg-indigo-100 px-2 py-1 rounded-lg text-xs">{f.completed ?? 0}</span>
                      </td>
                      <td className="px-4 md:px-6 py-3 md:py-4 text-center">
                        <span className={`font-bold px-2 py-1 rounded-lg text-xs ${(f.remaining ?? 0) > 0 ? "text-green-700 bg-green-100" : "text-red-700 bg-red-100"}`}>{f.remaining ?? 0}</span>
                      </td>
                      <td className="px-4 md:px-6 py-3 md:py-4 text-center">
                        <span className="font-bold text-violet-700 bg-violet-100 px-2 py-1 rounded-lg text-xs">{f.transferCount ?? 0}</span>
                      </td>
                      <td className="px-4 md:px-6 py-3 md:py-4 text-center">
                        <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={
                              isEditing
                                ? editForm.isAvailable !== false
                                : f.isAvailable !== false
                            }
                            onChange={(e) => handleAvailableChange(f, e.target.checked)}
                            disabled={updatingId === f.uuid}
                            aria-label={`${f.name} available`}
                            className="h-4 w-4 rounded border-gray-300 text-emerald-600 focus:ring-emerald-500 disabled:opacity-50"
                          />
                          <span className="text-sm text-gray-700">Available</span>
                        </label>
                      </td>
                      <td className="px-4 md:px-6 py-3 md:py-4">
                        {isEditing ? (
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              disabled={updatingId === f.uuid}
                              onClick={() => handleSaveFacultyDetails(f)}
                              className="px-3 py-1.5 rounded-xl bg-green-600 hover:bg-green-700 disabled:opacity-50 text-white text-sm font-medium"
                            >
                              {updatingId === f.uuid ? "Saving..." : "Save"}
                            </button>
                            <button
                              type="button"
                              disabled={updatingId === f.uuid}
                              onClick={handleCancelEdit}
                              className="px-3 py-1.5 rounded-xl bg-gray-400 hover:bg-gray-500 disabled:opacity-50 text-white text-sm font-medium"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <div className="flex flex-wrap gap-2">
                            <button type="button" onClick={() => handleEditClick(f)} className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-sm font-medium">Edit</button>
                            <button type="button" disabled={deletingId === f.uuid || loading} onClick={() => handleDelete(f)} className="px-3 py-1.5 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white text-sm font-medium">{deletingId === f.uuid ? "Removing..." : "Remove"}</button>
                          </div>
                        )}
                      </td>
                    </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}