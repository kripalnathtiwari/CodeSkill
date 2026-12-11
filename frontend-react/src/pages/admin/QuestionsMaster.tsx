import React, { Suspense, lazy, useState } from "react";
import { Code, Building2, BrainCircuit, FolderGit2 } from "lucide-react";
import GlobalLoader from "../../components/GlobalLoader";

const ProblemManagement = lazy(() => import("./ProblemManagement"));
const InterviewManagement = lazy(() => import("./InterviewManagement"));
const AptitudeManagement = lazy(() => import("./AptitudeManagement"));
const OtherPracticeManagement = lazy(() => import("./OtherPracticeManagement"));

export default function QuestionsMaster() {
  const [activeTab, setActiveTab] = useState("dsa");

  return (
    <div className="flex flex-col h-full overflow-hidden">
      <div className="flex items-center space-x-4 border-b border-border pb-4 mb-4 flex-shrink-0">
        <button
          onClick={() => setActiveTab("dsa")}
          className={`flex items-center space-x-2 px-4 py-2 rounded-lg font-medium transition-all ${
            activeTab === "dsa"
              ? "bg-rose-500 text-text-inverse"
              : "bg-slate-100 dark:bg-slate-800 text-text-secondary hover:bg-slate-300 dark:hover:bg-slate-700"
          }`}
        >
          <Code className="w-5 h-5" />
          <span>DSA Questions</span>
        </button>

        <button
          onClick={() => setActiveTab("interview")}
          className={`flex items-center space-x-2 px-4 py-2 rounded-lg font-medium transition-all ${
            activeTab === "interview"
              ? "bg-rose-500 text-text-inverse"
              : "bg-slate-100 dark:bg-slate-800 text-text-secondary hover:bg-slate-300 dark:hover:bg-slate-700"
          }`}
        >
          <Building2 className="w-5 h-5" />
          <span>Company Interview Questions</span>
        </button>

        <button
          onClick={() => setActiveTab("aptitude")}
          className={`flex items-center space-x-2 px-4 py-2 rounded-lg font-medium transition-all ${
            activeTab === "aptitude"
              ? "bg-rose-500 text-text-inverse"
              : "bg-slate-100 dark:bg-slate-800 text-text-secondary hover:bg-slate-300 dark:hover:bg-slate-700"
          }`}
        >
          <BrainCircuit className="w-5 h-5" />
          <span>Aptitude Questions</span>
        </button>

        <button
          onClick={() => setActiveTab("other")}
          className={`flex items-center space-x-2 px-4 py-2 rounded-lg font-medium transition-all ${
            activeTab === "other"
              ? "bg-rose-500 text-text-inverse"
              : "bg-slate-100 dark:bg-slate-800 text-text-secondary hover:bg-slate-300 dark:hover:bg-slate-700"
          }`}
        >
          <FolderGit2 className="w-5 h-5" />
          <span>More Practice</span>
        </button>

      </div>

      <div className="flex-1 overflow-y-auto min-h-0 hide-scrollbar pb-10">
        <Suspense fallback={<GlobalLoader inline />}>
          {activeTab === "dsa" && <ProblemManagement />}
          {activeTab === "interview" && <InterviewManagement />}
          {activeTab === "aptitude" && <AptitudeManagement />}
          {activeTab === "other" && <OtherPracticeManagement />}
        </Suspense>
      </div>
    </div>
  );
}
