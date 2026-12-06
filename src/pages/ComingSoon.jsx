import React from "react";
import { useNavigate } from "react-router-dom";
import {
  AcademicCapIcon,
  BuildingOffice2Icon,
  ClockIcon,
} from "@heroicons/react/24/outline";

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

export default ComingSoonCard;
