import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  AcademicCapIcon,
  BuildingOffice2Icon,
  ClockIcon,
  Bars3Icon,
  XMarkIcon,
  QuestionMarkCircleIcon,
} from "@heroicons/react/24/outline";
import { fetchCurrentUser, logout } from "../lib/api";

const DOME_BG = "https://admissions.kct.ac.in/images/dome-new.png";

function ComingSoonCard({ title = "Coming Soon", description }) {
  const navigate = useNavigate();

  return (
    <div className="max-w-md mx-auto">
      <div className="bg-white rounded-2xl shadow-[0_12px_40px_rgba(15,23,42,0.12)] border border-slate-100 px-6 sm:px-8 py-10 text-center">
        <div className="mx-auto w-16 h-16 bg-blue-50 rounded-full flex items-center justify-center mb-5">
          <ClockIcon className="w-8 h-8 text-blue-600" />
        </div>
        <h1 className="text-2xl font-bold text-[#0B1F4B] mb-2">{title}</h1>
        <p className="text-slate-500 mb-7">
          {description || "This section is temporarily unavailable. Please check back later."}
        </p>
        <button
          type="button"
          onClick={() => navigate("/login")}
          className="inline-flex items-center justify-center rounded-xl bg-[#0B1F4B] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#122a5c] transition-colors"
        >
          Back to Main Portal
        </button>
      </div>
    </div>
  );
}

export function FacultyComingSoon() {
  return (
    <div className="min-h-screen flex flex-col bg-slate-100 font-[Inter,system-ui,sans-serif]">
      <header className="relative z-10 bg-white/95 backdrop-blur border-b border-slate-200/80">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 py-3.5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="hidden sm:flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#0B1F4B] text-white">
              <BuildingOffice2Icon className="h-5 w-5" />
            </div>
            <div className="flex sm:hidden h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#0B1F4B] text-white">
              <AcademicCapIcon className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <p className="font-semibold text-[#0B1F4B] text-sm sm:text-base truncate">
                Faculty Attendance Portal
              </p>
              <p className="hidden sm:block text-xs text-slate-500">
                ClassAssign Exam Seating System
              </p>
            </div>
          </div>

          <div className="hidden md:block text-right max-w-md shrink">
            <p className="text-[11px] font-semibold text-slate-800 leading-snug tracking-wide">
              KUMARAGURU COLLEGE OF TECHNOLOGY (AUTONOMOUS)
            </p>
            <p className="text-[10px] italic text-slate-600 leading-snug mt-0.5">
              Accredited by NAAC with &apos;A++&apos; Grade
              <br />
              Approved by AICTE · Affiliated to Anna University, Chennai
            </p>
          </div>
        </div>
      </header>

      <main
        className="relative flex-1 flex items-center justify-center px-4 py-8 sm:py-12"
        style={{
          backgroundImage: `linear-gradient(rgba(248,250,252,0.55), rgba(248,250,252,0.72)), url('${DOME_BG}')`,
          backgroundSize: "cover",
          backgroundPosition: "center",
        }}
      >
        <ComingSoonCard
          title="Coming Soon"
          description="The Faculty Attendance login portal is temporarily unavailable."
        />
      </main>
    </div>
  );
}

export function FacultyDashboardComingSoon() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [sessionUser, setSessionUser] = useState(() => {
    try {
      return JSON.parse(sessionStorage.getItem("user") || "null") || {};
    } catch {
      return {};
    }
  });

  useEffect(() => {
    let cancelled = false;
    fetchCurrentUser().then((user) => {
      if (!cancelled && user) setSessionUser(user);
    }).catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const displayName = sessionUser.name || sessionUser.username || sessionUser.email?.split("@")[0] || "Faculty";
  const displayEmail = sessionUser.email || "";
  const displayDept = sessionUser.department || "Faculty";

  const handleLogout = () => {
    logout("/attendance/login");
  };

  const initials = displayName
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col font-[Inter,system-ui,sans-serif]">
      <header className="sticky top-0 z-30 bg-white border-b border-slate-200">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 py-3 flex items-center justify-between gap-3">
          <button
            type="button"
            className="sm:hidden p-2 -ml-1 rounded-lg text-[#0B1F4B] hover:bg-slate-100"
            onClick={() => setMenuOpen((value) => !value)}
            aria-label="Menu"
          >
            {menuOpen ? <XMarkIcon className="h-6 w-6" /> : <Bars3Icon className="h-6 w-6" />}
          </button>

          <p className="font-bold text-[#0B1F4B] text-sm sm:text-base tracking-tight flex-1 sm:flex-none text-center sm:text-left">
            Faculty Attendance Portal
          </p>

          <div className="hidden sm:flex items-center gap-3">
            <div className="text-right">
              <p className="text-sm font-semibold text-slate-800 leading-tight">{displayName}</p>
              {displayEmail && (
                <p className="text-xs text-slate-500 leading-tight">{displayEmail}</p>
              )}
            </div>
            <div
              className="h-10 w-10 rounded-full bg-[#0B1F4B] text-white flex items-center justify-center text-sm font-bold shrink-0"
              title={displayName}
            >
              {initials || "F"}
            </div>
            <button
              type="button"
              className="p-2 rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              aria-label="Help"
              title="Help"
            >
              <QuestionMarkCircleIcon className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="text-xs font-bold tracking-wide text-red-600 hover:text-red-700 px-2"
            >
              LOGOUT
            </button>
          </div>

          <div className="sm:hidden h-9 w-9 rounded-full bg-[#0B1F4B] text-white flex items-center justify-center text-xs font-bold shrink-0">
            {initials || "F"}
          </div>
        </div>

        {menuOpen && (
          <div className="sm:hidden border-t border-slate-100 bg-white px-4 py-3 space-y-3 shadow-sm">
            <div>
              <p className="text-sm font-semibold text-slate-800">{displayName}</p>
              {displayEmail && <p className="text-xs text-slate-500">{displayEmail}</p>}
              <p className="text-xs text-slate-400 mt-0.5">{displayDept}</p>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="w-full text-left text-sm font-bold text-red-600 py-2"
            >
              Logout
            </button>
          </div>
        )}
      </header>

      <main className="flex-1 mx-auto w-full max-w-6xl px-4 sm:px-6 py-5 sm:py-8">
        <section className="min-h-[430px] sm:min-h-[520px] flex items-center justify-center">
          <div className="w-full max-w-xl rounded-2xl border border-slate-200 bg-white px-6 py-12 sm:px-10 sm:py-14 text-center shadow-sm">
            <div className="mx-auto w-16 h-16 rounded-full bg-blue-50 flex items-center justify-center mb-5">
              <ClockIcon className="w-8 h-8 text-blue-600" />
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold text-[#0B1F4B]">
              Faculty Dashboard – Coming Soon
            </h1>
            <p className="mt-3 text-sm sm:text-base text-slate-500 max-w-md mx-auto">
              The Faculty Dashboard is temporarily unavailable while we prepare the next update.
            </p>
          </div>
        </section>
      </main>

      <footer className="mt-auto bg-[#0B1F4B] text-white">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 py-4 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
          <p className="font-bold tracking-wide">KCT</p>
          <p className="text-center text-white/80">
            © {new Date().getFullYear()} Kumaraguru College of Technology. All Rights Reserved.
          </p>
          <div className="hidden sm:flex gap-4 text-white/70 font-semibold tracking-wide uppercase">
            <span>Privacy Policy</span>
            <span>Terms of Service</span>
            <span>IT Support</span>
          </div>
        </div>
      </footer>
    </div>
  );
}

export default ComingSoonCard;
