import React, { useState, useEffect } from "react";
import { Link, useSearchParams, useLocation } from "react-router-dom";
import { GraduationCap, Clock, ChevronRight, Search } from "lucide-react";
import Fuse from "fuse.js";
import { getAllCourses } from "../data/coursesData";

const CATEGORIES = [
  { id: "all", label: "All Programs" },
  { id: "summer", label: "Summer Internship" },
  { id: "featured", label: "Coding" },
  { id: "standard", label: "Self-Paced Courses" }
];

export default function CoursesTraining() {
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const isDashboard = location.pathname.startsWith('/dashboard');
  const [activeCategory, setActiveCategory] = useState(searchParams.get("category") || "all");
  const [searchQuery, setSearchQuery] = useState(searchParams.get("search") || "");
  const [courses, setCourses] = useState<any[]>(getAllCourses());

  useEffect(() => {
    const cat = searchParams.get("category");
    if (cat) setActiveCategory(cat);
    else setActiveCategory("all");

    const search = searchParams.get("search");
    if (search) setSearchQuery(search);
    else setSearchQuery("");
  }, [searchParams]);

  useEffect(() => {
    setCourses(getAllCourses());
  }, []);

  const fuse = React.useMemo(() => {
    return new Fuse(courses, {
      keys: ['title', 'description', 'tags'],
      threshold: 0.4
    });
  }, [courses]);

  const filteredCourses = React.useMemo(() => {
    let processed = courses;

    if (searchQuery.trim()) {
      processed = fuse.search(searchQuery).map(res => res.item);
    }

    return processed.filter(c => activeCategory === "all" || c.category === activeCategory);
  }, [courses, searchQuery, activeCategory, fuse]);

  return (
    <div className={isDashboard ? "w-full max-w-7xl mx-auto space-y-6 pb-8" : "flex-1 p-6 md:p-10 max-w-7xl mx-auto w-full space-y-10"}>
      
      {/* Header Banner */}
      <div className={`relative rounded-2xl overflow-hidden glass-card border border-border dark:border-border/60 shadow-sm ${isDashboard ? "p-6 md:p-7" : "p-8 md:p-10"}`}>
        <div className="space-y-2.5 w-full relative z-10">
          <div className="inline-flex items-center space-x-2 bg-primary/10 border border-primary/20 px-3 py-1 rounded-full text-primary text-xs font-bold uppercase tracking-widest">
            <GraduationCap className="h-3.5 w-3.5" />
            <span>Elevate Your Career</span>
          </div>
          <h1 className={`font-extrabold tracking-tight text-text-primary ${isDashboard ? "text-2xl md:text-3xl" : "text-3xl md:text-4xl xl:text-5xl lg:whitespace-nowrap"}`}>
            Industry-Ready Courses & <span className="text-primary">Career Training</span>
          </h1>
          <p className="text-sm md:text-base text-text-secondary dark:text-text-muted leading-relaxed max-w-3xl">
            Fast-track your tech career with industry-relevant training programs, live bootcamps, and comprehensive self-paced courses.
          </p>
        </div>
      </div>

      {/* Category & Search Section */}
      <div className="space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          
          {/* Category Pills */}
          <div className="flex flex-wrap items-center gap-2.5">
            {CATEGORIES.map(cat => (
              <button
                key={cat.id}
                onClick={() => {
                  setActiveCategory(cat.id);
                  setSearchParams({ category: cat.id });
                }}
                className={`px-4 py-2 rounded-full font-semibold transition-all text-xs sm:text-sm ${
                  activeCategory === cat.id 
                    ? "bg-primary text-text-inverse shadow-md shadow-primary/25" 
                    : "bg-surface dark:bg-background text-text-secondary dark:text-text-muted hover:bg-surface-secondary dark:hover:bg-slate-800 border border-border hover:border-primary/50"
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>

          {/* Search Bar */}
          <div className="relative w-full md:w-72 lg:w-80">
            <input 
              type="text" 
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search courses, skills, or topics..."
              className="w-full bg-surface dark:bg-background border border-border rounded-full pl-10 pr-4 py-2.5 text-sm text-text-primary focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-all shadow-sm"
            />
            <Search className="absolute left-3.5 top-3 h-4 w-4 text-text-muted" />
          </div>
        </div>

        {/* Courses Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredCourses.map((course: any) => {
            const coursePath = isDashboard ? `/dashboard/course/${course.id}` : `/course/${course.id}`;
            return (
              <Link 
                key={course.id} 
                to={coursePath}
                className="bg-surface dark:bg-[#111827] rounded-2xl border border-border overflow-hidden hover:border-primary/50 hover:shadow-xl hover:-translate-y-0.5 transition-all duration-200 group flex flex-col cursor-pointer text-inherit no-underline"
              >
                {/* Course Thumbnail (16:9 prevents horizontal banner cropping and keeps card height compact/square) */}
                <div className="w-full aspect-[16/9] relative overflow-hidden bg-surface-secondary dark:bg-background shrink-0">
                  {course.image ? (
                    <img 
                      src={course.image} 
                      alt={course.title} 
                      loading="lazy"
                      className="w-full h-full object-cover object-center group-hover:scale-105 transition-transform duration-500"
                    />
                  ) : (
                    <div className={`w-full h-full bg-gradient-to-br ${course.color} opacity-80`} />
                  )}
                  
                  <div className="absolute top-3 left-3">
                    <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold shadow-md ${
                      course.category === 'summer' 
                        ? 'bg-amber-500 text-text-inverse' 
                        : 'bg-primary text-text-inverse'
                    }`}>
                      {course.category === 'summer' ? 'Internship' : 'Course'}
                    </span>
                  </div>
                  <div className="absolute top-3 right-3">
                    <div className="w-8 h-8 rounded-full bg-black/45 backdrop-blur-sm flex items-center justify-center">
                      {course.icon ? (
                        <course.icon className="w-4 h-4 text-text-inverse" />
                      ) : (
                        <GraduationCap className="w-4 h-4 text-text-inverse" />
                      )}
                    </div>
                  </div>
                </div>

                {/* Course Info (Compact Square Proportions) */}
                <div className="p-4 flex flex-col flex-1 gap-2">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-base sm:text-lg font-bold text-text-primary group-hover:text-primary transition-colors line-clamp-1">
                      {course.title}
                    </h3>
                    <span className="text-sm font-extrabold text-primary shrink-0">
                      {course.price}
                    </span>
                  </div>
                  
                  <p className="text-xs sm:text-sm text-text-secondary dark:text-text-muted leading-snug line-clamp-2">
                    {course.description}
                  </p>

                  {Array.isArray(course.tags) && course.tags.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-0.5">
                      {course.tags.slice(0, 2).map((tag: string) => (
                        <span key={tag} className="bg-surface-secondary dark:bg-slate-800 text-text-secondary text-[10px] px-2 py-0.5 rounded uppercase font-semibold tracking-wider">
                          {tag}
                        </span>
                      ))}
                    </div>
                  )}

                  {/* Footer: Trainer + Duration + Action */}
                  <div className="mt-auto pt-3 border-t border-border/60 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      {(course.trainer?.name || course.trainerName) && (
                        <>
                          <div className="w-7 h-7 rounded-full overflow-hidden bg-primary/10 border border-primary/20 shrink-0">
                            <img 
                              src={course.trainer?.image || course.trainerImage || "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100"} 
                              alt="" 
                              className="w-full h-full object-cover" 
                            />
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-text-primary truncate">
                              {course.trainer?.name || course.trainerName}
                            </p>
                            {course.duration && (
                              <p className="text-[11px] text-text-muted flex items-center gap-1 truncate">
                                <Clock className="h-3 w-3 shrink-0" />
                                <span>{course.duration}</span>
                              </p>
                            )}
                          </div>
                        </>
                      )}
                      {!(course.trainer?.name || course.trainerName) && course.duration && (
                        <div className="flex items-center gap-1 text-xs text-text-muted font-medium">
                          <Clock className="h-3.5 w-3.5" />
                          <span>{course.duration}</span>
                        </div>
                      )}
                    </div>

                    <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-primary/10 text-primary group-hover:bg-primary group-hover:text-text-inverse text-xs font-bold transition-colors shrink-0">
                      <span>View</span>
                      <ChevronRight className="h-3.5 w-3.5" />
                    </span>
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
        
        {filteredCourses.length === 0 && (
          <div className="text-center py-16 text-text-muted">
            No courses found in this category.
          </div>
        )}
      </div>

    </div>
  );
}
