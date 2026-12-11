import React, { useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import {
  ArrowLeft,
  ArrowUpRight,
  Award,
  CheckCircle2,
  ChevronRight,
  Clock,
  Code2,
  Eye,
  FileText,
  Flame,
  Layers,
  Sparkles,
  Target,
  Users,
} from "lucide-react";
import GlobalLoader from "../GlobalLoader";
import { type CompanyCardData, CompanyCircleIllustration } from "./CompanyCircleIllustration";

interface CompanyPracticeViewProps {
  selectedCompany: string;
  companiesList: CompanyCardData[];
  questions: any[];
  testSeriesList: any[];
  solvedCodingProblems: Set<string>;
  takenTests: Set<string>;
  selectedTestSeries: string | null;
  setSelectedTestSeries: (val: string | null) => void;
  modulesExpanded: boolean;
  setModulesExpanded: (val: boolean) => void;
  mcqModulesExpanded: boolean;
  setMcqModulesExpanded: (val: boolean) => void;
  isLoading: boolean;
  loadingMore: boolean;
  hasMore: boolean;
  onLoadMore: () => void;
}

export default function CompanyPracticeView({
  selectedCompany,
  companiesList,
  questions,
  testSeriesList,
  solvedCodingProblems,
  takenTests,
  selectedTestSeries,
  setSelectedTestSeries,
  modulesExpanded,
  setModulesExpanded,
  mcqModulesExpanded,
  setMcqModulesExpanded,
  isLoading,
  loadingMore,
  hasMore,
  onLoadMore,
}: CompanyPracticeViewProps) {
  const loadMoreProblemsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!hasMore || loadingMore || !modulesExpanded) return;
    const node = loadMoreProblemsRef.current;
    if (!node) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) {
          onLoadMore();
        }
      },
      { threshold: 0.1 }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [hasMore, loadingMore, modulesExpanded, onLoadMore]);

  if (isLoading && questions.length === 0) {
    return <GlobalLoader inline />;
  }

  const codingQuestions = questions.filter((q) => q.questionType === "CODING" || q.type === "CODING");
  const solvedCodingCount = codingQuestions.filter((q) => solvedCodingProblems.has(String(q.id || q._id))).length;
  const takenMcqCount = testSeriesList.filter((ts) => takenTests.has(String(ts.name))).length;
  const totalItems = codingQuestions.length + testSeriesList.length;
  const totalCompleted = solvedCodingCount + takenMcqCount;
  const readinessPct = totalItems > 0 ? Math.round((totalCompleted / totalItems) * 100) : 0;
  const currentCompanyObj = companiesList.find((c) => c.name.toLowerCase() === selectedCompany?.toLowerCase());

  return (
    <div className="space-y-6">
      {/* Enterprise Company Hero Banner */}
      <div className="relative rounded-3xl overflow-hidden bg-gradient-to-br from-[#0a101f] via-[#101b33] to-[#0a1329] p-6 sm:p-8 lg:p-10 border border-slate-700/60 shadow-2xl text-white">
        <div className="absolute top-0 right-1/4 w-96 h-96 bg-sky-500/10 rounded-full blur-3xl pointer-events-none"></div>
        <div className="absolute bottom-0 left-0 w-80 h-80 bg-indigo-500/10 rounded-full blur-3xl pointer-events-none"></div>

        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-8">
          <div className="space-y-6 max-w-2xl">
            <div className="inline-flex items-center gap-2 text-[11px] sm:text-xs font-bold text-sky-300 uppercase tracking-widest border border-sky-400/30 rounded-full px-4 py-1.5 bg-sky-500/10 backdrop-blur-md">
              <Sparkles className="w-3.5 h-3.5 text-sky-400" />
              <span>INTERVIEW PREPARATION</span>
              <span className="text-white/30">•</span>
              <span>{selectedCompany.toUpperCase()} RECRUITMENT TRACK</span>
            </div>

            <div className="flex items-center gap-4 sm:gap-6">
              <div className="w-16 h-16 sm:w-20 sm:h-20 bg-white rounded-2xl p-2.5 sm:p-3 shadow-xl flex items-center justify-center shrink-0 border border-white/20">
                {currentCompanyObj?.logoUrl ? (
                  <img
                    src={currentCompanyObj.logoUrl}
                    alt={`${selectedCompany} logo`}
                    loading="lazy"
                    className="w-full h-full object-contain"
                    onError={(e) => {
                      (e.target as HTMLElement).style.display = "none";
                    }}
                  />
                ) : (
                  <CompanyCircleIllustration iconType={currentCompanyObj?.iconType || "default"} name={selectedCompany} />
                )}
              </div>

              <div>
                <h1 className="text-3xl sm:text-4xl lg:text-5xl font-black tracking-tight text-white flex flex-wrap items-baseline gap-2">
                  <span>{selectedCompany}</span>
                  <span className="text-2xl sm:text-3xl lg:text-4xl font-extrabold text-transparent bg-clip-text bg-gradient-to-r from-sky-300 via-blue-200 to-indigo-200">
                    Interview Preparation
                  </span>
                </h1>
                <p className="text-slate-300 text-xs sm:text-sm font-medium mt-1.5 leading-relaxed">
                  Master online assessments and technical rounds with curated coding challenges and diagnostic MCQs for {selectedCompany}.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-white/5 border border-white/10 text-slate-200 text-xs sm:text-sm font-semibold backdrop-blur-sm hover:bg-white/10 transition-colors">
                <Code2 className="w-4 h-4 text-emerald-400" />
                <span>Company-Specific Preparation</span>
              </div>
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-white/5 border border-white/10 text-slate-200 text-xs sm:text-sm font-semibold backdrop-blur-sm hover:bg-white/10 transition-colors">
                <Flame className="w-4 h-4 text-amber-400" />
                <span>Expert-Led Content</span>
              </div>
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-white/5 border border-white/10 text-slate-200 text-xs sm:text-sm font-semibold backdrop-blur-sm hover:bg-white/10 transition-colors">
                <Award className="w-4 h-4 text-sky-400" />
                <span>Real Interview Experience</span>
              </div>
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-white/5 border border-white/10 text-slate-200 text-xs sm:text-sm font-semibold backdrop-blur-sm hover:bg-white/10 transition-colors">
                <Users className="w-4 h-4 text-indigo-400" />
                <span>Career Success</span>
              </div>
            </div>
          </div>

          <div className="w-full lg:w-84 bg-white/10 dark:bg-slate-900/60 backdrop-blur-xl rounded-2xl p-5 sm:p-6 border border-white/15 shadow-2xl relative shrink-0">
            <div className="flex items-center justify-between pb-3 border-b border-white/10">
              <div className="flex items-center gap-2 text-xs font-bold text-sky-300">
                <Target className="w-4 h-4" />
                <span>READINESS MATRIX</span>
              </div>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                {readinessPct === 100 ? "Ready!" : "In Progress"}
              </span>
            </div>

            <div className="py-4 space-y-3">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-300">
                <span>Overall Track Completion</span>
                <span className="font-bold text-white">{readinessPct}%</span>
              </div>
              <div className="w-full bg-white/10 h-2 rounded-full overflow-hidden">
                <div
                  className="bg-gradient-to-r from-emerald-400 via-teal-400 to-sky-400 h-full rounded-full transition-all duration-500"
                  style={{ width: `${readinessPct}%` }}
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5 pt-2">
                <div className="bg-white/5 rounded-xl p-3 border border-white/10">
                  <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Coding Solved</div>
                  <div className="text-base sm:text-lg font-black text-white mt-1">
                    <span className="text-emerald-400">{solvedCodingCount}</span>
                    <span className="text-slate-400 text-xs font-normal"> / {codingQuestions.length}</span>
                  </div>
                </div>
                <div className="bg-white/5 rounded-xl p-3 border border-white/10">
                  <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">MCQ Completed</div>
                  <div className="text-base sm:text-lg font-black text-white mt-1">
                    <span className="text-sky-400">{takenMcqCount}</span>
                    <span className="text-slate-400 text-xs font-normal"> / {testSeriesList.length}</span>
                  </div>
                </div>
              </div>
            </div>

            <div className="pt-3 border-t border-white/10 flex items-center justify-between text-[11px] font-medium text-slate-300">
              <span className="flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-amber-400" />
                <span>Practice. Prepare. Succeed.</span>
              </span>
              <span className="text-sky-300 font-bold">2 Assessment Rounds</span>
            </div>
          </div>
        </div>
      </div>

      {/* Main Content Area */}
      <div className="w-full">
        {!selectedTestSeries ? (
          <div className="bg-surface dark:bg-[#121826] rounded-2xl border border-border dark:border-border/80 shadow-sm overflow-hidden">
            <div className="p-5 sm:p-6 border-b border-border/80 dark:border-border/60 flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-background/50 dark:bg-slate-900/40">
              <div className="flex items-center space-x-3 text-text-primary dark:text-white">
                <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center font-bold">
                  <Layers className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-xl font-bold">Course Content</h2>
                  <p className="text-xs text-text-muted mt-0.5">
                    Step-by-step assessment rounds aligned with {selectedCompany}&apos;s hiring format.
                  </p>
                </div>
              </div>

              <div className="flex items-center space-x-2.5 flex-wrap">
                <span className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-lg bg-surface dark:bg-slate-800 border border-border text-text-primary dark:text-slate-200 text-xs sm:text-sm font-bold shadow-xs">
                  <Layers className="w-4 h-4 text-primary" />
                  <span>2 Sections</span>
                </span>
                <span className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 text-xs sm:text-sm font-bold shadow-xs">
                  <Code2 className="w-4 h-4" />
                  <span>{codingQuestions.length} Problems</span>
                </span>
                <span className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-lg bg-indigo-500/10 border border-indigo-500/20 text-indigo-600 dark:text-indigo-400 text-xs sm:text-sm font-bold shadow-xs">
                  <FileText className="w-4 h-4" />
                  <span>{testSeriesList.length} Lessons</span>
                </span>
              </div>
            </div>

            <div className="p-4 sm:p-6 space-y-4">
              {/* 1. CODING ASSESSMENT ACCORDION */}
              <div className="rounded-xl border border-border dark:border-border/70 overflow-hidden bg-background dark:bg-slate-900/30 transition-all">
                <button
                  onClick={() => setModulesExpanded(!modulesExpanded)}
                  className={`w-full p-4 sm:p-5 flex items-center justify-between text-left transition-colors ${
                    modulesExpanded ? "bg-primary/5 dark:bg-primary/10 border-b border-border dark:border-border/60" : "hover:bg-slate-50 dark:hover:bg-slate-800/40"
                  }`}
                >
                  <div className="flex items-center space-x-3.5 min-w-0">
                    <ChevronRight className={`w-5 h-5 text-primary shrink-0 transition-transform duration-200 ${modulesExpanded ? "rotate-90" : ""}`} />
                    <div className="w-9 h-9 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center font-bold shrink-0">
                      <Code2 className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <span className="font-bold text-base sm:text-lg text-text-primary dark:text-white truncate block">
                        {selectedCompany} Coding Assessment
                      </span>
                      <span className="text-xs text-text-muted hidden sm:block">
                        Algorithmic challenges, Data Structures &amp; Problem Solving rounds
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center space-x-3 shrink-0">
                    <span className="px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 text-xs font-bold">
                      {solvedCodingCount} / {codingQuestions.length} Solved
                    </span>
                    <span className="px-3 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-text-muted text-xs font-bold hidden sm:block">
                      {codingQuestions.length} Problems
                    </span>
                  </div>
                </button>

                {modulesExpanded && (
                  <div className="divide-y divide-border/60 bg-surface/50 dark:bg-slate-900/10">
                    {codingQuestions.length === 0 ? (
                      <div className="p-8 text-center text-sm text-text-muted space-y-1">
                        <Code2 className="w-8 h-8 text-text-muted mx-auto opacity-50 mb-2" />
                        <p className="font-semibold text-text-primary dark:text-white">No coding problems available yet</p>
                        <p className="text-xs">Questions for {selectedCompany} will appear here once published.</p>
                      </div>
                    ) : (
                      <>
                        {codingQuestions.map((q, idx) => {
                          const isSolved = solvedCodingProblems.has(String(q.id || q._id));
                          const diff = (q.difficulty || "MEDIUM").toUpperCase();
                          const problemTargetId = q.slug || q.id || q._id;
                          const solvePath = window.location.pathname.startsWith("/dashboard")
                            ? `/dashboard/solve/${problemTargetId}`
                            : `/solve/${problemTargetId}`;

                          const handleCacheProblem = () => {
                            try {
                              sessionStorage.setItem(
                                "current_problem",
                                JSON.stringify({
                                  ...q,
                                  id: problemTargetId,
                                  _id: q._id || problemTargetId,
                                })
                              );
                            } catch (err) {
                              console.warn("Could not cache problem to sessionStorage", err);
                            }
                          };

                          return (
                            <div
                              key={q.id || q._id || idx}
                              className={`p-4 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-background/80 dark:hover:bg-slate-800/40 transition-colors ${
                                isSolved ? "bg-emerald-50/20 dark:bg-emerald-950/10" : ""
                              }`}
                            >
                              <div className="flex items-center space-x-3.5 min-w-0 flex-1">
                                <span className="w-6 text-center text-xs font-bold text-text-muted shrink-0">
                                  {idx + 1}.
                                </span>
                                <div className="w-7 h-7 rounded-md bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center font-bold text-xs shrink-0">
                                  <Code2 className="w-3.5 h-3.5" />
                                </div>
                                <Link
                                  to={solvePath}
                                  onClick={handleCacheProblem}
                                  className={`font-bold text-sm sm:text-base truncate hover:text-primary transition-colors ${
                                    isSolved ? "text-text-primary dark:text-slate-300 opacity-90" : "text-text-primary dark:text-white"
                                  }`}
                                >
                                  {q.title || q.statement}
                                </Link>
                              </div>

                              <div className="flex items-center justify-between sm:justify-end space-x-4 w-full sm:w-auto shrink-0">
                                <span
                                  className={`px-2.5 py-0.5 rounded text-[11px] font-bold uppercase tracking-wider ${
                                    diff === "EASY"
                                      ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-400"
                                      : diff === "MEDIUM"
                                        ? "bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-400"
                                        : "bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-400"
                                  }`}
                                >
                                  {diff}
                                </span>

                                {isSolved ? (
                                  <div className="inline-flex items-center space-x-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-xs font-bold border border-emerald-500/20 shrink-0 cursor-default">
                                    <CheckCircle2 className="w-4 h-4" />
                                    <span>Solved</span>
                                  </div>
                                ) : (
                                  <Link
                                    to={solvePath}
                                    onClick={handleCacheProblem}
                                    className="inline-flex items-center space-x-1.5 px-4 py-1.5 rounded-xl bg-primary hover:bg-primary/90 text-white text-xs font-bold shadow-sm transition-all shrink-0 group cursor-pointer"
                                  >
                                    <Code2 className="w-3.5 h-3.5" />
                                    <span>Solve</span>
                                    <ArrowUpRight className="w-3 h-3 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
                                  </Link>
                                )}
                              </div>
                            </div>
                          );
                        })}
                        {hasMore && (
                          <div ref={loadMoreProblemsRef} className="p-4 text-center text-xs font-semibold text-text-muted">
                            {loadingMore ? "Loading more problems..." : "Scroll to load more"}
                          </div>
                        )}
                      </>
                    )}
                  </div>
                )}
              </div>

              {/* 2. MCQ ASSESSMENT ACCORDION */}
              <div className="rounded-xl border border-border dark:border-border/70 overflow-hidden bg-background dark:bg-slate-900/30 transition-all">
                <button
                  onClick={() => setMcqModulesExpanded(!mcqModulesExpanded)}
                  className={`w-full p-4 sm:p-5 flex items-center justify-between text-left transition-colors ${
                    mcqModulesExpanded ? "bg-primary/5 dark:bg-primary/10 border-b border-border dark:border-border/60" : "hover:bg-slate-50 dark:hover:bg-slate-800/40"
                  }`}
                >
                  <div className="flex items-center space-x-3.5 min-w-0">
                    <ChevronRight className={`w-5 h-5 text-primary shrink-0 transition-transform duration-200 ${mcqModulesExpanded ? "rotate-90" : ""}`} />
                    <div className="w-9 h-9 rounded-lg bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center font-bold shrink-0">
                      <FileText className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <span className="font-bold text-base sm:text-lg text-text-primary dark:text-white truncate block">
                        {selectedCompany} MCQ Assessment
                      </span>
                      <span className="text-xs text-text-muted hidden sm:block">
                        CS Fundamentals, Technical Aptitude &amp; Domain Knowledge rounds
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center space-x-3 shrink-0">
                    <span className="px-3 py-1 rounded-full bg-indigo-500/10 border border-indigo-500/20 text-indigo-600 dark:text-indigo-400 text-xs font-bold">
                      {takenMcqCount} / {testSeriesList.length} Taken
                    </span>
                    <span className="px-3 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-text-muted text-xs font-bold hidden sm:block">
                      {testSeriesList.length} Lessons
                    </span>
                  </div>
                </button>

                {mcqModulesExpanded && (
                  <div className="divide-y divide-border/60 bg-surface/50 dark:bg-slate-900/10">
                    {testSeriesList.length === 0 ? (
                      <div className="p-8 text-center text-sm text-text-muted space-y-1">
                        <FileText className="w-8 h-8 text-text-muted mx-auto opacity-50 mb-2" />
                        <p className="font-semibold text-text-primary dark:text-white">No MCQ assessments available yet</p>
                        <p className="text-xs">Practice test series for {selectedCompany} will appear here.</p>
                      </div>
                    ) : (
                      testSeriesList.map((ts, idx) => {
                        const qCount = questions.filter((q) => q.testSeriesTags?.some((t: any) => t.name === ts.name)).length;
                        const isTaken = takenTests.has(String(ts.name));

                        return (
                          <div
                            key={ts.name || idx}
                            className={`p-4 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-background/80 dark:hover:bg-slate-800/40 transition-colors ${
                              isTaken ? "bg-emerald-50/20 dark:bg-emerald-950/10" : ""
                            }`}
                          >
                            <div className="flex items-center space-x-3.5 min-w-0 flex-1">
                              <span className="w-6 text-center text-xs font-bold text-text-muted shrink-0">
                                {idx + 1}.
                              </span>
                              <div className="w-7 h-7 rounded-md bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center font-bold text-xs shrink-0">
                                <FileText className="w-3.5 h-3.5" />
                              </div>
                              <div className="min-w-0">
                                <span className="font-bold text-sm sm:text-base text-text-primary dark:text-white truncate block">
                                  {ts.name}
                                </span>
                                <span className="text-xs text-text-muted">Comprehensive MCQ Practice Set</span>
                              </div>
                            </div>

                            <div className="flex items-center justify-between sm:justify-end space-x-4 w-full sm:w-auto shrink-0">
                              <div className="inline-flex items-center space-x-1.5 text-text-muted text-xs font-semibold px-2.5 py-1 rounded-lg bg-surface dark:bg-slate-800 border border-border">
                                <FileText className="w-3.5 h-3.5 text-primary" />
                                <span>{qCount} Questions</span>
                              </div>

                              {isTaken ? (
                                <div className="inline-flex items-center space-x-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-xs font-bold border border-emerald-500/20 shrink-0 cursor-default">
                                  <CheckCircle2 className="w-4 h-4" />
                                  <span>Taken</span>
                                </div>
                              ) : (
                                <Link
                                  to={`/take-test/${encodeURIComponent(ts.name)}`}
                                  className="inline-flex items-center space-x-1.5 px-4 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-sm transition-all shrink-0 group"
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                  <span>Take Test</span>
                                  <ArrowUpRight className="w-3 h-3 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
                                </Link>
                              )}
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        ) : (
          <div className="bg-white dark:bg-background rounded-2xl border border-border dark:border-border/80 shadow-sm overflow-hidden">
            <div className="p-4 sm:p-5 border-b border-border dark:border-border/50 flex items-center justify-between bg-slate-50/50 dark:bg-slate-900/40">
              <h2 className="text-xs sm:text-sm font-bold text-slate-500 dark:text-text-muted uppercase tracking-wider">
                Practice Problems
              </h2>
              <button
                onClick={() => setSelectedTestSeries(null)}
                className="flex items-center space-x-1.5 text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-900/20 hover:bg-blue-100 dark:hover:bg-blue-900/40 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back to Course Content</span>
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[700px]">
                <thead>
                  <tr className="bg-[#e6f2ff] dark:bg-slate-800/80 text-[#0066cc] dark:text-blue-300 text-[11px] sm:text-xs font-extrabold uppercase tracking-wide">
                    <th className="px-6 py-4">Name</th>
                    <th className="px-6 py-4 text-center">Difficulty</th>
                    <th className="px-6 py-4 text-center">Score</th>
                    <th className="px-6 py-4 text-center">Status</th>
                    <th className="px-6 py-4 text-center">Latest Submission</th>
                    <th className="px-6 py-4 text-center">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                  {(() => {
                    const tsQuestions = questions.filter((q) =>
                      q.testSeriesTags?.some((t: any) => t.name === selectedTestSeries)
                    );
                    if (tsQuestions.length === 0) {
                      return (
                        <tr>
                          <td colSpan={6} className="px-6 py-12 text-center text-text-muted">
                            No practice problems found in this set.
                          </td>
                        </tr>
                      );
                    }
                    return tsQuestions.map((q) => {
                      const isCoding = q.questionType === "CODING" || q.type === "CODING";
                      const isSolved = isCoding ? solvedCodingProblems.has(String(q._id || q.id)) : false;
                      const diff = (q.difficulty || "EASY").toUpperCase();

                      return (
                        <tr key={q._id || q.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors">
                          <td className="px-6 py-4 font-bold text-slate-800 dark:text-text-inverse truncate max-w-xs">
                            {q.title || q.statement}
                          </td>
                          <td className="px-6 py-4 text-center">
                            <span
                              className={`text-[10px] font-extrabold px-2.5 py-1 rounded uppercase ${
                                diff === "EASY"
                                  ? "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400"
                                  : diff === "MEDIUM"
                                    ? "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400"
                                    : "bg-rose-100 text-rose-700 dark:bg-rose-900/30 dark:text-rose-400"
                              }`}
                            >
                              {diff}
                            </span>
                          </td>
                          <td className="px-6 py-4 text-center font-bold text-slate-800 dark:text-text-inverse">0</td>
                          <td className="px-6 py-4 text-center">
                            {isSolved ? (
                              <span className="text-[10px] font-bold px-2 py-1 rounded bg-green-50 text-green-600 border border-green-200">
                                Solved
                              </span>
                            ) : (
                              <span className="text-[10px] font-bold px-2 py-1 rounded bg-rose-50 text-rose-500 border border-rose-200">
                                Unsolved
                              </span>
                            )}
                          </td>
                          <td className="px-6 py-4 text-center text-text-muted font-medium">-</td>
                          <td className="px-6 py-4 text-center">
                            {isCoding ? (
                              <Link
                                to={
                                  window.location.pathname.startsWith("/dashboard")
                                    ? `/dashboard/solve/${q.slug || q._id || q.id}`
                                    : `/solve/${q.slug || q._id || q.id}`
                                }
                                onClick={() => {
                                  try {
                                    const pId = q.slug || q.id || q._id;
                                    sessionStorage.setItem(
                                      "current_problem",
                                      JSON.stringify({
                                        ...q,
                                        id: pId,
                                        _id: q._id || pId,
                                      })
                                    );
                                  } catch (err) {
                                    console.warn("Could not cache current problem to sessionStorage", err);
                                  }
                                }}
                                className="inline-flex items-center justify-center bg-[#0066cc] hover:bg-blue-700 text-white text-xs font-bold px-5 py-2 rounded-lg transition-colors shadow-sm"
                              >
                                Solve
                              </Link>
                            ) : (
                              <Link
                                to={`/take-test/${encodeURIComponent(selectedTestSeries)}`}
                                className="inline-flex items-center justify-center bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold px-5 py-2 rounded-lg transition-colors shadow-sm"
                                title="Take Full Test"
                              >
                                Take Test
                              </Link>
                            )}
                          </td>
                        </tr>
                      );
                    });
                  })()}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
