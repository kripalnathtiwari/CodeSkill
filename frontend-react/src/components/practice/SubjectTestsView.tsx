import React, { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowLeft,
  BarChart2,
  BookOpen,
  Check,
  Clock,
  Download,
  FileText,
  HelpCircle,
  Play,
  RotateCcw,
  Search,
  Target,
  X,
} from "lucide-react";
import GlobalLoader from "../GlobalLoader";

interface SubjectTestsViewProps {
  selectedSubject: string;
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  filteredTests: any[];
  subjectNoteUrl?: string;
  userEmail?: string;
  isLoading: boolean;
  onBack: () => void;
}

export default function SubjectTestsView({
  selectedSubject,
  searchQuery,
  setSearchQuery,
  filteredTests,
  subjectNoteUrl,
  userEmail,
  isLoading,
  onBack,
}: SubjectTestsViewProps) {
  const [visibleCount, setVisibleCount] = useState(9);
  const loadMoreRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setVisibleCount(9);
  }, [selectedSubject, searchQuery]);

  useEffect(() => {
    if (visibleCount >= filteredTests.length) return;
    const node = loadMoreRef.current;
    if (!node) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) {
          setVisibleCount((prev) => prev + 9);
        }
      },
      { threshold: 0.1 }
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [visibleCount, filteredTests.length]);

  if (isLoading && filteredTests.length === 0) {
    return <GlobalLoader inline />;
  }

  return (
    <div className="space-y-8 animate-in fade-in duration-300">
      {/* Back Navigation */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <button
          onClick={onBack}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-surface dark:bg-[#111827] border border-border text-sm font-bold text-text-primary dark:text-text-inverse hover:border-rose-500/40 hover:text-rose-500 transition-all shadow-sm"
        >
          <ArrowLeft className="w-4 h-4 text-rose-500" />
          <span>Back to Subjects</span>
        </button>
      </div>

      {/* Subject Tests Hero Header */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-surface via-surface to-rose-500/5 dark:from-[#111827] dark:via-[#111827] dark:to-rose-500/10 border border-border p-6 sm:p-8 md:p-10 shadow-sm">
        <div className="absolute -right-12 -top-12 w-56 h-56 bg-rose-500/10 rounded-full blur-3xl pointer-events-none"></div>

        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-3 max-w-xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-rose-500/10 border border-rose-500/20 text-rose-500 text-xs font-bold">
              <Target className="w-3.5 h-3.5" />
              <span>Subject Assessment Arena</span>
            </div>
            <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-text-primary dark:text-text-inverse flex items-center gap-3">
              <span>{selectedSubject} Tests</span>
            </h1>
            <p className="text-sm sm:text-base text-text-muted leading-relaxed">
              Select a specific test under {selectedSubject} to begin your targeted practice. Monitor accuracy and review detailed solutions.
            </p>

            {/* Quick Subject Tags */}
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <span className="px-3 py-1 rounded-xl bg-background dark:bg-slate-900 border border-border text-xs font-bold text-text-secondary dark:text-text-muted">
                {filteredTests.length} {filteredTests.length === 1 ? "Test" : "Tests"} Available
              </span>
              <span className="px-3 py-1 rounded-xl bg-background dark:bg-slate-900 border border-border text-xs font-bold text-text-secondary dark:text-text-muted">
                30 Mins Standard Duration
              </span>
              <span className="px-3 py-1 rounded-xl bg-background dark:bg-slate-900 border border-border text-xs font-bold text-text-secondary dark:text-text-muted">
                Instant Score &amp; Solutions
              </span>
            </div>
          </div>

          {/* Search Bar for Tests */}
          <div className="relative w-full md:w-80 shrink-0">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-text-muted" />
            <input
              type="text"
              placeholder={`Search ${selectedSubject} tests...`}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-background dark:bg-[#0B0F19] border border-border rounded-xl pl-11 pr-10 py-3 text-sm text-text-primary dark:text-text-inverse focus:outline-none focus:border-rose-500 transition-all shadow-inner"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery("")}
                className="absolute right-3.5 top-1/2 -translate-y-1/2 text-text-muted hover:text-text-primary"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Subject Notes Section (If Uploaded) */}
      {subjectNoteUrl && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-bold text-text-primary dark:text-text-inverse flex items-center gap-2">
              <BookOpen className="w-5 h-5 text-rose-500" />
              <span>Comprehensive Subject Notes</span>
            </h2>
            <span className="text-xs font-bold text-emerald-500 bg-emerald-500/10 border border-emerald-500/20 px-2.5 py-0.5 rounded-full">
              Verified PDF
            </span>
          </div>

          <div className="bg-surface dark:bg-[#111827] border border-border p-6 rounded-3xl flex flex-col sm:flex-row items-center justify-between gap-6 shadow-sm hover:shadow-md transition-all">
            <div className="flex items-center gap-4 text-left w-full sm:w-auto">
              <div className="w-14 h-14 bg-gradient-to-br from-rose-500/20 to-red-500/10 text-rose-500 border border-rose-500/30 rounded-2xl flex items-center justify-center shrink-0 shadow-sm">
                <FileText className="w-7 h-7" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-text-primary dark:text-text-inverse">
                  {selectedSubject} Notes &amp; Revision Guide.pdf
                </h3>
                <p className="text-xs sm:text-sm text-text-muted mt-0.5">
                  Download or preview comprehensive revision notes, core theory, and quick reference cheatsheets for {selectedSubject}.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3 w-full sm:w-auto shrink-0">
              <button
                onClick={() => window.open(subjectNoteUrl, "_blank")}
                className="flex-1 sm:flex-none px-5 py-2.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-text-primary dark:text-text-inverse rounded-xl font-bold text-xs transition-colors border border-border shadow-sm"
              >
                View in Browser
              </button>
              <a
                href={subjectNoteUrl}
                download={`${selectedSubject}_Notes.pdf`}
                className="flex-1 sm:flex-none px-5 py-2.5 bg-rose-500 hover:bg-rose-600 text-white rounded-xl font-bold text-xs transition-all flex items-center justify-center gap-2 shadow-sm hover:shadow-[0_0_15px_rgba(244,63,94,0.3)]"
              >
                <Download className="w-4 h-4" /> Download PDF
              </a>
            </div>
          </div>
        </div>
      )}

      {/* Tests Grid */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-bold text-text-primary dark:text-text-inverse flex items-center gap-2">
            <BarChart2 className="w-5 h-5 text-rose-500" />
            <span>Available Mock Tests</span>
          </h2>
          <span className="text-xs font-semibold text-text-muted">
            {filteredTests.length} tests found
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredTests.length === 0 ? (
            <div className="col-span-full flex flex-col items-center justify-center py-20 text-center bg-surface dark:bg-[#111827] rounded-3xl border border-border p-8">
              <div className="w-16 h-16 bg-background dark:bg-slate-900 rounded-2xl flex items-center justify-center mb-4 border border-border shadow-sm">
                <Target className="w-8 h-8 text-text-muted" />
              </div>
              <h3 className="text-xl font-bold text-text-primary dark:text-text-inverse mb-1">
                No tests found
              </h3>
              <p className="text-sm text-text-muted max-w-md">
                {searchQuery
                  ? `No tests match "${searchQuery}". Clear your search to see all tests.`
                  : `No practice tests are currently available for ${selectedSubject}.`}
              </p>
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery("")}
                  className="mt-4 px-4 py-2 bg-rose-500 text-white rounded-xl text-xs font-bold hover:bg-rose-600 transition-colors"
                >
                  Reset Search Filter
                </button>
              )}
            </div>
          ) : (
            <>
              {filteredTests.slice(0, visibleCount).map((test, index) => {
                const storageKey = `testResult_${userEmail || "guest"}_${test.id}`;
                const savedResultRaw = localStorage.getItem(storageKey);
                let savedResult: any = null;
                if (savedResultRaw) {
                  try {
                    savedResult = JSON.parse(savedResultRaw);
                  } catch (e) {}
                }
                const hasTaken = savedResult !== null;
                const questionCount = test.questions?.length || 20;

                return (
                  <div
                    key={test.id}
                    className="group bg-surface dark:bg-[#111827] rounded-3xl border border-border hover:border-rose-500/50 dark:hover:border-rose-500/50 shadow-sm hover:shadow-xl transition-all duration-300 flex flex-col justify-between overflow-hidden relative"
                  >
                    <div className={`h-1 w-full ${hasTaken ? "bg-emerald-500" : "bg-gradient-to-r from-rose-500 to-red-500"}`}></div>

                    <div className="p-6 flex-1 flex flex-col justify-between space-y-5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="w-8 h-8 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-500 font-black text-xs flex items-center justify-center">
                            #{index + 1}
                          </span>
                          <span className="text-[11px] font-extrabold uppercase tracking-wider text-text-muted">
                            Mock Assessment
                          </span>
                        </div>

                        {hasTaken ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 text-xs font-bold">
                            <Check className="w-3.5 h-3.5" />
                            <span>{savedResult?.score !== undefined ? `Score: ${savedResult.score}` : "Completed"}</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-background dark:bg-slate-900 border border-border text-xs font-bold text-text-muted">
                            <Clock className="w-3 h-3 text-rose-500" />
                            <span>Ready</span>
                          </span>
                        )}
                      </div>

                      <div className="space-y-1.5">
                        <h3 className="text-xl font-bold text-text-primary dark:text-text-inverse group-hover:text-rose-500 transition-colors line-clamp-2">
                          {test.title}
                        </h3>
                        <p className="text-xs text-text-muted">
                          Targeted module test covering core {selectedSubject} syllabus.
                        </p>
                      </div>

                      <div className="grid grid-cols-2 gap-2.5 pt-3 border-t border-border/70">
                        <div className="flex items-center gap-2 text-xs font-semibold text-text-secondary dark:text-text-muted bg-background/60 dark:bg-slate-900/60 p-2 rounded-xl border border-border/50">
                          <Clock className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                          <span>{test.duration || "30 Mins"}</span>
                        </div>
                        <div className="flex items-center gap-2 text-xs font-semibold text-text-secondary dark:text-text-muted bg-background/60 dark:bg-slate-900/60 p-2 rounded-xl border border-border/50">
                          <HelpCircle className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                          <span>{questionCount} Questions</span>
                        </div>
                      </div>
                    </div>

                    <div className="px-6 py-4 bg-background/50 dark:bg-slate-900/50 border-t border-border flex items-center justify-between">
                      <span className="text-xs font-bold text-text-muted">
                        {hasTaken ? "Retake for higher score" : "Standard 70% passing"}
                      </span>

                      <Link
                        to={`/take-test/${test.id}`}
                        state={{ from: window.location.pathname + window.location.search }}
                        className={`px-4 py-2 rounded-xl font-bold text-xs text-white transition-all inline-flex items-center gap-1.5 shadow-sm ${
                          hasTaken
                            ? "bg-emerald-600 hover:bg-emerald-700 shadow-emerald-500/20"
                            : "bg-rose-500 hover:bg-rose-600 hover:shadow-[0_0_15px_rgba(244,63,94,0.35)]"
                        }`}
                      >
                        {hasTaken ? (
                          <>
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>Retake Test</span>
                          </>
                        ) : (
                          <>
                            <Play className="w-3.5 h-3.5 fill-current" />
                            <span>Take Test</span>
                          </>
                        )}
                      </Link>
                    </div>
                  </div>
                );
              })}
              {visibleCount < filteredTests.length && (
                <div
                  ref={loadMoreRef}
                  className="col-span-full py-6 text-center text-xs font-semibold text-text-muted animate-pulse"
                >
                  Loading more tests...
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
