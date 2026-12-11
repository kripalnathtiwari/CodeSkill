import React, { useEffect, useState } from "react";
import { useParams, Link, useLocation } from "react-router-dom";
import { TrendingUp, BarChart, Clock, Users, Award, FileText, Settings, Database, Brain, Rocket, Shield, Sparkles, Star, Briefcase, CheckCircle2, ArrowLeft } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { getCourseById } from "../data/coursesData";
import RatingModal from "../components/RatingModal";
import { useAuth } from "../context/AuthContext";

export default function CourseDetails() {
  const { id } = useParams();
  const location = useLocation();
  const isDashboard = location.pathname.startsWith('/dashboard');
  const [showStickyBar, setShowStickyBar] = useState(false);
  const [showRatingModal, setShowRatingModal] = useState(false);
  const [reviewsVersion, setReviewsVersion] = useState(0);
  const { user } = useAuth();
  const [enrollmentStatus, setEnrollmentStatus] = useState<string | null>(null);

  useEffect(() => {
    setEnrollmentStatus(null);
    if (user) {
      const existingStr = localStorage.getItem("enrolledCourses");
      if (existingStr) {
        try {
          const parsed = JSON.parse(existingStr);
          const enrollment = parsed.find((e: any) => 
            e.courseId === (id || "c-1") && 
            (e.email?.toLowerCase().trim() === user.email?.toLowerCase().trim() || 
             e.accountEmail?.toLowerCase().trim() === user.email?.toLowerCase().trim())
          );
          if (enrollment) {
            setEnrollmentStatus(enrollment.status);
          }
        } catch (e) {}
      }
    }
  }, [user, id]);

  // Scroll to top on mount and handle scroll for sticky bar
  useEffect(() => {
    window.scrollTo(0, 0);

    const handleScroll = () => {
      // Show sticky bar when scrolled past the hero section (~400px)
      if (window.scrollY > 400) {
        setShowStickyBar(true);
      } else {
        setShowStickyBar(false);
      }
    };

    window.addEventListener("scroll", handleScroll);
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  const course = getCourseById(id || "");

  if (!course) {
    return (
      <div className="flex-1 bg-background text-text-primary flex items-center justify-center min-h-screen">
        <div className="text-center">
          <h1 className="text-4xl font-bold mb-4">Course Not Found</h1>
          <p className="text-text-muted mb-8">The course you are looking for does not exist.</p>
          <Link to={isDashboard ? "/dashboard/courses" : "/courses-training"} className="bg-primary px-6 py-3 rounded-lg font-bold text-text-inverse">Browse Courses</Link>
        </div>
      </div>
    );
  }

  // Trainer details resolution
  const trainerData = course.trainer || (course.trainerName ? {
    name: course.trainerName,
    role: course.trainerRole || "Senior Industry Mentor",
    company: course.trainerCompany || "CodeSkill",
    bio: course.trainerBio || "Experienced instructor dedicated to hands-on learning, real-world architecture, and career readiness.",
    image: course.trainerImage || "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=300",
    students: "10,000+",
    experience: "8+ Years"
  } : {
    name: "CodeSkill Expert Trainer",
    role: "Senior Industry Mentor",
    company: "CodeSkill",
    bio: "Experienced technology practitioner dedicated to student success and modern real-world engineering.",
    image: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=300",
    students: "12,000+",
    experience: "8+ Years"
  });

  const rawModules = Array.isArray(course.modules) && course.modules.length > 0
    ? course.modules
    : [
        { title: "Course Introduction & Setup", desc: course.overview || "Overview of essential toolchains, workflow foundations, and setup." },
        { title: "Core Architecture & Concepts", desc: course.description || "In-depth modules covering production patterns and best practices." },
        { title: "Real-World Projects & Deployment", desc: "Build industry-grade projects with portfolio review and guidance." }
      ];

  const rawBullets = Array.isArray(course.bullets) && course.bullets.length > 0
    ? course.bullets
    : [
        "Master industry-standard technologies and architecture patterns.",
        "Interactive live sessions and practical guided mentorship.",
        "Hands-on real-world capstone projects for your portfolio.",
        "Industry-recognized certification upon completion."
      ];

  const rawSkills = Array.isArray(course.skills) && course.skills.length > 0
    ? course.skills
    : Array.isArray(course.skillsYouWillLearn) && course.skillsYouWillLearn.length > 0
      ? course.skillsYouWillLearn
      : Array.isArray(course.tags) && course.tags.length > 0
        ? course.tags
        : ["Full Stack Engineering", "System Design", "Problem Solving"];

  let storedReviews: Array<{ stars: number }> = [];
  if (typeof window !== "undefined") {
    try {
      const savedReviews = localStorage.getItem(`reviews_${course.id}`);
      if (savedReviews) {
        const parsed = JSON.parse(savedReviews);
        if (Array.isArray(parsed)) storedReviews = parsed;
      }
    } catch (e) {}
  }
  void reviewsVersion;

  const computedRating =
    storedReviews.length > 0
      ? (storedReviews.reduce((sum, r) => sum + (Number(r.stars) || 0), 0) / storedReviews.length).toFixed(1)
      : course.rating
        ? String(course.rating)
        : null;

  // Map the new data structure
  const courseData = {
    id: course.id,
    title: course.title,
    subtitle: course.description,
    type: course.category === "summer" ? "Summer Bootcamp" : "Self-Paced",
    ratingValue: computedRating,
    rating: computedRating
      ? `${computedRating}/5 (${storedReviews.length || 1} ${storedReviews.length === 1 ? "rating" : "ratings"})`
      : "No ratings yet",
    interested: course.students ? `${course.students} interested learners` : "1.5k+ interested learners",
    level: course.level || "Beginner to Advanced",
    duration: course.duration || "Self-Paced",
    seats: course.seats || "Open Enrollment",
    partner: course.partner || "CodeSkill",
    price: course.price,
    bullets: rawBullets,
    overview: rawModules.map((m: any, idx: number) => ({
      icon: [FileText, Database, Brain, BarChart, Settings, Shield, Rocket][idx % 7],
      title: m.title,
      desc: m.desc
    })),
    skills: rawSkills,
    techStack: rawSkills,
    image: course.image || "/images/video_thumbnail.png",
    trainer: trainerData
  };

  const renderActionButton = (className: string) => {
    if (enrollmentStatus === "PAID" || enrollmentStatus === "active" || enrollmentStatus === "completed") {
      return (
        <button 
          className={className}
          onClick={() => document.getElementById('course-overview')?.scrollIntoView({ behavior: 'smooth' })}
        >
          View Course
        </button>
      );
    } else if (enrollmentStatus === "UNPAID") {
      // Need the saved enrollment to pass via state for the payment page if possible, 
      // but Payment page just needs the enrollment object in state.
      // Wait, Payment page expects `newEnrollment` in state. If it's not there, it redirects back!
      // Let's pass the locally saved enrollment object via state.
      let savedEnrollment = null;
      if (user) {
        try {
          const parsed = JSON.parse(localStorage.getItem("enrolledCourses") || "[]");
          savedEnrollment = parsed.find((e: any) => 
            e.courseId === (id || "c-1") && 
            (e.email?.toLowerCase().trim() === user.email?.toLowerCase().trim() || 
             e.accountEmail?.toLowerCase().trim() === user.email?.toLowerCase().trim())
          );
        } catch(e) {}
      }
      return (
        <Link to={isDashboard ? `/dashboard/payment/${id || 'c-1'}` : `/payment/${id || 'c-1'}`} state={{ newEnrollment: savedEnrollment }}>
          <button className={className}>Make Payment</button>
        </Link>
      );
    } else {
      return (
        <Link to={isDashboard ? `/dashboard/register/${id || 'c-1'}` : `/register/${id || 'c-1'}`}>
          <button className={className}>Register Now</button>
        </Link>
      );
    }
  };

  return (
    <div className={isDashboard ? "w-full max-w-6xl mx-auto space-y-8 pb-12 text-text-secondary relative" : "flex-1 bg-background text-text-secondary max-w-6xl mx-auto px-4 sm:px-6 py-6 w-full min-h-screen space-y-8 pb-16 relative"}>
      
      {/* Sticky Top Bar (appears on scroll for public page) */}
      <AnimatePresence>
        {!isDashboard && showStickyBar && (
          <motion.div 
            initial={{ y: -100, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: -100, opacity: 0 }}
            transition={{ duration: 0.25 }}
            className="fixed top-16 left-0 right-0 z-40 bg-surface/95 backdrop-blur border-b border-border shadow-md py-3 px-6"
          >
            <div className="max-w-6xl mx-auto flex items-center justify-between gap-4">
              <h2 className="text-text-primary font-bold text-base sm:text-lg truncate">
                {courseData.title}
              </h2>
              {renderActionButton("whitespace-nowrap px-5 py-2 bg-primary hover:brightness-110 text-text-inverse text-sm font-bold rounded-lg transition-all shadow-sm")}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Breadcrumbs & Compact Page Header */}
      <div className="space-y-3">
        <div className="flex items-center gap-2 text-xs sm:text-sm text-text-muted font-medium">
          <Link to={isDashboard ? "/dashboard/courses" : "/courses-training"} className="inline-flex items-center gap-1.5 hover:text-primary transition-colors">
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>All Courses</span>
          </Link>
          <span>/</span>
          <span className="text-text-primary truncate">{courseData.title}</span>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1.5 min-w-0">
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-text-primary">
              {courseData.title}
            </h1>
            <div className="flex flex-wrap items-center gap-3 text-xs sm:text-sm font-medium">
              <span className="bg-primary/10 text-primary border border-primary/20 px-2.5 py-0.5 rounded-full font-semibold">
                {courseData.type}
              </span>
              {courseData.ratingValue && (
                <span className="text-amber-400 flex items-center tracking-wider">
                  {"★".repeat(Math.round(Number(courseData.ratingValue)))}
                  <span className="text-amber-400/40">
                    {"★".repeat(Math.max(0, 5 - Math.round(Number(courseData.ratingValue))))}
                  </span>
                </span>
              )}
              <button
                type="button"
                onClick={() => setShowRatingModal(true)}
                className="text-primary hover:underline underline-offset-2 font-semibold cursor-pointer"
              >
                {courseData.rating}
              </button>
              <span className="hidden sm:inline text-border">•</span>
              <span className="inline-flex items-center gap-1.5 text-primary font-semibold">
                <TrendingUp className="w-3.5 h-3.5" />
                {courseData.interested}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Main 2-Column Hero Layout (prevents thumbnail vertical zoom & text bloat) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        
        {/* Left: Uncropped 16:9 Thumbnail + Overview Description */}
        <div className="lg:col-span-7 space-y-6">
          <div className="w-full aspect-[16/9] rounded-2xl overflow-hidden border border-border bg-surface-secondary dark:bg-slate-900 shadow-md group">
            <img 
              src={courseData.image} 
              alt={courseData.title} 
              loading="lazy"
              className="w-full h-full object-cover object-center group-hover:scale-[1.02] transition-transform duration-500"
            />
          </div>

          {/* About This Course */}
          <div className="bg-surface rounded-2xl border border-border p-5 sm:p-6 shadow-sm space-y-4">
            <h2 className="text-base sm:text-lg font-bold text-text-primary">About This Course</h2>
            <p className="text-sm sm:text-base text-text-secondary leading-relaxed">
              {courseData.subtitle}
            </p>

            {courseData.bullets.length > 0 && (
              <div className="pt-3 border-t border-border/60 space-y-2.5">
                <h3 className="text-xs font-bold uppercase tracking-wider text-text-muted">What You&apos;ll Gain</h3>
                <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {courseData.bullets.map((bullet: string, idx: number) => (
                    <li key={idx} className="flex items-start gap-2 text-xs sm:text-sm text-text-secondary">
                      <CheckCircle2 className="w-4 h-4 text-primary mt-0.5 shrink-0" />
                      <span className="leading-snug">{bullet}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>

        {/* Right: Sticky Enrollment & Key Info Card */}
        <div className="lg:col-span-5 lg:sticky lg:top-6">
          <div className="bg-surface rounded-2xl border border-border p-5 sm:p-6 shadow-lg space-y-5">
            
            {/* Price Row */}
            <div className="flex items-center justify-between gap-3 pb-4 border-b border-border/60">
              <div>
                <div className="text-xs font-bold uppercase tracking-wider text-text-muted">Course Price</div>
                <div className="text-2xl sm:text-3xl font-extrabold text-text-primary mt-0.5">{courseData.price}</div>
              </div>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-primary/10 text-primary border border-primary/20 text-xs font-bold">
                <Users className="w-3.5 h-3.5" />
                {courseData.seats}
              </span>
            </div>

            {/* Metadata Grid */}
            <div className="grid grid-cols-2 gap-3 text-xs sm:text-sm">
              <div className="bg-surface-secondary dark:bg-slate-800/60 p-3 rounded-xl border border-border/50">
                <div className="text-[11px] uppercase tracking-wider text-text-muted font-semibold mb-1">Level</div>
                <div className="flex items-center gap-1.5 font-semibold text-text-primary">
                  <BarChart className="w-4 h-4 text-primary shrink-0" />
                  <span className="truncate">{courseData.level}</span>
                </div>
              </div>
              <div className="bg-surface-secondary dark:bg-slate-800/60 p-3 rounded-xl border border-border/50">
                <div className="text-[11px] uppercase tracking-wider text-text-muted font-semibold mb-1">Duration</div>
                <div className="flex items-center gap-1.5 font-semibold text-text-primary">
                  <Clock className="w-4 h-4 text-primary shrink-0" />
                  <span className="truncate">{courseData.duration}</span>
                </div>
              </div>
            </div>

            {/* Trainer Summary */}
            {courseData.trainer && (
              <div className="flex items-center gap-3 p-3 rounded-xl bg-surface-secondary dark:bg-slate-800/60 border border-border/60">
                <div className="w-10 h-10 rounded-full overflow-hidden ring-2 ring-primary/30 shrink-0 bg-primary/10">
                  <img
                    src={courseData.trainer.image}
                    alt={courseData.trainer.name}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-text-primary truncate">{courseData.trainer.name}</span>
                    {courseData.trainer.company && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/20 shrink-0">
                        {courseData.trainer.company}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-text-muted truncate">{courseData.trainer.role}</p>
                </div>
              </div>
            )}

            {/* Certification Badge */}
            <div className="flex items-center justify-between text-xs px-3 py-2.5 rounded-xl bg-primary/5 border border-primary/15">
              <span className="text-text-muted font-semibold uppercase tracking-wider">Certification Exam</span>
              <span className="font-extrabold text-text-primary">{courseData.partner}</span>
            </div>

            {renderActionButton("w-full py-3 bg-primary text-text-inverse hover:brightness-110 font-bold rounded-xl transition-all text-sm sm:text-base shadow-md shadow-primary/20 cursor-pointer")}
          </div>
        </div>
      </div>

      {/* Course Overview / Curriculum Section */}
      <div id="course-overview" className="space-y-4 pt-2">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
          <div>
            <h2 className="text-xl sm:text-2xl font-bold text-text-primary">Course Overview</h2>
            <p className="text-xs sm:text-sm text-text-muted mt-0.5">Structured modules designed to take you from fundamentals to mastery.</p>
          </div>
        </div>
        
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {courseData.overview.map((module: any, idx: number) => (
            <motion.div 
              key={idx}
              initial={{ opacity: 0, y: 10 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              className="bg-surface rounded-xl border border-border p-4 sm:p-5 flex items-start gap-3.5 shadow-sm hover:border-primary/40 hover:shadow-md transition-all"
            >
              <div className="w-10 h-10 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center shrink-0">
                <module.icon className="w-5 h-5 text-primary" strokeWidth={1.75} />
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="text-sm sm:text-base font-bold text-text-primary mb-1 leading-snug">{module.title}</h3>
                <p className="text-xs sm:text-sm text-text-muted leading-relaxed line-clamp-3">{module.desc}</p>
              </div>
            </motion.div>
          ))}
        </div>
      </div>

      {/* Skills & Tech Stack Section */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-surface rounded-2xl p-5 sm:p-6 border border-border shadow-sm space-y-3">
          <h2 className="text-base sm:text-lg font-bold text-text-primary">Skills You Will Learn</h2>
          <div className="flex flex-wrap gap-2">
            {courseData.skills.map((skill: string, idx: number) => (
              <span key={idx} className="bg-primary/10 border border-primary/20 text-primary font-semibold px-3 py-1 rounded-full text-xs sm:text-sm">
                {skill}
              </span>
            ))}
          </div>
        </div>

        <div className="bg-surface rounded-2xl p-5 sm:p-6 border border-border shadow-sm space-y-3">
          <h2 className="text-base sm:text-lg font-bold text-text-primary">Tech Stack Covered</h2>
          <div className="flex flex-wrap gap-2">
            {courseData.techStack.map((tech: string, idx: number) => (
              <span key={idx} className="bg-primary/10 border border-primary/20 text-primary font-semibold px-3 py-1 rounded-lg text-xs sm:text-sm">
                {tech}
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* Meet Your Trainer / Instructor Section */}
      {courseData.trainer && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-xl sm:text-2xl font-bold text-text-primary">Meet Your Trainer</h2>
              <p className="text-xs sm:text-sm text-text-muted mt-0.5">Learn directly from seasoned practitioners with proven industry track records.</p>
            </div>
            <div className="inline-flex items-center space-x-1.5 bg-primary/10 border border-primary/20 px-3 py-1 rounded-full text-primary text-xs font-bold">
              <Sparkles className="h-3.5 w-3.5" />
              <span>Verified Mentor</span>
            </div>
          </div>

          <motion.div
            initial={{ opacity: 0, y: 12 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="bg-surface rounded-2xl p-5 sm:p-6 border border-border shadow-sm"
          >
            <div className="flex flex-col md:flex-row items-center md:items-start gap-6">
              <div className="shrink-0">
                <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-2xl overflow-hidden ring-2 ring-primary/20 shadow-md bg-surface-secondary dark:bg-slate-800">
                  <img
                    src={courseData.trainer.image}
                    alt={courseData.trainer.name}
                    className="w-full h-full object-cover"
                  />
                </div>
              </div>

              <div className="flex-1 space-y-3 text-center md:text-left min-w-0">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-2">
                  <div>
                    <h3 className="text-lg sm:text-xl font-extrabold text-text-primary">
                      {courseData.trainer.name}
                    </h3>
                    <p className="text-xs sm:text-sm text-primary font-semibold">
                      {courseData.trainer.role}
                    </p>
                  </div>

                  {courseData.trainer.company && (
                    <div className="inline-flex items-center space-x-1.5 px-3 py-1 rounded-lg bg-surface-secondary dark:bg-slate-800 border border-border text-xs font-bold text-text-primary self-center md:self-auto">
                      <Briefcase className="w-3.5 h-3.5 text-primary" />
                      <span>{courseData.trainer.company}</span>
                    </div>
                  )}
                </div>

                <p className="text-xs sm:text-sm text-text-secondary leading-relaxed">
                  {courseData.trainer.bio}
                </p>

                <div className={`grid grid-cols-1 ${courseData.trainer.rating ? "sm:grid-cols-3" : "sm:grid-cols-2"} gap-3 pt-2`}>
                  {courseData.trainer.rating && (
                    <div className="flex items-center space-x-2.5 bg-surface-secondary dark:bg-slate-800/50 px-3 py-2.5 rounded-xl border border-border/50">
                      <Star className="w-4 h-4 text-amber-500 fill-amber-400 shrink-0" />
                      <div className="text-left">
                        <div className="text-sm font-bold text-text-primary">{courseData.trainer.rating} / 5.0</div>
                        <div className="text-[11px] text-text-muted">Instructor Rating</div>
                      </div>
                    </div>
                  )}

                  <div className="flex items-center space-x-2.5 bg-surface-secondary dark:bg-slate-800/50 px-3 py-2.5 rounded-xl border border-border/50">
                    <Users className="w-4 h-4 text-primary shrink-0" />
                    <div className="text-left">
                      <div className="text-sm font-bold text-text-primary">{courseData.trainer.students || "10,000+"}</div>
                      <div className="text-[11px] text-text-muted">Students Trained</div>
                    </div>
                  </div>

                  <div className="flex items-center space-x-2.5 bg-surface-secondary dark:bg-slate-800/50 px-3 py-2.5 rounded-xl border border-border/50">
                    <Award className="w-4 h-4 text-primary shrink-0" />
                    <div className="text-left">
                      <div className="text-sm font-bold text-text-primary">{courseData.trainer.experience || "8+ Years"}</div>
                      <div className="text-[11px] text-text-muted">Industry Experience</div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      )}

      {/* Certification Exams Section */}
      <div className="bg-surface rounded-2xl overflow-hidden border border-border shadow-sm flex flex-col md:flex-row">
        <div className="w-full md:w-3/5 p-6 sm:p-8 flex flex-col justify-center space-y-5">
          <div>
            <h2 className="text-xl sm:text-2xl font-bold text-text-primary">{courseData.partner} Certification Exams</h2>
            <p className="text-sm sm:text-base text-text-secondary font-medium mt-1">Add More Value To Your Course</p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-border/60">
            <div>
              <h4 className="text-sm font-bold text-text-primary mb-1">{courseData.partner}-Certified Exams</h4>
              <p className="text-xs text-text-muted leading-relaxed">Put your skills to the test with exclusive {courseData.partner} exams.</p>
            </div>
            <div>
              <h4 className="text-sm font-bold text-text-primary mb-1">Global Recognition</h4>
              <p className="text-xs text-text-muted leading-relaxed">Gain recognition from top employers worldwide.</p>
            </div>
            <div>
              <h4 className="text-sm font-bold text-text-primary mb-1">Boost Your Career</h4>
              <p className="text-xs text-text-muted leading-relaxed">Gain a certification that sets you apart from the competition.</p>
            </div>
          </div>
        </div>

        <div className="w-full md:w-2/5 bg-surface-secondary dark:bg-background p-6 flex items-center justify-center border-t md:border-t-0 md:border-l border-border/50">
          <img 
            src="/images/certificate.png" 
            alt="Certification Sample" 
            className="w-full max-w-xs h-auto object-contain rounded-lg shadow-md border border-border/50"
          />
        </div>
      </div>

      {/* Dynamic Rating Modal */}
      <RatingModal 
        isOpen={showRatingModal}
        onClose={() => setShowRatingModal(false)}
        courseId={courseData.id}
        courseName={courseData.title}
        ratingValue={courseData.ratingValue || ""}
        onReviewsUpdated={() => setReviewsVersion((v) => v + 1)}
      />
    </div>
  );
}
