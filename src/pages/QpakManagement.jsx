import React, { useCallback, useEffect, useMemo, useState } from "react";
import api from "../lib/api";
import { useToast } from "../context/ToastContext";
import { useConfirm } from "../context/ConfirmContext";
import { getApiError, getApiErrorTitle } from "../lib/errors";
import {
  AcademicCapIcon,
  ArrowDownTrayIcon,
  ArrowTopRightOnSquareIcon,
  ArrowUpTrayIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  DocumentTextIcon,
  EyeIcon,
  FolderIcon,
  FunnelIcon,
  ListBulletIcon,
  MagnifyingGlassIcon,
  PencilSquareIcon,
  PlusIcon,
  Squares2X2Icon,
  TrashIcon,
  XMarkIcon,
} from "@heroicons/react/24/outline";

const EMPTY_FORM = {
  department: "",
  courseCode: "",
  courseName: "",
  examType: "CAT1",
  academicYear: String(new Date().getFullYear()),
  semester: "",
  batch: "",
  publish: true,
};

const apiBase = (import.meta.env.VITE_API_URL?.trim() || "/api").replace(/\/$/, "");
const buttonPrimary =
  "inline-flex items-center justify-center gap-2 rounded-xl bg-[#087F80] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#06696A] disabled:cursor-not-allowed disabled:opacity-50";
const fieldClass =
  "mt-1 w-full rounded-xl border border-[#E5EBEB] bg-white px-3 py-2.5 text-sm text-[#263238] outline-none transition placeholder:text-[#9AA5A8] focus:border-[#16B8B0] focus:ring-2 focus:ring-[#16B8B0]/15";

function fileUrl(docUuid, fileUuid, download = false) {
  if (!docUuid || !fileUuid) return "#";
  const base = `${apiBase}/qpak/${encodeURIComponent(docUuid)}/files/${encodeURIComponent(fileUuid)}`;
  return download ? `${base}?download=1` : base;
}

function isPdfFile(file) {
  const name = String(file?.name || file?.originalName || "").toLowerCase();
  const type = String(file?.type || "").toLowerCase();
  return type === "application/pdf" || name.endsWith(".pdf");
}

function summarizeFolder(fileList) {
  const all = Array.from(fileList || []);
  const pdfs = all.filter(isPdfFile);
  const folderName =
    pdfs[0]?.webkitRelativePath?.split(/[/\\]/)[0] ||
    all[0]?.webkitRelativePath?.split(/[/\\]/)[0] ||
    "";
  return { pdfs, pdfCount: pdfs.length, folderName, totalCount: all.length };
}

function formatFileSize(size) {
  const bytes = Number(size);
  if (!Number.isFinite(bytes) || bytes <= 0) return "PDF document";
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatDate(value) {
  if (!value) return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? ""
    : date.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

function Modal({ children, onClose, className = "", labelledBy }) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#111827]/55 p-3 backdrop-blur-sm sm:p-6"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        aria-labelledby={labelledBy}
        aria-modal="true"
        className={`flex max-h-[94vh] w-full flex-col overflow-hidden rounded-2xl bg-white shadow-2xl sm:rounded-3xl ${className}`}
        role="dialog"
      >
        {children}
      </section>
    </div>
  );
}

function StatusBadge({ status }) {
  const published = status === "PUBLISHED";
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold ${
        published ? "bg-[#E6F5EF] text-[#16845B]" : "bg-[#FFF4E4] text-[#A9650A]"
      }`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${published ? "bg-[#16845B]" : "bg-[#D28A24]"}`} />
      {published ? "Published" : "Draft"}
    </span>
  );
}

function PdfThumbnail({ doc, file, onOpen }) {
  const url = fileUrl(doc.uuid, file.uuid);
  return (
    <button
      type="button"
      onClick={onOpen}
      className="group block w-full overflow-hidden rounded-xl border border-[#E5EBEB] bg-[#F3F7F7] text-left transition hover:border-[#16B8B0] hover:shadow-md"
      title={`Preview ${file.originalName}`}
    >
      <div className="relative h-36 overflow-hidden bg-[#EDF2F7] sm:h-40">
        <iframe
          aria-hidden="true"
          className="pointer-events-none absolute left-0 top-0 h-[540px] w-full origin-top scale-[0.34] bg-white"
          loading="lazy"
          src={`${url}#page=1&toolbar=0&navpanes=0&view=FitH`}
          tabIndex={-1}
          title={`${file.originalName} first page thumbnail`}
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#111827]/20 to-transparent opacity-0 transition group-hover:opacity-100" />
        <span className="absolute bottom-2 right-2 rounded-md bg-white/95 px-2 py-1 text-[10px] font-bold tracking-wide text-[#087F80] shadow-sm">
          PDF
        </span>
      </div>
      <div className="p-3">
        <p className="truncate text-xs font-semibold text-[#263238]" title={file.originalName}>
          {file.originalName}
        </p>
        <p className="mt-1 text-[11px] text-[#6B7280]">{formatFileSize(file.fileSize)}</p>
      </div>
    </button>
  );
}

export default function QpakManagement() {
  const toast = useToast();
  const showConfirm = useConfirm();
  const [documents, setDocuments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState(null);
  const [uploadMode, setUploadMode] = useState("folder");
  const [form, setForm] = useState(EMPTY_FORM);
  const [folderFiles, setFolderFiles] = useState([]);
  const [folderInfo, setFolderInfo] = useState(null);
  const [saving, setSaving] = useState(false);
  const [statusFilter, setStatusFilter] = useState("");
  const [search, setSearch] = useState("");
  const [departmentFilter, setDepartmentFilter] = useState("");
  const [examFilter, setExamFilter] = useState("");
  const [viewMode, setViewMode] = useState("grid");
  const [selectedFolder, setSelectedFolder] = useState(null);
  const [fileSearch, setFileSearch] = useState("");
  const [fileViewMode, setFileViewMode] = useState("grid");
  const [selectedFile, setSelectedFile] = useState(null);
  const [pdfPage, setPdfPage] = useState(1);

  const userRole = useMemo(() => {
    try {
      return JSON.parse(sessionStorage.getItem("user") || "{}")?.role || "";
    } catch {
      return "";
    }
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = {};
      if (statusFilter) params.status = statusFilter;
      if (search.trim()) params.search = search.trim();
      const res = await api.get("/qpak", { params });
      setDocuments(res.data?.data?.documents ?? res.data?.documents ?? []);
    } catch (err) {
      toast.error(getApiError(err), getApiErrorTitle(err, "Load failed"));
    } finally {
      setLoading(false);
    }
  }, [statusFilter, search, toast]);

  useEffect(() => {
    load();
  }, [load]);

  const openCreate = (mode = "folder") => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setFolderFiles([]);
    setFolderInfo(null);
    setUploadMode(mode);
    setShowForm(true);
  };

  const openEdit = (doc) => {
    setEditing(doc);
    setForm({
      department: doc.department || "",
      courseCode: doc.courseCode || "",
      courseName: doc.courseName || "",
      examType: doc.examType || "CAT1",
      academicYear: doc.academicYear || "",
      semester: doc.semester || "",
      batch: doc.batch || "",
      publish: doc.status === "PUBLISHED",
    });
    setFolderFiles([]);
    setFolderInfo(null);
    setUploadMode("folder");
    setShowForm(true);
  };

  const handleFolderPick = (event) => {
    const summary = summarizeFolder(event.target.files);
    setFolderFiles(summary.pdfs);
    setFolderInfo(summary);
    if (!summary.pdfCount) {
      toast.warning("No PDF files found in the selection.");
    } else if (summary.pdfCount !== summary.totalCount) {
      toast.warning(`${summary.totalCount - summary.pdfCount} non-PDF file(s) will be skipped.`);
    }
  };

  const buildFormData = () => {
    const fd = new FormData();
    fd.append("department", form.department.trim());
    fd.append("courseCode", form.courseCode.trim());
    fd.append("courseName", form.courseName.trim());
    fd.append("examType", form.examType);
    fd.append("academicYear", form.academicYear.trim());
    fd.append("semester", form.semester.trim());
    fd.append("batch", form.batch.trim());
    fd.append("status", form.publish ? "PUBLISHED" : "DRAFT");
    if (form.publish) fd.append("publish", "PUBLISHED");
    const folderName = folderInfo?.folderName || (uploadMode === "files" ? form.courseCode.trim() : "");
    if (folderName) fd.append("folderName", folderName);
    for (const file of folderFiles) {
      const rel = file.webkitRelativePath || file.name;
      fd.append(uploadMode === "files" ? "files" : "folder", file, rel);
    }
    return fd;
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!editing && !folderFiles.length) {
      toast.warning(uploadMode === "files" ? "Select one or more PDF files to upload." : "Select a folder with PDF files to upload.");
      return;
    }
    setSaving(true);
    try {
      const fd = buildFormData();
      if (editing) {
        const res = await api.put(`/qpak/${editing.uuid}`, fd, {
          headers: { "Content-Type": "multipart/form-data" },
        });
        const updatedDocument = res.data?.data?.document ?? res.data?.document;
        if (selectedFolder?.uuid === editing.uuid && updatedDocument) {
          setSelectedFolder(updatedDocument);
        }
        toast.success("QPAK document updated.");
      } else {
        await api.post("/qpak", fd, {
          headers: { "Content-Type": "multipart/form-data" },
        });
        toast.success("QPAK folder uploaded.");
      }
      setShowForm(false);
      load();
    } catch (err) {
      toast.error(getApiError(err), getApiErrorTitle(err, "Save failed"));
    } finally {
      setSaving(false);
    }
  };

  const handlePublish = async (doc, publish) => {
    try {
      await api.post(`/qpak/${doc.uuid}/${publish ? "publish" : "unpublish"}`);
      toast.success(publish ? "Published." : "Unpublished.");
      load();
    } catch (err) {
      toast.error(getApiError(err), getApiErrorTitle(err, "Update failed"));
    }
  };

  const handleDelete = async (doc) => {
    const ok = await showConfirm(`Delete QPAK document for ${doc.courseCode}?`);
    if (!ok) return;
    try {
      await api.delete(`/qpak/${doc.uuid}`);
      toast.success("Document deleted.");
      if (selectedFolder?.uuid === doc.uuid) setSelectedFolder(null);
      load();
    } catch (err) {
      toast.error(getApiError(err), getApiErrorTitle(err, "Delete failed"));
    }
  };

  const departments = useMemo(
    () => [...new Set(documents.map((doc) => doc.department).filter(Boolean))].sort(),
    [documents]
  );
  const examTypes = useMemo(
    () => [...new Set(documents.map((doc) => doc.examType).filter(Boolean))].sort(),
    [documents]
  );
  const visibleDocuments = useMemo(
    () =>
      documents.filter(
        (doc) =>
          (!departmentFilter || doc.department === departmentFilter) &&
          (!examFilter || doc.examType === examFilter)
      ),
    [departmentFilter, documents, examFilter]
  );
  const publishedCount = documents.filter((doc) => doc.status === "PUBLISHED").length;
  const draftCount = documents.length - publishedCount;
  const totalFiles = documents.reduce(
    (count, doc) => count + (doc.fileCount ?? doc.files?.length ?? 0),
    0
  );
  const visibleFiles = (selectedFolder?.files || []).filter((file) => {
    const query = fileSearch.trim().toLowerCase();
    return (
      !query ||
      file.originalName?.toLowerCase().includes(query) ||
      file.relativePath?.toLowerCase().includes(query)
    );
  });

  const openFile = (doc, file) => {
    setSelectedFile({ doc, file });
    setPdfPage(1);
  };

  const changePdfPage = (nextPage) => {
    const page = Number.parseInt(nextPage, 10);
    if (Number.isInteger(page) && page > 0) setPdfPage(page);
  };

  return (
    <div className="min-h-screen bg-[#F5F8F8] font-['Inter',sans-serif] text-[#263238]">
      <main className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
        <header className="relative mb-6 overflow-hidden rounded-3xl bg-[#1A202C] px-5 py-6 text-white shadow-sm sm:px-8 sm:py-8">
          <div className="pointer-events-none absolute -right-12 -top-28 h-72 w-72 rounded-full border-[36px] border-white/[0.04]" />
          <div className="pointer-events-none absolute -bottom-24 right-44 h-52 w-52 rounded-full bg-[#16B8B0]/10 blur-2xl" />
          <div className="relative flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
            <div className="flex items-start gap-4">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#16B8B0] text-white shadow-lg shadow-[#16B8B0]/20">
                <FolderIcon className="h-6 w-6" />
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#7FCECA]">
                  Academic resources
                </p>
                <h1 className="mt-1 font-['Quicksand',sans-serif] text-2xl font-bold tracking-tight sm:text-3xl">
                  QPAK Management
                </h1>
                <p className="mt-1 max-w-xl text-sm text-white/65">
                  Organize course folders, review papers, and manage repository access.
                  {userRole === "admin"
                    ? " You can manage all uploads."
                    : " Showing your available uploads."}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <a
                href="/QPAK"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/[0.06] px-4 py-2.5 text-sm font-medium text-white transition hover:bg-white/10"
              >
                <ArrowTopRightOnSquareIcon className="h-4 w-4" />
                Public repository
              </a>
              <button type="button" onClick={() => openCreate("files")} className={buttonPrimary}>
                <DocumentTextIcon className="h-4 w-4" />
                Upload files
              </button>
              <button
                type="button"
                onClick={() => openCreate("folder")}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#16B8B0] px-4 py-2.5 text-sm font-semibold text-[#123536] transition hover:bg-[#39C7C0]"
              >
                <PlusIcon className="h-4 w-4" />
                Upload folder
              </button>
            </div>
          </div>
          <div className="relative mt-7 grid grid-cols-2 gap-3 border-t border-white/10 pt-5 sm:grid-cols-4">
            {[
              ["Course folders", documents.length],
              ["Published", publishedCount],
              ["Drafts", draftCount],
              ["PDF documents", totalFiles],
            ].map(([label, value]) => (
              <div key={label}>
                <p className="text-2xl font-semibold tracking-tight">{value}</p>
                <p className="mt-0.5 text-xs text-white/55">{label}</p>
              </div>
            ))}
          </div>
        </header>

        <section className="overflow-hidden rounded-2xl border border-[#E5EBEB] bg-white shadow-sm">
          <div className="flex flex-col gap-4 border-b border-[#E5EBEB] px-4 pt-4 sm:px-6 sm:pt-5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-2 overflow-x-auto">
                {[
                  ["", "All folders", documents.length],
                  ["PUBLISHED", "Published", publishedCount],
                  ["DRAFT", "Drafts", draftCount],
                ].map(([value, label, count]) => (
                  <button
                    key={label}
                    type="button"
                    onClick={() => setStatusFilter(value)}
                    className={`inline-flex shrink-0 items-center gap-2 border-b-2 px-2 pb-3 text-sm font-semibold transition sm:px-3 ${
                      statusFilter === value
                        ? "border-[#16B8B0] text-[#087F80]"
                        : "border-transparent text-[#6B7280] hover:text-[#263238]"
                    }`}
                  >
                    {label}
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-[10px] ${
                        statusFilter === value ? "bg-[#D9F3F0] text-[#087F80]" : "bg-[#EDF2F7] text-[#6B7280]"
                      }`}
                    >
                      {count}
                    </span>
                  </button>
                ))}
              </div>
              <div className="hidden shrink-0 items-center gap-1 rounded-xl border border-[#E5EBEB] p-1 sm:flex">
                <button
                  type="button"
                  aria-label="Grid view"
                  onClick={() => setViewMode("grid")}
                  className={`rounded-lg p-2 ${viewMode === "grid" ? "bg-[#D9F3F0] text-[#087F80]" : "text-[#6B7280] hover:bg-[#F5F8F8]"}`}
                >
                  <Squares2X2Icon className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  aria-label="List view"
                  onClick={() => setViewMode("list")}
                  className={`rounded-lg p-2 ${viewMode === "list" ? "bg-[#D9F3F0] text-[#087F80]" : "text-[#6B7280] hover:bg-[#F5F8F8]"}`}
                >
                  <ListBulletIcon className="h-4 w-4" />
                </button>
              </div>
            </div>
            <div className="flex flex-col gap-2 pb-4 sm:flex-row sm:items-center sm:pb-5">
              <label className="relative min-w-0 flex-1">
                <MagnifyingGlassIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8B9699]" />
                <input
                  type="search"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search course, code, department..."
                  className="w-full rounded-xl border border-[#E5EBEB] bg-[#FBFCFC] py-2.5 pl-9 pr-3 text-sm outline-none transition placeholder:text-[#9AA5A8] focus:border-[#16B8B0] focus:bg-white"
                />
              </label>
              <div className="flex items-center gap-2">
                <span className="hidden text-[#9AA5A8] sm:block">
                  <FunnelIcon className="h-4 w-4" />
                </span>
                <select
                  aria-label="Filter by department"
                  value={departmentFilter}
                  onChange={(event) => setDepartmentFilter(event.target.value)}
                  className="min-w-0 flex-1 rounded-xl border border-[#E5EBEB] bg-white px-3 py-2.5 text-sm text-[#4B5659] outline-none focus:border-[#16B8B0] sm:flex-none"
                >
                  <option value="">All departments</option>
                  {departments.map((department) => (
                    <option key={department} value={department}>{department}</option>
                  ))}
                </select>
                <select
                  aria-label="Filter by exam type"
                  value={examFilter}
                  onChange={(event) => setExamFilter(event.target.value)}
                  className="min-w-0 flex-1 rounded-xl border border-[#E5EBEB] bg-white px-3 py-2.5 text-sm text-[#4B5659] outline-none focus:border-[#16B8B0] sm:flex-none"
                >
                  <option value="">All exams</option>
                  {examTypes.map((examType) => (
                    <option key={examType} value={examType}>{examType}</option>
                  ))}
                </select>
                <div className="flex shrink-0 items-center gap-1 rounded-xl border border-[#E5EBEB] p-1 sm:hidden">
                  <button
                    type="button"
                    aria-label="Grid view"
                    onClick={() => setViewMode("grid")}
                    className={`rounded-lg p-1.5 ${viewMode === "grid" ? "bg-[#D9F3F0] text-[#087F80]" : "text-[#6B7280]"}`}
                  >
                    <Squares2X2Icon className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    aria-label="List view"
                    onClick={() => setViewMode("list")}
                    className={`rounded-lg p-1.5 ${viewMode === "list" ? "bg-[#D9F3F0] text-[#087F80]" : "text-[#6B7280]"}`}
                  >
                    <ListBulletIcon className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>
          </div>

          {loading ? (
            <div className="flex justify-center py-20">
              <div className="h-9 w-9 animate-spin rounded-full border-2 border-[#D9F3F0] border-t-[#087F80]" />
            </div>
          ) : visibleDocuments.length === 0 ? (
            <div className="px-6 py-16 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#D9F3F0] text-[#087F80]">
                <FolderIcon className="h-7 w-7" />
              </div>
              <h2 className="mt-4 font-['Quicksand',sans-serif] text-lg font-bold text-[#263238]">
                {documents.length ? "No matching course folders" : "Your repository is ready"}
              </h2>
              <p className="mx-auto mt-1 max-w-md text-sm text-[#6B7280]">
                {documents.length
                  ? "Try changing the search or filters to find the folder you need."
                  : "Upload a course folder or add individual PDF files to get started."}
              </p>
              {!documents.length && (
                <button type="button" onClick={() => openCreate("folder")} className={`${buttonPrimary} mt-5`}>
                  <PlusIcon className="h-4 w-4" />
                  Upload a folder
                </button>
              )}
            </div>
          ) : viewMode === "grid" ? (
            <div className="grid gap-4 p-4 sm:grid-cols-2 sm:p-6 xl:grid-cols-3">
              {visibleDocuments.map((doc) => (
                <article
                  key={doc.uuid}
                  onClick={() => {
                    setSelectedFolder(doc);
                    setFileSearch("");
                  }}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      setSelectedFolder(doc);
                      setFileSearch("");
                    }
                  }}
                  role="button"
                  tabIndex={0}
                  className="group cursor-pointer rounded-2xl border border-[#E5EBEB] bg-white p-4 transition hover:-translate-y-0.5 hover:border-[#B5E5E1] hover:shadow-lg hover:shadow-[#263238]/[0.04] sm:p-5"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#D9F3F0] text-[#087F80]">
                        <AcademicCapIcon className="h-5 w-5" />
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-[11px] font-semibold uppercase tracking-wide text-[#6B7280]">{doc.courseCode}</p>
                        <h2 className="mt-0.5 truncate font-['Quicksand',sans-serif] text-base font-bold text-[#263238]">
                          {doc.courseName}
                        </h2>
                      </div>
                    </div>
                    <StatusBadge status={doc.status} />
                  </div>
                  <div className="mt-4 flex flex-wrap gap-1.5">
                    {[doc.department, doc.examType, `Semester ${doc.semester}`].filter(Boolean).map((tag) => (
                      <span key={tag} className="rounded-lg bg-[#F3F7F7] px-2 py-1 text-[11px] font-medium text-[#596467]">
                        {tag}
                      </span>
                    ))}
                  </div>
                  <div className="mt-4 flex items-center justify-between border-t border-[#EEF1F1] pt-3 text-xs text-[#6B7280]">
                    <span className="flex min-w-0 items-center gap-1.5 truncate">
                      <FolderIcon className="h-4 w-4 shrink-0 text-[#16B8B0]" />
                      {doc.folderName || "Course folder"}
                    </span>
                    <span className="shrink-0 font-medium text-[#435053]">
                      {doc.fileCount ?? doc.files?.length ?? 0} PDFs
                    </span>
                  </div>
                  {userRole === "admin" && doc.uploaderName && (
                    <p className="mt-2 truncate text-[11px] text-[#8B9699]">Uploaded by {doc.uploaderName}</p>
                  )}
                  <div
                    className="mt-3 flex items-center justify-between gap-2"
                    onClick={(event) => event.stopPropagation()}
                  >
                    <span className="text-[11px] text-[#9AA5A8]">{formatDate(doc.updatedAt)}</span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        title="Edit course folder"
                        onClick={() => openEdit(doc)}
                        className="rounded-lg p-2 text-[#6B7280] transition hover:bg-[#EDF2F7] hover:text-[#087F80]"
                      >
                        <PencilSquareIcon className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        title={doc.status === "PUBLISHED" ? "Unpublish" : "Publish"}
                        onClick={() => handlePublish(doc, doc.status !== "PUBLISHED")}
                        className="rounded-lg px-2 py-1.5 text-[11px] font-semibold text-[#087F80] transition hover:bg-[#D9F3F0]"
                      >
                        {doc.status === "PUBLISHED" ? "Unpublish" : "Publish"}
                      </button>
                      <button
                        type="button"
                        title="Delete course folder"
                        onClick={() => handleDelete(doc)}
                        className="rounded-lg p-2 text-[#9B7777] transition hover:bg-[#FFF0F0] hover:text-[#DC4545]"
                      >
                        <TrashIcon className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-left text-sm">
                <thead>
                  <tr className="bg-[#F8FAFA] text-[11px] uppercase tracking-wide text-[#7C888B]">
                    <th className="px-5 py-3 font-semibold">Course folder</th>
                    <th className="px-4 py-3 font-semibold">Exam / term</th>
                    <th className="px-4 py-3 font-semibold">Documents</th>
                    <th className="px-4 py-3 font-semibold">Status</th>
                    <th className="px-4 py-3 font-semibold">Updated</th>
                    <th className="px-4 py-3 text-right font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF1F1]">
                  {visibleDocuments.map((doc) => (
                    <tr
                      key={doc.uuid}
                      onClick={() => {
                        setSelectedFolder(doc);
                        setFileSearch("");
                      }}
                      className="cursor-pointer transition hover:bg-[#F8FAFA]"
                    >
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-3">
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#D9F3F0] text-[#087F80]">
                            <AcademicCapIcon className="h-5 w-5" />
                          </div>
                          <div className="min-w-0">
                            <p className="truncate font-semibold text-[#263238]">{doc.courseName}</p>
                            <p className="mt-0.5 text-xs text-[#6B7280]">{doc.courseCode} · {doc.department}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-4 text-[#4B5659]">
                        <p>{doc.examType} · {doc.academicYear}</p>
                        <p className="mt-0.5 text-xs text-[#8B9699]">Semester {doc.semester} · {doc.batch}</p>
                      </td>
                      <td className="px-4 py-4 text-[#4B5659]">{doc.fileCount ?? doc.files?.length ?? 0} PDFs</td>
                      <td className="px-4 py-4"><StatusBadge status={doc.status} /></td>
                      <td className="px-4 py-4 text-xs text-[#6B7280]">{formatDate(doc.updatedAt)}</td>
                      <td className="px-4 py-4" onClick={(event) => event.stopPropagation()}>
                        <div className="flex justify-end gap-1">
                          <button
                            type="button"
                            title="Preview course folder"
                            onClick={() => setSelectedFolder(doc)}
                            className="rounded-lg p-2 text-[#6B7280] hover:bg-[#D9F3F0] hover:text-[#087F80]"
                          >
                            <EyeIcon className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            title="Edit course folder"
                            onClick={() => openEdit(doc)}
                            className="rounded-lg p-2 text-[#6B7280] hover:bg-[#EDF2F7] hover:text-[#087F80]"
                          >
                            <PencilSquareIcon className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handlePublish(doc, doc.status !== "PUBLISHED")}
                            className="rounded-lg px-2 py-1 text-xs font-medium text-[#087F80] hover:bg-[#D9F3F0]"
                          >
                            {doc.status === "PUBLISHED" ? "Unpublish" : "Publish"}
                          </button>
                          <button
                            type="button"
                            title="Delete course folder"
                            onClick={() => handleDelete(doc)}
                            className="rounded-lg p-2 text-[#9B7777] hover:bg-[#FFF0F0] hover:text-[#DC4545]"
                          >
                            <TrashIcon className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </main>

      {showForm && (
        <Modal
          onClose={() => setShowForm(false)}
          labelledBy="qpak-upload-title"
          className="max-w-2xl"
        >
          <div className="flex items-start justify-between border-b border-[#E5EBEB] px-5 py-4 sm:px-6">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#087F80]">
                {editing ? "Course repository" : "Add to repository"}
              </p>
              <h2 id="qpak-upload-title" className="mt-1 font-['Quicksand',sans-serif] text-xl font-bold text-[#263238]">
                {editing ? "Edit course folder" : uploadMode === "files" ? "Upload PDF files" : "Upload course folder"}
              </h2>
            </div>
            <button type="button" onClick={() => setShowForm(false)} aria-label="Close" className="rounded-lg p-2 text-[#6B7280] hover:bg-[#F3F7F7]">
              <XMarkIcon className="h-5 w-5" />
            </button>
          </div>
          {!editing && (
            <div className="flex gap-2 px-5 pt-4 sm:px-6">
              {[
                ["folder", "Folder upload", <FolderIcon className="h-4 w-4" />],
                ["files", "Select PDF files", <DocumentTextIcon className="h-4 w-4" />],
              ].map(([mode, label, icon]) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => {
                    setUploadMode(mode);
                    setFolderFiles([]);
                    setFolderInfo(null);
                  }}
                  className={`inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                    uploadMode === mode
                      ? "border-[#A9DFDB] bg-[#D9F3F0] text-[#087F80]"
                      : "border-[#E5EBEB] text-[#6B7280] hover:bg-[#F8FAFA]"
                  }`}
                >
                  {icon}
                  {label}
                </button>
              ))}
            </div>
          )}
          <form onSubmit={handleSubmit} className="min-h-0 space-y-4 overflow-y-auto px-5 py-4 sm:px-6 sm:py-5">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="text-xs font-semibold text-[#596467]">
                Department
                <input required value={form.department} onChange={(event) => setForm({ ...form, department: event.target.value })} className={fieldClass} placeholder="BCS" />
              </label>
              <label className="text-xs font-semibold text-[#596467]">
                Exam type
                <select value={form.examType} onChange={(event) => setForm({ ...form, examType: event.target.value })} className={fieldClass}>
                  <option value="CAT1">CAT1</option>
                  <option value="CAT2">CAT2</option>
                  <option value="SEM">SEM</option>
                </select>
              </label>
              <label className="text-xs font-semibold text-[#596467]">
                Course code
                <input required value={form.courseCode} onChange={(event) => setForm({ ...form, courseCode: event.target.value })} className={fieldClass} placeholder="24BCS101" />
              </label>
              <label className="text-xs font-semibold text-[#596467]">
                Course name
                <input required value={form.courseName} onChange={(event) => setForm({ ...form, courseName: event.target.value })} className={fieldClass} placeholder="Data Structures" />
              </label>
              <label className="text-xs font-semibold text-[#596467]">
                Academic year
                <input required value={form.academicYear} onChange={(event) => setForm({ ...form, academicYear: event.target.value })} className={fieldClass} placeholder="2026" />
              </label>
              <label className="text-xs font-semibold text-[#596467]">
                Semester
                <input required value={form.semester} onChange={(event) => setForm({ ...form, semester: event.target.value })} className={fieldClass} placeholder="5" />
              </label>
              <label className="text-xs font-semibold text-[#596467] sm:col-span-2">
                Batch
                <input required value={form.batch} onChange={(event) => setForm({ ...form, batch: event.target.value })} className={fieldClass} placeholder="2024-2028" />
              </label>
            </div>

            <div className="rounded-2xl border border-dashed border-[#A9DFDB] bg-[#F4FBFA] p-4">
              <div className="flex items-start gap-3">
                <div className="rounded-xl bg-white p-2 text-[#087F80] shadow-sm">
                  {uploadMode === "folder" ? <FolderIcon className="h-5 w-5" /> : <DocumentTextIcon className="h-5 w-5" />}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-[#263238]">
                    {uploadMode === "folder" ? "Choose a course folder" : "Choose PDF files"}
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-[#6B7280]">
                    {uploadMode === "folder"
                      ? "PDFs in the selected folder keep their relative paths. Non-PDF files are skipped."
                      : "Select one or more PDFs to create this course folder."}
                    {editing && " Selecting new files replaces the current folder contents."}
                  </p>
                </div>
              </div>
              <input
                key={uploadMode}
                type="file"
                accept=".pdf,application/pdf"
                {...(uploadMode === "folder" ? { webkitdirectory: "", directory: "" } : { multiple: true })}
                onChange={handleFolderPick}
                className="mt-4 block w-full cursor-pointer text-xs text-[#596467] file:mr-3 file:rounded-lg file:border-0 file:bg-white file:px-3 file:py-2 file:text-xs file:font-semibold file:text-[#087F80] file:shadow-sm hover:file:bg-[#D9F3F0]"
              />
              {folderInfo && (
                <div className="mt-3 rounded-xl bg-white/80 p-3">
                  <p className="text-xs font-semibold text-[#263238]">
                    {folderInfo.folderName || `${folderInfo.pdfCount} PDF file(s) selected`}
                    <span className="ml-2 font-normal text-[#6B7280]">
                      · {folderInfo.pdfCount} PDF{folderInfo.pdfCount === 1 ? "" : "s"}
                    </span>
                  </p>
                  {folderFiles.length > 0 && (
                    <ul className="mt-2 max-h-24 space-y-1 overflow-y-auto text-[11px] text-[#6B7280]">
                      {folderFiles.slice(0, 12).map((file) => (
                        <li key={file.webkitRelativePath || file.name} className="truncate">
                          {file.webkitRelativePath || file.name}
                        </li>
                      ))}
                      {folderFiles.length > 12 && <li>+{folderFiles.length - 12} more</li>}
                    </ul>
                  )}
                </div>
              )}
              {editing?.folderName && !folderInfo && (
                <p className="mt-3 text-xs text-[#596467]">
                  Current folder: <span className="font-semibold">{editing.folderName}</span> ·{" "}
                  {editing.fileCount ?? editing.files?.length ?? 0} PDFs
                </p>
              )}
            </div>

            <label className="flex items-center gap-2 text-xs text-[#596467]">
              <input
                type="checkbox"
                checked={form.publish}
                onChange={(event) => setForm({ ...form, publish: event.target.checked })}
                className="h-4 w-4 rounded border-[#C6D0D2] accent-[#087F80]"
              />
              Publish immediately on the public repository
            </label>

            <div className="flex flex-col-reverse gap-2 border-t border-[#EEF1F1] pt-4 sm:flex-row sm:justify-end">
              <button type="button" onClick={() => setShowForm(false)} className="rounded-xl border border-[#E5EBEB] px-4 py-2.5 text-sm font-semibold text-[#596467] hover:bg-[#F8FAFA]">
                Cancel
              </button>
              <button type="submit" disabled={saving} className={buttonPrimary}>
                <ArrowUpTrayIcon className="h-4 w-4" />
                {saving ? "Saving..." : editing ? "Save changes" : "Upload to repository"}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {selectedFolder && (
        <Modal
          onClose={() => setSelectedFolder(null)}
          labelledBy="qpak-folder-title"
          className="max-w-5xl"
        >
          <div className="border-b border-[#E5EBEB] px-5 py-4 sm:px-7">
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 items-start gap-3">
                <div className="hidden h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#D9F3F0] text-[#087F80] sm:flex">
                  <AcademicCapIcon className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 id="qpak-folder-title" className="font-['Quicksand',sans-serif] text-lg font-bold text-[#263238] sm:text-xl">
                      {selectedFolder.courseName}
                    </h2>
                    <StatusBadge status={selectedFolder.status} />
                  </div>
                  <p className="mt-1 text-xs text-[#6B7280]">
                    {selectedFolder.courseCode} · {selectedFolder.department} · {selectedFolder.examType} · Year {selectedFolder.academicYear} · Semester {selectedFolder.semester}
                  </p>
                  <p className="mt-1 text-xs text-[#8B9699]">
                    {selectedFolder.folderName || "Course folder"} · {selectedFolder.fileCount ?? selectedFolder.files?.length ?? 0} PDF documents
                  </p>
                </div>
              </div>
              <button type="button" onClick={() => setSelectedFolder(null)} aria-label="Close folder preview" className="shrink-0 rounded-lg p-2 text-[#6B7280] hover:bg-[#F3F7F7]">
                <XMarkIcon className="h-5 w-5" />
              </button>
            </div>
            <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center">
              <label className="relative min-w-0 flex-1">
                <MagnifyingGlassIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8B9699]" />
                <input
                  type="search"
                  value={fileSearch}
                  onChange={(event) => setFileSearch(event.target.value)}
                  placeholder="Search documents in this folder..."
                  className="w-full rounded-xl border border-[#E5EBEB] bg-[#FBFCFC] py-2.5 pl-9 pr-3 text-sm outline-none focus:border-[#16B8B0]"
                />
              </label>
              <div className="flex items-center justify-between gap-2">
                <div className="flex rounded-xl border border-[#E5EBEB] p-1">
                  <button type="button" onClick={() => setFileViewMode("grid")} aria-label="Document grid view" className={`rounded-lg p-2 ${fileViewMode === "grid" ? "bg-[#D9F3F0] text-[#087F80]" : "text-[#6B7280]"}`}>
                    <Squares2X2Icon className="h-4 w-4" />
                  </button>
                  <button type="button" onClick={() => setFileViewMode("list")} aria-label="Document list view" className={`rounded-lg p-2 ${fileViewMode === "list" ? "bg-[#D9F3F0] text-[#087F80]" : "text-[#6B7280]"}`}>
                    <ListBulletIcon className="h-4 w-4" />
                  </button>
                </div>
                <button type="button" onClick={() => openEdit(selectedFolder)} className="inline-flex items-center gap-1.5 rounded-xl border border-[#E5EBEB] px-3 py-2 text-xs font-semibold text-[#4B5659] hover:bg-[#F5F8F8]">
                  <PencilSquareIcon className="h-4 w-4" />
                  Edit folder
                </button>
              </div>
            </div>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto bg-[#F8FAFA] p-4 sm:p-6">
            {visibleFiles.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[#D7E0E0] bg-white px-6 py-14 text-center">
                <DocumentTextIcon className="mx-auto h-9 w-9 text-[#9AA5A8]" />
                <p className="mt-3 text-sm font-semibold text-[#4B5659]">
                  {(selectedFolder.files || []).length ? "No documents match your search" : "No documents in this folder"}
                </p>
                <p className="mt-1 text-xs text-[#8B9699]">
                  {(selectedFolder.files || []).length ? "Try another document name." : "Edit the folder to add PDFs."}
                </p>
              </div>
            ) : fileViewMode === "grid" ? (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {visibleFiles.map((file) => (
                  <PdfThumbnail key={file.uuid} doc={selectedFolder} file={file} onOpen={() => openFile(selectedFolder, file)} />
                ))}
              </div>
            ) : (
              <div className="overflow-hidden rounded-2xl border border-[#E5EBEB] bg-white">
                {visibleFiles.map((file, index) => (
                  <div key={file.uuid} className={`flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center ${index ? "border-t border-[#EEF1F1]" : ""}`}>
                    <button type="button" onClick={() => openFile(selectedFolder, file)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FFF0F0] text-[#DC4545]">
                        <DocumentTextIcon className="h-5 w-5" />
                      </div>
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-semibold text-[#263238]">{file.originalName}</span>
                        <span className="mt-0.5 block truncate text-xs text-[#8B9699]">{file.relativePath || "PDF document"}</span>
                      </span>
                    </button>
                    <div className="flex items-center justify-between gap-3 sm:justify-end">
                      <span className="text-xs text-[#8B9699]">{formatFileSize(file.fileSize)}</span>
                      <button type="button" onClick={() => openFile(selectedFolder, file)} className="rounded-lg px-3 py-1.5 text-xs font-semibold text-[#087F80] hover:bg-[#D9F3F0]">
                        Preview
                      </button>
                      <a href={fileUrl(selectedFolder.uuid, file.uuid, true)} className="rounded-lg p-2 text-[#6B7280] hover:bg-[#EDF2F7]" title="Download PDF">
                        <ArrowDownTrayIcon className="h-4 w-4" />
                      </a>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
          <div className="flex items-center justify-between border-t border-[#E5EBEB] bg-white px-5 py-3 text-xs text-[#8B9699] sm:px-7">
            <span>{visibleFiles.length} of {(selectedFolder.files || []).length} documents</span>
            <button type="button" onClick={() => setSelectedFolder(null)} className="rounded-lg px-3 py-1.5 font-semibold text-[#596467] hover:bg-[#F3F7F7]">
              Done
            </button>
          </div>
        </Modal>
      )}

      {selectedFile && (
        <Modal
          onClose={() => setSelectedFile(null)}
          labelledBy="qpak-document-title"
          className="h-[94vh] max-w-6xl"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5EBEB] px-4 py-3 sm:px-6">
            <div className="flex min-w-0 items-center gap-3">
              <div className="hidden rounded-xl bg-[#FFF0F0] p-2 text-[#DC4545] sm:block">
                <DocumentTextIcon className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <h2 id="qpak-document-title" className="truncate text-sm font-bold text-[#263238] sm:text-base">
                  {selectedFile.file.originalName}
                </h2>
                <p className="mt-0.5 truncate text-xs text-[#6B7280]">
                  {selectedFile.doc.courseCode} · {selectedFile.doc.courseName}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => changePdfPage(Math.max(1, pdfPage - 1))}
                disabled={pdfPage <= 1}
                aria-label="Previous page"
                className="rounded-lg border border-[#E5EBEB] p-2 text-[#596467] hover:bg-[#F5F8F8] disabled:opacity-40"
              >
                <ChevronLeftIcon className="h-4 w-4" />
              </button>
              <label className="flex items-center gap-1.5 text-xs text-[#6B7280]">
                Page
                <input
                  type="number"
                  min="1"
                  value={pdfPage}
                  onChange={(event) => changePdfPage(event.target.value)}
                  aria-label="PDF page number"
                  className="w-14 rounded-lg border border-[#E5EBEB] px-2 py-1.5 text-center text-xs text-[#263238] outline-none focus:border-[#16B8B0]"
                />
              </label>
              <button
                type="button"
                onClick={() => changePdfPage(pdfPage + 1)}
                aria-label="Next page"
                className="rounded-lg border border-[#E5EBEB] p-2 text-[#596467] hover:bg-[#F5F8F8]"
              >
                <ChevronRightIcon className="h-4 w-4" />
              </button>
              <a
                href={fileUrl(selectedFile.doc.uuid, selectedFile.file.uuid, true)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#087F80] px-3 py-2 text-xs font-semibold text-white hover:bg-[#06696A]"
              >
                <ArrowDownTrayIcon className="h-4 w-4" />
                <span className="hidden sm:inline">Download</span>
              </a>
              <button type="button" onClick={() => setSelectedFile(null)} aria-label="Close document preview" className="rounded-lg p-2 text-[#6B7280] hover:bg-[#F3F7F7]">
                <XMarkIcon className="h-5 w-5" />
              </button>
            </div>
          </div>
          <div className="min-h-0 flex-1 bg-[#EDF2F7]">
            <iframe
              key={`${selectedFile.doc.uuid}-${selectedFile.file.uuid}-${pdfPage}`}
              title={`PDF preview: ${selectedFile.file.originalName}`}
              src={`${fileUrl(selectedFile.doc.uuid, selectedFile.file.uuid)}#page=${pdfPage}&toolbar=1&navpanes=0&view=FitH`}
              className="h-full w-full border-0"
            />
          </div>
          <div className="border-t border-[#E5EBEB] bg-white px-4 py-2 text-center text-[11px] text-[#8B9699]">
            Use the page controls above or the built-in PDF viewer controls to navigate.
          </div>
        </Modal>
      )}
    </div>
  );
}
