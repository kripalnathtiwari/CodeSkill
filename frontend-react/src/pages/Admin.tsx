import React, { Suspense, lazy, useState, useEffect } from "react";
import { useAuth } from "../context/AuthContext";
import { useNavigate } from "react-router-dom";
import GlobalLoader from "../components/GlobalLoader";
import { 
  ShieldAlert, 
  Users, 
  LayoutDashboard, 
  BookOpen, 
  Code, 
  CreditCard,
  Menu,
  X,
  LogOut,
  Activity,
  Building2,
  BrainCircuit,
  Database,
  TrendingUp,
  FileText,
  Briefcase,
  Megaphone,
  Target,
  Lightbulb,
  StickyNote,
  Sun,
  Moon,
  MessageSquare,
  UserCheck
} from "lucide-react";

const DashboardOverview = lazy(() => import("./admin/DashboardOverview"));
const CourseManagement = lazy(() => import("./admin/CourseManagement"));
const UserManagement = lazy(() => import("./admin/UserManagement"));
const QuestionsMaster = lazy(() => import("./admin/QuestionsMaster"));
const SalesManagement = lazy(() => import("./admin/SalesManagement"));
const CourseWiseSell = lazy(() => import("./admin/CourseWiseSell"));
const TestManagement = lazy(() => import("./admin/TestManagement"));
const ActivityLogs = lazy(() => import("./admin/ActivityLogs"));
const CollegeManagement = lazy(() => import("./admin/CollegeManagement"));
const DatabaseManagement = lazy(() => import("./admin/DatabaseManagement"));
const CvManagement = lazy(() => import("./admin/CvManagement"));
const UserActivityManagement = lazy(() => import("./admin/UserActivityManagement"));
const JobPublishingManagement = lazy(() => import("./admin/JobPublishingManagement"));
const OtherPracticeManagement = lazy(() => import("./admin/OtherPracticeManagement"));
const ProjectIdeaManagement = lazy(() => import("./admin/ProjectIdeaManagement"));
const NotesManagement = lazy(() => import("./admin/NotesManagement"));
const CollegeDataManagement = lazy(() => import("./admin/CollegeDataManagement"));
const MentorshipManagement = lazy(() => import("./admin/MentorshipManagement"));
const MentorRequestManagement = lazy(() => import("./admin/MentorRequestManagement"));

export default function AdminDashboard() {
  const { user, isLoading, logout } = useAuth();
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState(user?.role === "INSTRUCTOR" ? "tests" : (user?.role === "COLLEGE_ADMIN" ? "college_data" : "dashboard"));
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);

  const [isDark, setIsDark] = useState(() => {
    if (typeof window !== "undefined") {
      return document.documentElement.classList.contains("dark") ||
        localStorage.getItem("theme") === "dark";
    }
    return false;
  });

  useEffect(() => {
    if (isDark) {
      document.documentElement.classList.add("dark");
      localStorage.setItem("theme", "dark");
    } else {
      document.documentElement.classList.remove("dark");
      localStorage.setItem("theme", "light");
    }
  }, [isDark]);

  const toggleTheme = () => setIsDark(!isDark);

  // Filter Nav Items based on Role
  let NAV_ITEMS = [
    { id: "dashboard", label: "Overview", icon: LayoutDashboard, roles: ["ADMIN"] },
    { id: "courses", label: "Courses", icon: BookOpen, roles: ["ADMIN"] },
    { id: "users", label: "Users", icon: Users, roles: ["ADMIN"] },
    { id: "notes_management", label: "Notes Management", icon: StickyNote, roles: ["ADMIN"] },
    { id: "problems", label: "Problems", icon: Code, roles: ["ADMIN"] },
    { id: "tests", label: "Tests & Contests", icon: ShieldAlert, roles: ["ADMIN", "INSTRUCTOR"] },
    { id: "sales", label: "Sales & Enrollments", icon: CreditCard, roles: ["ADMIN"] },
    { id: "course_wise_sell", label: "Course Wise Sell", icon: TrendingUp, roles: ["ADMIN"] },
    { id: "colleges", label: "Colleges", icon: Building2, roles: ["ADMIN"] },
    { id: "cv_management", label: "CV Management", icon: FileText, roles: ["ADMIN"] },
    { id: "publish_job", label: "Publish Jobs", icon: Megaphone, roles: ["ADMIN"] },
    { id: "project_ideas", label: "Project Ideas", icon: Lightbulb, roles: ["ADMIN"] },
    { id: "mentorship", label: "Mentorship", icon: Users, roles: ["ADMIN"] },
    { id: "mentor_requests", label: "Mentor Requests", icon: UserCheck, roles: ["ADMIN"] },
    { id: "other_practice", label: "More Practice", icon: Target, roles: ["ADMIN"] },
    { id: "user_activity", label: "User Activity", icon: TrendingUp, roles: ["ADMIN"] },
    { id: "activity", label: "Activity Logs", icon: Activity, roles: ["ADMIN"] },
    { id: "database", label: "Database", icon: Database, roles: ["ADMIN"] },
    { id: "college_data", label: "College Data", icon: Database, roles: ["ADMIN", "COLLEGE_ADMIN"] },
  ];

  NAV_ITEMS = NAV_ITEMS.filter(item => item.roles.includes(user?.role || "ADMIN"));

  return (
    <div className="flex h-screen bg-background dark:bg-[#0B0F19] text-text-primary overflow-hidden font-sans">
      
      {/* Sidebar Navigation */}
      <aside 
        className={`${isSidebarOpen ? "w-64" : "w-20"} flex-shrink-0 bg-surface dark:bg-[#111827] border-r border-border transition-all duration-300 flex flex-col h-full`}
      >
        <div className="p-4 border-b border-border flex justify-between items-center h-16">
          {isSidebarOpen && (
            <div className="flex items-center space-x-2 text-rose-500 font-bold text-lg tracking-wider">
              <ShieldAlert className="w-6 h-6" />
              <span className="truncate max-w-[150px]">{user?.role === "INSTRUCTOR" ? "INSTRUCTOR" : (user?.role === "COLLEGE_ADMIN" ? "COLLEGE ADMIN" : "ADMIN")}</span>
            </div>
          )}
          <button 
            onClick={() => setIsSidebarOpen(!isSidebarOpen)}
            className="p-2 text-text-muted hover:text-text-primary transition-colors"
          >
            {isSidebarOpen ? <X className="w-5 h-5" /> : <Menu className="w-6 h-6 mx-auto" />}
          </button>
        </div>

        <nav className="flex-1 py-6 space-y-2 px-3 overflow-y-auto hide-scrollbar">
          {NAV_ITEMS.map(item => (
            <button
              key={item.id}
              onClick={() => setActiveTab(item.id)}
              className={`w-full flex items-center space-x-3 px-3 py-3 rounded-xl transition-all ${
                activeTab === item.id 
                  ? "bg-rose-500/10 text-rose-500 border border-rose-500/20" 
                  : "text-text-muted hover:bg-slate-200/50 dark:hover:bg-slate-800/50 hover:text-text-secondary border border-transparent"
              } ${!isSidebarOpen && "justify-center"}`}
              title={!isSidebarOpen ? item.label : ""}
            >
              <item.icon className="w-5 h-5 flex-shrink-0" />
              {isSidebarOpen && <span className="font-semibold">{item.label}</span>}
            </button>
          ))}
        </nav>

        <div className="p-4 border-t border-border space-y-2">
           <button 
              onClick={toggleTheme}
              className={`w-full flex items-center space-x-3 px-3 py-3 rounded-xl text-text-muted hover:bg-slate-200/50 dark:hover:bg-slate-800/50 hover:text-text-primary transition-all ${!isSidebarOpen && "justify-center"}`}
              title={isDark ? "Switch to Light Mode" : "Switch to Dark Mode"}
            >
              {isDark ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
              {isSidebarOpen && <span className="font-semibold">{isDark ? "Light Mode" : "Dark Mode"}</span>}
            </button>
           <button 
              onClick={() => { navigate("/dashboard"); }}
              className={`w-full flex items-center space-x-3 px-3 py-3 rounded-xl text-text-muted hover:bg-rose-500/10 hover:text-rose-500 transition-all ${!isSidebarOpen && "justify-center"}`}
              title="Exit Admin"
            >
              <LogOut className="w-5 h-5" />
              {isSidebarOpen && <span className="font-semibold">Exit Admin</span>}
           </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="flex-1 overflow-y-auto bg-background dark:bg-[#0B0F19] p-8 h-full">
        <Suspense fallback={<GlobalLoader inline />}>
          {activeTab === "dashboard" && <DashboardOverview setActiveTab={setActiveTab} />}
          {activeTab === "courses" && <CourseManagement />}
          { activeTab === "users" && <UserManagement />}
          { activeTab === "problems" && <QuestionsMaster /> }
          { activeTab === "tests" && <TestManagement /> }
          { activeTab === "sales" && <SalesManagement /> }
          { activeTab === "course_wise_sell" && <CourseWiseSell /> }
          { activeTab === "colleges" && <CollegeManagement /> }
          { activeTab === "cv_management" && <CvManagement /> }
          { activeTab === "publish_job" && <JobPublishingManagement /> }
          { activeTab === "user_activity" && <UserActivityManagement /> }
          { activeTab === "activity" && <ActivityLogs /> }
          { activeTab === "database" && <DatabaseManagement />}
          { activeTab === "other_practice" && <OtherPracticeManagement />}
          { activeTab === "project_ideas" && <ProjectIdeaManagement />}
          { activeTab === "mentorship" && <MentorshipManagement />}
          { activeTab === "mentor_requests" && <MentorRequestManagement />}
          { activeTab === "notes_management" && <NotesManagement />}
          { activeTab === "college_data" && <CollegeDataManagement />}
        </Suspense>
      </main>

    </div>
  );
}
