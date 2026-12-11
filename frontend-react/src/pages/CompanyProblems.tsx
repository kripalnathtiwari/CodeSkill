import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  ArrowUpRight,
  Award,
  CheckCircle2,
  Home,
  Search,
} from "lucide-react";
import axios from "axios";
import { getApiUrl } from "../utils/apiConfig";
import { useAuth } from "../context/AuthContext";
import GlobalLoader from "../components/GlobalLoader";
import { type CompanyCardData, CompanyCircleIllustration } from "../components/company/CompanyCircleIllustration";

export type { CompanyCardData };

const CompanyPracticeView = lazy(() => import("../components/company/CompanyPracticeView"));

const CATEGORIES = ["All", "Product Based", "Service Based", "Fintech", "Startups"];

const DEFAULT_COMPANIES: CompanyCardData[] = [
  { name: "Microsoft", category: "Product Based", iconType: "microsoft" },
  { name: "PayPal", category: "Fintech", iconType: "paypal" },
  { name: "Zscaler", category: "Product Based", iconType: "zscaler" },
  { name: "JP Morgan Chase & Co.", category: "Fintech", iconType: "jpmorgan" },
  { name: "Google", category: "Product Based", iconType: "google" },
  { name: "Accolite", category: "Service Based", iconType: "accolite" },
  { name: "Amazon", category: "Product Based", iconType: "amazon" },
  { name: "Apple", category: "Product Based", iconType: "apple" },
  { name: "Meta", category: "Product Based", iconType: "meta" },
  { name: "Netflix", category: "Product Based", iconType: "default" },
  { name: "Adobe", category: "Product Based", iconType: "default" },
  { name: "TCS", category: "Service Based", iconType: "default" },
  { name: "Infosys", category: "Service Based", iconType: "default" },
  { name: "Wipro", category: "Service Based", iconType: "default" },
  { name: "Razorpay", category: "Fintech", iconType: "default" },
  { name: "Stripe", category: "Fintech", iconType: "default" },
  { name: "Zepto", category: "Startups", iconType: "default" },
  { name: "Cred", category: "Startups", iconType: "default" },
];

export default function CompanyProblems() {
  const { user } = useAuth();
  const [questions, setQuestions] = useState<any[]>([]);
  const [testSeriesList, setTestSeriesList] = useState<any[]>([]);
  const [companiesList, setCompaniesList] = useState<CompanyCardData[]>(DEFAULT_COMPANIES);
  const [isLoading, setIsLoading] = useState(true);
  const [visibleCount, setVisibleCount] = useState(9);
  const loadMoreRef = useRef<HTMLDivElement>(null);

  const [searchParams, setSearchParams] = useSearchParams();
  const activeView = searchParams.get("view") === "problems" ? "problems" : "directory";
  const selectedCompany = searchParams.get("company") || "";
  const [selectedCategory, setSelectedCategory] = useState<string>("All");
  const [searchQuery, setSearchQuery] = useState("");
  const [problemSearchQuery] = useState("");
  const [selectedSection] = useState("MCQ");

  const [selectedTestSeries, setSelectedTestSeries] = useState<string | null>(null);
  const [modulesExpanded, setModulesExpanded] = useState(false);
  const [mcqModulesExpanded, setMcqModulesExpanded] = useState(false);

  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [nextCursor, setNextCursor] = useState<string | null>(null);

  const filteredCompanies = useMemo(() => {
    return companiesList.filter((company) => {
      const matchCategory = selectedCategory === "All" || company.category === selectedCategory;
      const matchSearch =
        !searchQuery ||
        company.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        company.category.toLowerCase().includes(searchQuery.toLowerCase());
      return matchCategory && matchSearch;
    });
  }, [companiesList, selectedCategory, searchQuery]);

  useEffect(() => {
    setVisibleCount(9);
  }, [selectedCategory, searchQuery]);

  useEffect(() => {
    if (activeView !== "directory" || isLoading || visibleCount >= filteredCompanies.length) return;
    const currentRef = loadMoreRef.current;
    if (!currentRef) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) {
          setVisibleCount((prev) => prev + 9);
        }
      },
      { threshold: 0.1 }
    );

    observer.observe(currentRef);
    return () => observer.disconnect();
  }, [activeView, isLoading, visibleCount, filteredCompanies.length]);

  const takenTests = useMemo(() => {
    if (!user?.email) return new Set<string>();
    try {
      const allScores = JSON.parse(localStorage.getItem("all_student_scores") || "[]");
      const myScores = allScores.filter((s: any) => s.studentEmail === user.email);
      return new Set<string>(myScores.map((s: any) => String(s.testId)));
    } catch {
      return new Set<string>();
    }
  }, [user]);

  const solvedCodingProblems = useMemo(() => {
    if (!user?.email) return new Set<string>();
    try {
      const solved = JSON.parse(localStorage.getItem(`solved_problems_progress_${user.email}`) || "[]");
      return new Set<string>(solved.map(String));
    } catch {
      return new Set<string>();
    }
  }, [user]);

  // Fetch company metadata for the directory grid
  useEffect(() => {
    const fetchCompanies = async () => {
      try {
        const res = await axios.get(getApiUrl("/api/v1/questions/metadata/aggregates?type=INTERVIEW"));
        const companyCounts = res.data.companyCounts || {};

        const companySet = new Set<string>();
        DEFAULT_COMPANIES.forEach((c) => companySet.add(c.name.toLowerCase()));

        const mergedCompanies = [...DEFAULT_COMPANIES];
        Object.keys(companyCounts).forEach((compName) => {
          if (compName && compName !== "Uncategorized" && !companySet.has(compName.toLowerCase())) {
            companySet.add(compName.toLowerCase());
            mergedCompanies.push({
              name: compName,
              category: "Product Based",
              iconType: "default",
            });
          }
        });

        const customCompsRaw = localStorage.getItem("admin_custom_companies");
        if (customCompsRaw) {
          const customComps = JSON.parse(customCompsRaw);
          customComps.forEach((c: any) => {
            if (c.name && !companySet.has(c.name.toLowerCase())) {
              companySet.add(c.name.toLowerCase());
              mergedCompanies.push(c);
            }
          });
        }

        setCompaniesList(mergedCompanies);
      } catch (err) {
        console.error("Failed to fetch companies metadata:", err);
      } finally {
        setIsLoading(false);
      }
    };
    fetchCompanies();
  }, []);

  const fetchCompanyQuestions = useCallback(
    async (isLoadMore = false) => {
      if (!selectedCompany) return;
      try {
        if (isLoadMore) {
          setLoadingMore(true);
        } else {
          setIsLoading(true);
        }

        let url = `/api/v1/questions?limit=50&type=INTERVIEW&company=${encodeURIComponent(selectedCompany)}`;

        if (problemSearchQuery.trim()) {
          url += `&search=${encodeURIComponent(problemSearchQuery.trim())}`;
        }
        if (isLoadMore && nextCursor) {
          url += `&cursor=${nextCursor}`;
        }

        const res = await axios.get(getApiUrl(url));
        let fetchedQuestions = res.data.questions || [];

        if (!isLoadMore && !problemSearchQuery) {
          try {
            const savedCustom = localStorage.getItem("admin_custom_interview_problems");
            if (savedCustom) {
              let customQuestions = JSON.parse(savedCustom);
              customQuestions = customQuestions.filter((q: any) => {
                const tags = q.companyTags || q.companies || [];
                return tags.some((t: any) => (t.name || t).toLowerCase() === selectedCompany.toLowerCase());
              });
              fetchedQuestions = [...customQuestions, ...fetchedQuestions];
            }
          } catch (e) {
            console.warn("Could not load custom interview problems from local storage", e);
          }
        }

        if (isLoadMore) {
          setQuestions((prev) => [...prev, ...fetchedQuestions]);
        } else {
          setQuestions(fetchedQuestions);
        }

        setHasMore(Boolean(res.data.hasMore));
        setNextCursor(res.data.nextCursor || null);
      } catch (err: any) {
        console.error("Failed to fetch company questions:", err);
      } finally {
        setIsLoading(false);
        setLoadingMore(false);
      }
    },
    [selectedCompany, problemSearchQuery, nextCursor]
  );

  // Fetch questions for the selected company
  useEffect(() => {
    if (activeView === "problems" && selectedCompany) {
      fetchCompanyQuestions(false);
    }
  }, [activeView, selectedCompany, selectedSection, problemSearchQuery]);

  // Fetch test series for the selected company
  useEffect(() => {
    if (activeView === "problems" && selectedCompany) {
      const savedTS = localStorage.getItem("admin_company_test_series");
      if (savedTS) {
        const allTS = JSON.parse(savedTS);
        const filteredTS = allTS.filter(
          (ts: any) => (ts.companyName || ts.company || "").toLowerCase() === selectedCompany.toLowerCase()
        );
        setTestSeriesList(filteredTS);
      }
    }
  }, [activeView, selectedCompany]);

  const handleStartPreparing = (companyName: string) => {
    setQuestions([]);
    setSelectedTestSeries(null);
    setSearchParams({ view: "problems", company: companyName });
    setModulesExpanded(false);
    setMcqModulesExpanded(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleBackToDirectory = () => {
    setSearchParams({});
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <div className="flex-1 p-4 sm:p-6 md:p-10 lg:p-12 w-full space-y-6 sm:space-y-8">
      {/* Page Title & Breadcrumb */}
      <div className="space-y-1.5">
        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-text-primary dark:text-text-inverse">
          Company Preparation
        </h1>
        <div className="flex items-center text-xs sm:text-sm font-medium text-text-muted dark:text-text-muted space-x-1.5">
          <Home className="w-4 h-4 text-text-muted shrink-0" />
          <Link to="/" className="hover:text-primary dark:hover:text-primary transition-colors">
            Home
          </Link>
          <span>/</span>
          {activeView === "directory" ? (
            <span className="text-primary dark:text-primary font-semibold">Company Preparation</span>
          ) : (
            <>
              <button
                onClick={handleBackToDirectory}
                className="hover:text-primary dark:hover:text-primary transition-colors"
              >
                Company Preparation
              </button>
              <span>/</span>
              <span className="text-primary dark:text-primary font-semibold">{selectedCompany}</span>
            </>
          )}
        </div>
      </div>

      {activeView === "directory" ? (
        <>
          {/* Top Filter and Search Bar */}
          <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4">
            <div className="bg-surface-secondary dark:bg-background/80 p-1.5 rounded-full border border-border/80 dark:border-border flex items-center space-x-1 overflow-x-auto no-scrollbar">
              {CATEGORIES.map((category) => (
                <button
                  key={category}
                  onClick={() => setSelectedCategory(category)}
                  className={`px-4 sm:px-5 py-2 rounded-full text-xs sm:text-sm font-medium transition-all whitespace-nowrap ${
                    selectedCategory === category
                      ? "bg-surface dark:bg-slate-800 text-primary dark:text-primary shadow-sm font-semibold border border-border/60 dark:border-border"
                      : "text-text-secondary dark:text-text-muted hover:text-text-primary dark:hover:text-text-secondary"
                  }`}
                >
                  {category}
                </button>
              ))}
            </div>

            <div className="relative w-full md:w-72">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-text-muted" />
              <input
                type="text"
                placeholder="Search company..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-surface dark:bg-background border border-border dark:border-border rounded-xl pl-10 pr-4 py-2.5 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-blue-500/20 text-text-primary dark:text-text-inverse placeholder-slate-400 transition-all shadow-sm"
              />
            </div>
          </div>

          {/* Company Cards Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {isLoading ? (
              <div className="col-span-full">
                <GlobalLoader inline />
              </div>
            ) : filteredCompanies.length === 0 ? (
              <div className="col-span-full py-16 text-center text-text-muted text-sm">
                No companies found matching your filter.
              </div>
            ) : (
              <>
                {filteredCompanies.slice(0, visibleCount).map((company) => (
                  <div
                    key={company.name}
                    className="bg-surface dark:bg-[#0B0F19] rounded-2xl border border-border dark:border-border/80 shadow-sm hover:shadow-md hover:border-emerald-500/30 transition-all duration-300 flex flex-col p-6 group"
                  >
                    <div className="flex items-center space-x-4 mb-5">
                      <div className="shrink-0 scale-75 origin-left -my-2 -ml-2">
                        <CompanyCircleIllustration
                          iconType={company.iconType}
                          name={company.name}
                          logoUrl={company.logoUrl}
                        />
                      </div>
                      <div>
                        <h2 className="text-xl font-bold text-text-primary dark:text-text-inverse truncate">
                          {company.name}
                        </h2>
                        <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider">
                          Interview Preparation
                        </span>
                      </div>
                    </div>

                    <div className="flex-1 mb-6">
                      <ul className="space-y-3">
                        <li className="flex items-start text-sm text-text-primary dark:text-text-secondary font-medium">
                          <CheckCircle2 className="text-emerald-500 shrink-0 h-4 w-4 mr-3 mt-0.5" />
                          <span className="leading-snug">Comprehensive {company.name} Interview Practice Set</span>
                        </li>
                        <li className="flex items-start text-sm text-text-primary dark:text-text-secondary font-medium">
                          <CheckCircle2 className="text-emerald-500 shrink-0 h-4 w-4 mr-3 mt-0.5" />
                          <span className="leading-snug">Coding &amp; Algorithmic Assessments</span>
                        </li>
                        <li className="flex items-start text-sm text-text-primary dark:text-text-secondary font-medium">
                          <CheckCircle2 className="text-emerald-500 shrink-0 h-4 w-4 mr-3 mt-0.5" />
                          <span className="leading-snug">Technical &amp; CS Fundamentals MCQ</span>
                        </li>
                      </ul>
                    </div>

                    <div className="pt-5 border-t border-border flex items-center justify-between mt-auto">
                      <div className="flex items-center text-xs font-bold text-text-muted">
                        <Award className="w-4 h-4 mr-1.5 text-emerald-500" />
                        <span>Premium Prep</span>
                      </div>
                      <button
                        onClick={() => handleStartPreparing(company.name)}
                        className="bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-bold px-5 py-2.5 rounded-xl inline-flex items-center space-x-2 shadow-sm transition-all group-hover:scale-[1.02]"
                      >
                        <span>Start Preparing</span>
                        <ArrowUpRight className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))}
                {visibleCount < filteredCompanies.length && (
                  <div
                    ref={loadMoreRef}
                    className="col-span-full py-8 flex justify-center text-text-muted text-sm font-medium animate-pulse"
                  >
                    Loading more...
                  </div>
                )}
              </>
            )}
          </div>
        </>
      ) : (
        <Suspense fallback={<GlobalLoader inline />}>
          <CompanyPracticeView
            selectedCompany={selectedCompany}
            companiesList={companiesList}
            questions={questions}
            testSeriesList={testSeriesList}
            solvedCodingProblems={solvedCodingProblems}
            takenTests={takenTests}
            selectedTestSeries={selectedTestSeries}
            setSelectedTestSeries={setSelectedTestSeries}
            modulesExpanded={modulesExpanded}
            setModulesExpanded={setModulesExpanded}
            mcqModulesExpanded={mcqModulesExpanded}
            setMcqModulesExpanded={setMcqModulesExpanded}
            isLoading={isLoading}
            loadingMore={loadingMore}
            hasMore={hasMore}
            onLoadMore={() => fetchCompanyQuestions(true)}
          />
        </Suspense>
      )}
    </div>
  );
}
