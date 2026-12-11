import React, { useState, useEffect } from "react";
import { useParams, useNavigate, useLocation } from "react-router-dom";
import { CheckCircle2, Calendar, Clock, ChevronDown, User, Star, Briefcase, Award } from "lucide-react";
import { getCourseById } from "../data/coursesData";
import { useAuth } from "../context/AuthContext";

export default function CourseRegistration() {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const course = getCourseById(id || "");
  const { user } = useAuth();

  // Scroll to top and check for existing enrollment
  useEffect(() => {
    window.scrollTo(0, 0);
    
    const existingStr = localStorage.getItem("enrolledCourses");
    if (existingStr) {
      try {
        const enrollments = JSON.parse(existingStr);
        if (user && user.email) {
          const alreadyEnrolled = enrollments.find((e: any) => 
            e.courseId === id && 
            (e.email?.toLowerCase().trim() === user.email?.toLowerCase().trim() || e.accountEmail?.toLowerCase().trim() === user.email?.toLowerCase().trim()) &&
            ["PAID", "active", "completed", "Success"].includes(e.status)
          );
          if (alreadyEnrolled) {
            alert("You are already registered and paid for this course! Redirecting to your dashboard...");
            navigate("/dashboard");
          }
        }
      } catch (e) {}
    }
  }, [id, navigate, user]);

  const [showMentor, setShowMentor] = useState(false);
  const [phoneError, setPhoneError] = useState("");
  const [formData, setFormData] = useState({
    fullName: "",
    email: "",
    country: "India: +91",
    phone: "",
    gradYear: ""
  });

  // Pre-fill user data
  useEffect(() => {
    if (user) {
      setFormData(prev => ({
        ...prev,
        email: prev.email || user.email,
        fullName: prev.fullName || (user.profile ? `${user.profile.firstName} ${user.profile.lastName}` : "")
      }));
    }
  }, [user]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    if (name === "phone") {
      const digitsOnly = value.replace(/\D/g, "").slice(0, 10);
      setFormData({ ...formData, phone: digitsOnly });
      if (phoneError) setPhoneError("");
      return;
    }
    setFormData({ ...formData, [name]: value });
  };

  const handleRegister = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.fullName) {
      alert("Please enter your Full Name for the certificate.");
      return;
    }
    if (!/^\d{10}$/.test(formData.phone)) {
      setPhoneError("Phone number must be exactly 10 digits.");
      return;
    }

    // Save enrollment to local storage
    const newEnrollment = {
      courseId: id || "",
      courseName: course?.title || "Training Program",
      fullName: formData.fullName,
      email: formData.email,
      accountEmail: user?.email,
      phone: formData.phone,
      dateRegistered: new Date().toISOString(),
      status: "UNPAID" // Saved as unpaid initially
    };

    const existingStr = localStorage.getItem("enrolledCourses");
    let enrollments = [];
    if (existingStr) {
      try {
        enrollments = JSON.parse(existingStr);
      } catch (e) {}
    }
    
    // Safety check against duplicate registration
    const existingIndex = enrollments.findIndex((e: any) => 
      e.courseId === id && 
      (e.email?.toLowerCase().trim() === formData.email?.toLowerCase().trim() || e.accountEmail?.toLowerCase().trim() === user?.email?.toLowerCase().trim())
    );
    if (existingIndex > -1) {
      if (enrollments[existingIndex].status === "PAID" || enrollments[existingIndex].status === "active") {
        alert("You are already registered and paid for this course!");
        navigate("/dashboard");
        return;
      }
      // If UNPAID, we overwrite with fresh details in case they changed phone/name
      enrollments[existingIndex] = newEnrollment;
    } else {
      enrollments.push(newEnrollment);
    }
    
    localStorage.setItem("enrolledCourses", JSON.stringify(enrollments));

    // Redirect to Payment
    const isDashboard = location.pathname.startsWith("/dashboard");
    const nextPath = isDashboard ? `/dashboard/payment/${id}` : `/payment/${id}`;
    navigate(nextPath, { state: { newEnrollment } });
  };

  if (!course) {
    return (
      <div className="flex-1 bg-background text-text-primary flex items-center justify-center min-h-screen">
        <div className="text-center">
          <h1 className="text-4xl font-bold mb-4">Course Not Found</h1>
          <p className="text-text-muted mb-8">The course you are attempting to register for does not exist.</p>
          <button onClick={() => navigate('/courses-training')} className="bg-primary px-6 py-3 rounded-lg font-bold text-text-inverse">Browse Courses</button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 bg-background w-full min-h-screen py-16 px-6">
      <div className="max-w-6xl mx-auto flex flex-col lg:flex-row gap-8">
        
        {/* Left: Registration Form */}
        <div className="w-full lg:w-[60%] bg-surface rounded-2xl border border-border/50 p-8 shadow-2xl">
          <h2 className="text-2xl font-bold text-text-primary mb-6">Registration Details</h2>
          
          <form onSubmit={handleRegister} className="space-y-6">
            <div>
              <label className="block text-sm font-medium text-text-secondary mb-2">
                Full Name <span className="text-red-500">*</span>
              </label>
              <input 
                type="text" 
                name="fullName"
                value={formData.fullName}
                onChange={handleChange}
                required
                placeholder="Enter your exact name for the certificate"
                className="w-full bg-background border border-border rounded-lg px-4 py-3 text-text-primary focus:outline-none focus:border-primary transition-colors"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-text-secondary mb-2">
                Email Id <span className="text-red-500">*</span>
              </label>
              <input 
                type="email" 
                name="email"
                value={formData.email}
                onChange={handleChange}
                required
                className="w-full bg-background border border-border rounded-lg px-4 py-3 text-text-primary focus:outline-none focus:border-primary transition-colors"
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <label className="block text-sm font-medium text-text-secondary mb-2">
                  Country <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <select 
                    name="country"
                    value={formData.country}
                    onChange={handleChange}
                    className="w-full bg-background border border-border rounded-lg px-4 py-3 text-text-primary appearance-none focus:outline-none focus:border-primary transition-colors"
                  >
                    <option>India: +91</option>
                    <option>USA: +1</option>
                    <option>UK: +44</option>
                  </select>
                  <ChevronDown className="absolute right-4 top-3.5 h-5 w-5 text-text-muted pointer-events-none" />
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-text-secondary mb-2">
                  Phone Number <span className="text-red-500">*</span>
                </label>
                <input 
                  type="tel" 
                  name="phone"
                  inputMode="numeric"
                  pattern="\d{10}"
                  minLength={10}
                  maxLength={10}
                  title="Please enter a 10-digit phone number"
                  placeholder="Enter 10-digit number"
                  value={formData.phone}
                  onChange={handleChange}
                  required
                  className={`w-full bg-background border rounded-lg px-4 py-3 text-text-primary focus:outline-none transition-colors ${
                    phoneError ? "border-red-500 focus:border-red-500" : "border-border focus:border-primary"
                  }`}
                />
                {phoneError && (
                  <p className="text-xs text-red-500 font-medium mt-1.5">{phoneError}</p>
                )}
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-text-secondary mb-2">
                Graduation Year <span className="text-text-muted text-xs font-normal">(Optional)</span>
              </label>
              <input 
                type="text" 
                name="gradYear"
                value={formData.gradYear}
                onChange={handleChange}
                placeholder="e.g. 2026 (Optional)"
                className="w-full bg-background border border-border rounded-lg px-4 py-3 text-text-primary focus:outline-none focus:border-primary transition-colors"
              />
            </div>

            <button 
              type="submit"
              className="w-full py-3.5 mt-4 bg-primary hover:bg-primary-hover text-white font-bold rounded-lg transition-colors shadow-lg shadow-primary/25 cursor-pointer"
            >
              Save & Continue
            </button>

            <p className="text-xs text-text-muted text-center mt-4">
              By Registering, you agree to our <a href="#" className="text-primary hover:underline">Privacy Policy</a> and <a href="#" className="text-primary hover:underline">Terms & Conditions</a>.
            </p>
          </form>
        </div>

        {/* Right: Batches Available */}
        <div className="w-full lg:w-[40%]">
          <div className="bg-surface rounded-2xl border border-border/50 p-8 shadow-2xl">
            <div className="flex items-center justify-between mb-2">
              <h2 className="text-2xl font-bold text-text-primary">Batches Available</h2>
              <span className="bg-emerald-500/10 text-primary dark:text-primary text-xs px-3 py-1 rounded-full font-bold border border-primary/30">
                1 option
              </span>
            </div>
            <p className="text-sm text-text-muted mb-8">Choose the batch that fits your schedule</p>

            {/* Selected Batch Card */}
            <div className="bg-background border-l-4 border-primary rounded-r-xl rounded-l-sm border-t border-r border-b border-border/50 overflow-hidden">
              <div className="p-6 relative">
                <div className="absolute top-6 left-5">
                  <div className="bg-primary rounded-full w-6 h-6 flex items-center justify-center">
                    <CheckCircle2 className="w-4 h-4 text-text-primary dark:text-text-inverse" />
                  </div>
                </div>
                
                <div className="pl-10">
                  <h3 className="font-bold text-text-primary text-lg mb-4">{course?.title || "Generative AI Training Program"} - Batch 9</h3>
                  
                  <div className="space-y-3">
                    <div className="flex items-center text-sm text-text-secondary">
                      <Calendar className="w-4 h-4 mr-3 text-text-muted" />
                      <span><span className="font-semibold">Starting From</span> Jun 28, 2026</span>
                    </div>
                    <div className="flex items-center text-sm text-text-secondary">
                      <Clock className="w-4 h-4 mr-3 text-text-muted" />
                      <span>07:00 PM IST - Sat, Sun</span>
                    </div>
                  </div>
                </div>
              </div>
              
              <div 
                onClick={() => setShowMentor(prev => !prev)}
                className="bg-slate-50 hover:bg-slate-100 dark:bg-background dark:hover:bg-surface px-6 py-4 flex justify-between items-center cursor-pointer transition-colors border-t border-border/50 select-none"
              >
                <span className="text-primary font-bold text-sm">View Mentor Details</span>
                <ChevronDown className={`w-4 h-4 text-primary transition-transform duration-200 ${showMentor ? "rotate-180" : ""}`} />
              </div>

              {/* Mentor Details Collapsible */}
              {showMentor && (
                <div className="p-6 bg-slate-50/70 dark:bg-slate-900/40 border-t border-border/50 space-y-4 animate-in fade-in duration-200">
                  <div className="flex items-center space-x-4">
                    {course?.trainer?.image ? (
                      <img 
                        src={course.trainer.image} 
                        alt={course.trainer.name || "Mentor"} 
                        className="w-14 h-14 rounded-full object-cover border-2 border-primary shrink-0"
                      />
                    ) : (
                      <div className="w-14 h-14 rounded-full bg-primary/10 text-primary flex items-center justify-center font-bold text-xl shrink-0">
                        <User className="w-7 h-7" />
                      </div>
                    )}
                    <div>
                      <h4 className="font-bold text-text-primary text-base">
                        {course?.trainer?.name || "Senior Tech Architect"}
                      </h4>
                      <p className="text-xs text-primary font-semibold">
                        {course?.trainer?.role || "Lead Instructor & Mentor"}
                      </p>
                      {course?.trainer?.company && (
                        <div className="flex items-center text-xs text-text-muted mt-0.5">
                          <Briefcase className="w-3.5 h-3.5 mr-1 text-text-muted" />
                          <span>{course.trainer.company}</span>
                        </div>
                      )}
                    </div>
                  </div>

                  {course?.trainer?.bio && (
                    <p className="text-xs text-text-secondary leading-relaxed bg-background/80 p-3 rounded-lg border border-border/50">
                      {course.trainer.bio}
                    </p>
                  )}

                  <div className={`grid ${course?.trainer?.rating ? "grid-cols-2" : "grid-cols-1"} gap-2 text-xs pt-1`}>
                    {course?.trainer?.rating && (
                      <div className="flex items-center space-x-2 bg-background p-2.5 rounded-lg border border-border/50">
                        <Star className="w-4 h-4 text-amber-500 fill-amber-400 shrink-0" />
                        <div>
                          <div className="font-bold text-text-primary">{course.trainer.rating} / 5.0</div>
                          <div className="text-[10px] text-text-muted">Rating</div>
                        </div>
                      </div>
                    )}
                    <div className="flex items-center space-x-2 bg-background p-2.5 rounded-lg border border-border/50">
                      <Award className="w-4 h-4 text-primary shrink-0" />
                      <div>
                        <div className="font-bold text-text-primary">{course?.trainer?.experience || "8+ Years"}</div>
                        <div className="text-[10px] text-text-muted">Experience</div>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
            
          </div>
        </div>

      </div>
    </div>
  );
}
