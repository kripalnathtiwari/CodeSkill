import React, { useState, useEffect, useMemo, useRef, lazy, Suspense } from "react";
import { useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import axios from "axios";
import { getApiUrl } from "../utils/apiConfig";
import {
  Search, Target, BookOpen, CheckCircle2, FileText, Sparkles,
  Zap, Bookmark, Database, Code2, Terminal, Cpu, ArrowRight, X
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import GlobalLoader from "../components/GlobalLoader";

const SubjectTestsView = lazy(() => import("../components/practice/SubjectTestsView"));

/**
 * Returns specialized icon, gradient and tag for each subject
 */
const getSubjectTheme = (name: string) => {
  const lower = name.toLowerCase();
  if (lower.includes("dbms") || lower.includes("sql") || lower.includes("database")) {
    return {
      icon: Database,
      gradient: "from-blue-500 via-indigo-500 to-cyan-500",
      accentColor: "text-blue-500",
      bgSoft: "bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/20",
      badge: "Database Systems",
    };
  }
  if (lower.includes("dsa") || lower.includes("algorithm") || lower.includes("data structure")) {
    return {
      icon: Cpu,
      gradient: "from-purple-500 via-fuchsia-500 to-pink-500",
      accentColor: "text-purple-500",
      bgSoft: "bg-purple-500/10 text-purple-600 dark:text-purple-400 border-purple-500/20",
      badge: "Algorithms & DS",
    };
  }
  if (lower.includes("java")) {
    return {
      icon: Terminal,
      gradient: "from-amber-500 via-orange-500 to-red-500",
      accentColor: "text-amber-500",
      bgSoft: "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20",
      badge: "Object-Oriented",
    };
  }
  if (lower.includes("python")) {
    return {
      icon: Code2,
      gradient: "from-emerald-500 via-teal-500 to-cyan-500",
      accentColor: "text-emerald-500",
      bgSoft: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20",
      badge: "Scripting & AI",
    };
  }
  if (lower.includes("c++") || lower.includes("cpp") || lower.includes("c language")) {
    return {
      icon: Terminal,
      gradient: "from-sky-500 via-blue-600 to-indigo-600",
      accentColor: "text-sky-500",
      bgSoft: "bg-sky-500/10 text-sky-600 dark:text-sky-400 border-sky-500/20",
      badge: "Systems Programming",
    };
  }
  if (lower.includes("javascript") || lower.includes("js") || lower.includes("web") || lower.includes("react")) {
    return {
      icon: Zap,
      gradient: "from-yellow-400 via-amber-500 to-orange-500",
      accentColor: "text-amber-500",
      bgSoft: "bg-yellow-500/10 text-yellow-600 dark:text-yellow-400 border-yellow-500/20",
      badge: "Full Stack & Web",
    };
  }
  return {
    icon: BookOpen,
    gradient: "from-rose-500 via-pink-500 to-red-500",
    accentColor: "text-rose-500",
    bgSoft: "bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20",
    badge: "Core Subject",
  };
};

export default function OtherPractice() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const [searchQuery, setSearchQuery] = useState("");
  const [visibleCount, setVisibleCount] = useState(9);
  const loadMoreRef = useRef<HTMLDivElement>(null);
  const [questions, setQuestions] = useState<any[]>(() => {
    try {
      const data = localStorage.getItem("admin_other_practice_tests");
      return data ? JSON.parse(data) : [];
    } catch {
      return [];
    }
  });
  const [subjects, setSubjects] = useState<string[]>(() => {
    try {
      const data = localStorage.getItem("admin_subjects_data");
      return data ? JSON.parse(data) : [];
    } catch {
      return [];
    }
  });
  const [subjectNotes, setSubjectNotes] = useState<Record<string, string>>(() => {
    try {
      const data = localStorage.getItem("admin_subject_notes");
      return data ? JSON.parse(data) : {};
    } catch {
      return {};
    }
  });
  const [bookmarkedSubjects, setBookmarkedSubjects] = useState<Set<string>>(() => {
    try {
      const data = localStorage.getItem("user_bookmarked_subjects");
      return data ? new Set(JSON.parse(data)) : new Set();
    } catch {
      return new Set();
    }
  });

  // TanStack Query for tests (cached for 5 minutes)
  const { data: dbTests, isLoading: isTestsLoading } = useQuery({
    queryKey: ['otherPracticeTests'],
    staleTime: 5 * 60 * 1000,
    gcTime: 15 * 60 * 1000,
    refetchOnWindowFocus: false,
    queryFn: async () => {
      const res = await axios.get(getApiUrl("/api/v1/other-practice/tests"), { timeout: 8000 });
      return Array.isArray(res.data) ? res.data : [];
    },
  });

  // TanStack Query for subjects (cached for 5 minutes)
  const { data: dbSubjects, isLoading: isSubjectsLoading } = useQuery({
    queryKey: ['otherPracticeSubjects'],
    staleTime: 5 * 60 * 1000,
    gcTime: 15 * 60 * 1000,
    refetchOnWindowFocus: false,
    queryFn: async () => {
      const res = await axios.get(getApiUrl("/api/v1/other-practice/subjects"), { timeout: 8000 });
      return Array.isArray(res.data) ? res.data : [];
    },
  });

  const isLoading = isTestsLoading || isSubjectsLoading;

  // Sync state when fresh data arrives from database
  useEffect(() => {
    if (dbTests && Array.isArray(dbTests)) {
      setQuestions(dbTests);
      try {
        localStorage.setItem("admin_other_practice_tests", JSON.stringify(dbTests));
      } catch (e) {}
    }
  }, [dbTests]);

  useEffect(() => {
    if (dbSubjects && Array.isArray(dbSubjects)) {
      const names = dbSubjects.map((s: any) => s.name);
      const notes: Record<string, string> = {};
      dbSubjects.forEach((s: any) => {
        if (s.noteData) notes[s.name] = s.noteData;
      });
      setSubjects(names);
      setSubjectNotes(notes);
      try {
        localStorage.setItem("admin_subjects_data", JSON.stringify(names));
        localStorage.setItem("admin_subject_notes", JSON.stringify(notes));
      } catch (e) {}
    }
  }, [dbSubjects]);

  // View state synced with URL searchParams so browser back / moving back restores the exact subject
  const selectedSubject = searchParams.get("subject") || "";
  const activeView: "directory" | "topics" = selectedSubject ? "topics" : "directory";

  const toggleBookmark = (subj: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setBookmarkedSubjects(prev => {
      const next = new Set(prev);
      if (next.has(subj)) next.delete(subj);
      else next.add(subj);
      try {
        localStorage.setItem("user_bookmarked_subjects", JSON.stringify(Array.from(next)));
      } catch (err) {}
      return next;
    });
  };

  const handleBackToDirectory = () => {
    setSearchParams({});
    setSearchQuery("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleStartSubject = (subject: string) => {
    setSearchParams({ subject });
    setSearchQuery("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  // Filtered tests under selected subject (arranged naturally: Test 1, Test 2, Test 3...)
  const filteredTests = useMemo(() => {
    return questions
      .filter(t => 
        t.subject === selectedSubject &&
        t.title?.toLowerCase().includes(searchQuery.toLowerCase())
      )
      .sort((a: { title?: string; createdAt?: string }, b: { title?: string; createdAt?: string }) => {
        const titleA = String(a.title || "").trim().replace(/\s+/g, " ");
        const titleB = String(b.title || "").trim().replace(/\s+/g, " ");
        const titleCmp = titleA.localeCompare(titleB, undefined, {
          numeric: true,
          sensitivity: "base",
        });
        if (titleCmp !== 0) return titleCmp;
        const timeA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
        const timeB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
        return timeA - timeB;
      });
  }, [questions, selectedSubject, searchQuery]);

  // Filtered subjects in directory view
  const filteredSubjects = useMemo(() => {
    return subjects.filter(s => s.toLowerCase().includes(searchQuery.toLowerCase()));
  }, [subjects, searchQuery]);

  // Reset progressive lazy-load window when search changes or returning to directory
  useEffect(() => {
    setVisibleCount(9);
  }, [searchQuery, activeView]);

  // Progressive IntersectionObserver lazy loading for subjects grid
  useEffect(() => {
    if (activeView !== "directory" || visibleCount >= filteredSubjects.length) return;
    const target = loadMoreRef.current;
    if (!target) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setVisibleCount((prev) => Math.min(prev + 9, filteredSubjects.length));
        }
      },
      { rootMargin: "200px" }
    );

    observer.observe(target);
    return () => observer.disconnect();
  }, [activeView, visibleCount, filteredSubjects.length]);

  const visibleSubjects = useMemo(
    () => filteredSubjects.slice(0, visibleCount),
    [filteredSubjects, visibleCount]
  );

  // Helper to count tests per subject
  const getSubjectTestCount = (subName: string) => {
    return questions.filter(q => q.subject === subName).length;
  };

  return (
    <div className="flex-1 p-4 sm:p-6 md:p-8 lg:p-10 w-full space-y-6 sm:space-y-8 animate-in fade-in duration-500 max-w-7xl mx-auto">
      
      {/* ======================================================== */}
      {/* VIEW 1: SUBJECTS DIRECTORY (MAIN PAGE)                   */}
      {/* ======================================================== */}
      {activeView === "directory" ? (
        <>
          {/* Hero Header Section */}
          <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-surface via-surface to-rose-500/5 dark:from-[#111827] dark:via-[#111827] dark:to-rose-500/10 border border-border p-6 sm:p-8 md:p-10 shadow-sm">
            <div className="absolute -right-16 -top-16 w-64 h-64 bg-rose-500/10 rounded-full blur-3xl pointer-events-none"></div>
            <div className="absolute -left-16 -bottom-16 w-64 h-64 bg-primary/10 rounded-full blur-3xl pointer-events-none"></div>

            <div className="relative z-10 space-y-4">
              {/* Title & Description */}
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
                <div className="space-y-2 max-w-2xl">
                  <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-rose-500/10 border border-rose-500/20 text-rose-500 text-xs font-bold">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Targeted Practice Arena</span>
                  </div>
                  <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-text-primary dark:text-text-inverse">
                    More Practice
                  </h1>
                  <p className="text-sm sm:text-base text-text-muted leading-relaxed">
                    Choose your subject to practice timed mock tests, master core concepts, and download comprehensive chapter notes.
                  </p>
                </div>

                {/* Quick Stats Badges */}
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 shrink-0">
                  <div className="bg-background/80 dark:bg-background/40 backdrop-blur border border-border rounded-2xl p-3.5 text-center min-w-[100px]">
                    <div className="text-xl sm:text-2xl font-black text-rose-500">{subjects.length}</div>
                    <div className="text-[11px] font-bold text-text-muted uppercase tracking-wider mt-0.5">Subjects</div>
                  </div>
                  <div className="bg-background/80 dark:bg-background/40 backdrop-blur border border-border rounded-2xl p-3.5 text-center min-w-[100px]">
                    <div className="text-xl sm:text-2xl font-black text-primary">{questions.length}</div>
                    <div className="text-[11px] font-bold text-text-muted uppercase tracking-wider mt-0.5">Assessments</div>
                  </div>
                  <div className="col-span-2 sm:col-span-1 bg-background/80 dark:bg-background/40 backdrop-blur border border-border rounded-2xl p-3.5 text-center min-w-[100px]">
                    <div className="text-xl sm:text-2xl font-black text-emerald-500">{Object.keys(subjectNotes).length}</div>
                    <div className="text-[11px] font-bold text-text-muted uppercase tracking-wider mt-0.5">Study Guides</div>
                  </div>
                </div>
              </div>

              {/* Search Bar */}
              <div className="pt-2 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4">
                <div className="relative flex-1 max-w-md">
                  <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-text-muted" />
                  <input
                    type="text"
                    placeholder="Search subject (e.g. DBMS, Java, Python)..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full bg-background dark:bg-[#0B0F19] border border-border rounded-xl pl-10 pr-10 py-2.5 text-sm outline-none focus:border-rose-500 transition-all text-text-primary dark:text-text-inverse shadow-inner"
                  />
                  {searchQuery && (
                    <button
                      onClick={() => setSearchQuery("")}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-text-muted hover:text-text-primary p-0.5 rounded-full"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>

                <div className="text-xs font-semibold text-text-muted self-end sm:self-center">
                  Showing <span className="font-bold text-text-primary dark:text-text-inverse">{filteredSubjects.length}</span> of {subjects.length} subjects
                </div>
              </div>
            </div>
          </div>

          {/* Subjects Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {isLoading && subjects.length === 0 ? (
              <div className="col-span-full">
                <GlobalLoader inline />
              </div>
            ) : filteredSubjects.length === 0 ? (
              <div className="col-span-full py-16 text-center bg-surface dark:bg-[#111827] rounded-3xl border border-border p-8">
                <Target className="w-12 h-12 text-text-muted mx-auto mb-3 opacity-50" />
                <h3 className="text-lg font-bold text-text-primary dark:text-text-inverse">No subjects match your search</h3>
                <p className="text-sm text-text-muted mt-1">Try searching with a different keyword or reset filters.</p>
                <button
                  onClick={() => setSearchQuery("")}
                  className="mt-4 px-4 py-2 bg-rose-500 text-white rounded-xl text-xs font-bold hover:bg-rose-600 transition-colors"
                >
                  Clear Search
                </button>
              </div>
            ) : (
              visibleSubjects.map((subject) => {
                const theme = getSubjectTheme(subject);
                const SubjectIcon = theme.icon;
                const testCount = getSubjectTestCount(subject);
                const hasNotes = !!subjectNotes[subject];
                const isBookmarked = bookmarkedSubjects.has(subject);

                return (
                  <div
                    key={subject}
                    onClick={() => handleStartSubject(subject)}
                    className="group bg-surface dark:bg-[#111827] rounded-3xl border border-border hover:border-rose-500/50 dark:hover:border-rose-500/50 shadow-sm hover:shadow-xl transition-all duration-300 flex flex-col justify-between overflow-hidden cursor-pointer relative"
                  >
                    {/* Top Accent Gradient Bar */}
                    <div className={`h-1.5 w-full bg-gradient-to-r ${theme.gradient}`}></div>

                    {/* Card Content */}
                    <div className="p-6 flex-1 flex flex-col space-y-5">
                      
                      {/* Subject Header Row */}
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3.5">
                          <div className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 border ${theme.bgSoft} shadow-sm group-hover:scale-110 transition-transform`}>
                            <SubjectIcon className="w-6 h-6" />
                          </div>
                          <div>
                            <span className="text-[10px] font-black uppercase tracking-wider text-text-muted block">
                              {theme.badge}
                            </span>
                            <h2 className="text-xl font-bold text-text-primary dark:text-text-inverse group-hover:text-rose-500 transition-colors">
                              {subject}
                            </h2>
                          </div>
                        </div>

                        {/* Bookmark Button */}
                        <button
                          onClick={(e) => toggleBookmark(subject, e)}
                          title={isBookmarked ? "Remove bookmark" : "Bookmark subject"}
                          className={`p-2 rounded-xl border transition-colors ${
                            isBookmarked
                              ? "bg-rose-500/10 border-rose-500/30 text-rose-500"
                              : "bg-background dark:bg-slate-900 border-border text-text-muted hover:text-text-primary"
                          }`}
                        >
                          <Bookmark className={`w-4 h-4 ${isBookmarked ? "fill-rose-500" : ""}`} />
                        </button>
                      </div>

                      {/* Badges Row */}
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-background dark:bg-slate-900/80 border border-border text-xs font-bold text-text-secondary dark:text-text-muted">
                          <CheckCircle2 className="w-3.5 h-3.5 text-rose-500" />
                          <span>{testCount} {testCount === 1 ? 'Test' : 'Tests'} Available</span>
                        </span>
                        {hasNotes && (
                          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-xs font-bold text-emerald-600 dark:text-emerald-400">
                            <FileText className="w-3.5 h-3.5" />
                            <span>Notes PDF</span>
                          </span>
                        )}
                      </div>

                      {/* Preparation Highlights Checklist */}
                      <div className="space-y-2 pt-2 border-t border-border/60">
                        <div className="text-[10px] font-extrabold uppercase tracking-wider text-text-muted">
                          Module Highlights
                        </div>
                        <ul className="space-y-2 text-xs font-medium text-text-secondary dark:text-text-muted">
                          <li className="flex items-center gap-2">
                            <span className="w-1.5 h-1.5 rounded-full bg-rose-500"></span>
                            <span>{subject} Question Bank & MCQs</span>
                          </li>
                          <li className="flex items-center gap-2">
                            <span className="w-1.5 h-1.5 rounded-full bg-rose-500"></span>
                            <span>Timed Practice & Real-time Evaluation</span>
                          </li>
                          <li className="flex items-center gap-2">
                            <span className="w-1.5 h-1.5 rounded-full bg-rose-500"></span>
                            <span>{hasNotes ? "Downloadable Lecture Revision Guide" : "Topic-wise Mock Assessments"}</span>
                          </li>
                        </ul>
                      </div>

                    </div>

                    {/* Card Footer */}
                    <div className="px-6 py-4 bg-background/50 dark:bg-slate-900/50 border-t border-border flex items-center justify-between">
                      <span className="text-xs font-bold text-text-muted group-hover:text-rose-500 transition-colors">
                        Enter Practice Arena
                      </span>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleStartSubject(subject);
                        }}
                        className="px-4 py-2 rounded-xl bg-rose-500 hover:bg-rose-600 text-white font-bold text-xs inline-flex items-center gap-1.5 shadow-sm group-hover:shadow-[0_0_15px_rgba(244,63,94,0.35)] transition-all group-hover:translate-x-0.5"
                      >
                        <span>Start Practice</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Progressive lazy-load sentinel for subjects */}
          {visibleCount < filteredSubjects.length && (
            <div ref={loadMoreRef} className="py-6 flex items-center justify-center">
              <div className="inline-flex items-center gap-2.5 px-4 py-2 rounded-full bg-surface dark:bg-[#111827] border border-border text-xs font-semibold text-text-muted shadow-sm">
                <span className="w-3.5 h-3.5 border-2 border-rose-500 border-t-transparent rounded-full animate-spin"></span>
                <span>Loading more subjects...</span>
              </div>
            </div>
          )}
        </>
      ) : (
        <Suspense fallback={<GlobalLoader inline />}>
          <SubjectTestsView
            selectedSubject={selectedSubject}
            searchQuery={searchQuery}
            setSearchQuery={setSearchQuery}
            filteredTests={filteredTests}
            subjectNoteUrl={subjectNotes[selectedSubject]}
            userEmail={user?.email}
            isLoading={isTestsLoading}
            onBack={handleBackToDirectory}
          />
        </Suspense>
      )}

    </div>
  );
}
