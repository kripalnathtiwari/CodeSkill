import React, { useState, useEffect } from 'react';
import { X, Star, PenSquare, Send, Lock } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useAuth } from '../context/AuthContext';
import { useUserProgress } from '../utils/userProgressSync';

interface RatingModalProps {
  isOpen: boolean;
  onClose: () => void;
  courseId: string;
  courseName: string;
  ratingValue: string;
  onReviewsUpdated?: () => void;
}

interface CourseReview {
  id: number;
  name: string;
  date: string;
  text: string;
  stars: number;
}

const PAID_STATUSES = new Set(["PAID", "active", "completed", "Success"]);

export default function RatingModal({ isOpen, onClose, courseId, courseName, ratingValue, onReviewsUpdated }: RatingModalProps) {
  const { user } = useAuth();
  const { data: dbProgress } = useUserProgress(user?.email);
  const [reviews, setReviews] = useState<CourseReview[]>([]);
  const [hasPurchased, setHasPurchased] = useState(false);
  const [showReviewForm, setShowReviewForm] = useState(false);
  const [newReviewText, setNewReviewText] = useState("");
  const [newReviewStars, setNewReviewStars] = useState(5);

  useEffect(() => {
    if (!isOpen) return;

    // Verify logged-in user has actually purchased this course (PAID / active / completed / Success)
    let purchased = false;
    if (user?.email) {
      const userEmailLower = user.email.toLowerCase().trim();

      const enrolledStr = localStorage.getItem("enrolledCourses");
      if (enrolledStr) {
        try {
          const enrolledArr = JSON.parse(enrolledStr);
          if (Array.isArray(enrolledArr)) {
            purchased = enrolledArr.some((e: any) => {
              const matchesCourse = String(e.courseId || e.id) === String(courseId);
              const matchesUser =
                e.email?.toLowerCase().trim() === userEmailLower ||
                e.accountEmail?.toLowerCase().trim() === userEmailLower;
              return matchesCourse && matchesUser && PAID_STATUSES.has(e.status);
            });
          }
        } catch (e) {}
      }

      if (!purchased && Array.isArray(dbProgress?.enrolledCourses)) {
        purchased = dbProgress.enrolledCourses.some((e: any) => {
          const matchesCourse = String(e.courseId || e.id) === String(courseId);
          const isPaid = !e.status || PAID_STATUSES.has(e.status);
          return matchesCourse && isPaid;
        });
      }
    }

    setHasPurchased(purchased);
    if (!purchased) {
      setShowReviewForm(false);
    }

    // Load custom reviews
    const customReviewsStr = localStorage.getItem(`reviews_${courseId}`);
    let customReviews: CourseReview[] = [];
    if (customReviewsStr) {
      try {
        const parsed = JSON.parse(customReviewsStr);
        if (Array.isArray(parsed)) customReviews = parsed;
      } catch (e) {}
    }
    
    setReviews(customReviews);
  }, [isOpen, courseId, user?.email, dbProgress?.enrolledCourses]);

  const handleSubmitReview = (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !hasPurchased || !newReviewText.trim()) return;

    const userStr = localStorage.getItem("user");
    let userName = "Student";
    if (userStr) {
        try {
            const u = JSON.parse(userStr);
            if (u?.profile?.firstName) {
                userName = `${u.profile.firstName} ${u.profile.lastName}`;
            } else if (u?.email) {
                userName = u.email.split('@')[0];
            }
        } catch (e) {}
    }

    const newReview = {
      id: Date.now(),
      name: userName,
      date: "Just now",
      text: newReviewText,
      stars: newReviewStars
    };

    const customReviewsStr = localStorage.getItem(`reviews_${courseId}`);
    let customReviews = [];
    if (customReviewsStr) {
      try {
        customReviews = JSON.parse(customReviewsStr);
      } catch (e) {}
    }
    
    const updatedCustom = [newReview, ...customReviews];
    localStorage.setItem(`reviews_${courseId}`, JSON.stringify(updatedCustom));
    
    setReviews(updatedCustom);
    onReviewsUpdated?.();
    setShowReviewForm(false);
    setNewReviewText("");
    setNewReviewStars(5);
  };

  if (!isOpen) return null;

  const totalReviews = reviews.length;
  const averageRating =
    totalReviews > 0
      ? (reviews.reduce((sum, r) => sum + (Number(r.stars) || 0), 0) / totalReviews).toFixed(1)
      : ratingValue || "0.0";
  const filledStars = Math.round(Number(averageRating) || 0);

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
        <motion.div 
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="absolute inset-0 bg-black/70 backdrop-blur-sm"
        />
        
        <motion.div 
          initial={{ opacity: 0, scale: 0.95, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 20 }}
          className="relative w-full max-w-2xl bg-[#1a2333] border border-border/50 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[85vh]"
        >
          {/* Header */}
          <div className="p-6 border-b border-border/50 flex justify-between items-start shrink-0">
            <div>
              <h2 className="text-2xl font-bold text-text-inverse mb-1">Student Reviews</h2>
              <p className="text-sm text-primary font-medium max-w-sm truncate" title={`for ${courseName}`}>for {courseName}</p>
            </div>
            <button 
              onClick={onClose}
              className="p-2 text-text-muted hover:text-text-inverse hover:bg-slate-800 rounded-full transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Body */}
          <div className="p-6 overflow-y-auto">
            <div className="flex flex-col md:flex-row gap-8 mb-8 pb-8 border-b border-border/50">
              <div className="flex flex-col items-center justify-center min-w-[120px]">
                <div className="text-5xl font-extrabold text-text-inverse mb-2">{averageRating}</div>
                <div className="flex text-yellow-400 mb-2">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <Star
                      key={star}
                      className={`w-4 h-4 fill-current ${star <= filledStars ? "text-yellow-400" : "text-yellow-400/20"}`}
                    />
                  ))}
                </div>
                <div className="text-sm text-text-muted whitespace-nowrap">
                  {totalReviews > 0
                    ? `${totalReviews} ${totalReviews === 1 ? "rating" : "ratings"}`
                    : ratingValue
                      ? "course rating"
                      : "No ratings yet"}
                </div>
              </div>
              
              <div className="flex-1 space-y-2 w-full">
                {[5, 4, 3, 2, 1].map((star) => {
                  const pct =
                    totalReviews > 0
                      ? Math.round((reviews.filter((r) => r.stars === star).length / totalReviews) * 100)
                      : 0;
                  return (
                    <div key={star} className="flex items-center text-sm">
                      <span className="w-14 text-text-muted whitespace-nowrap">{star} stars</span>
                      <div className="flex-1 h-2 mx-3 bg-slate-800 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-yellow-400 rounded-full"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <span className="w-8 text-right text-text-muted">{pct}%</span>
                    </div>
                  );
                })}
              </div>
            </div>

            {hasPurchased ? (
              !showReviewForm && (
                <div className="mb-6 flex justify-end">
                  <button 
                    onClick={() => setShowReviewForm(true)}
                    className="flex items-center space-x-2 bg-primary/10 hover:bg-primary/20 text-primary border border-primary/20 px-4 py-2 rounded-lg font-medium transition-colors"
                  >
                    <PenSquare className="w-4 h-4" />
                    <span>Write a Review</span>
                  </button>
                </div>
              )
            ) : (
              <div className="mb-6 flex items-center gap-2.5 rounded-xl bg-slate-800/60 border border-border/60 px-4 py-3 text-xs sm:text-sm text-text-muted">
                <Lock className="w-4 h-4 text-primary shrink-0" />
                <span>
                  {user
                    ? "Only learners who have purchased this course can submit a review."
                    : "Please log in and purchase this course to submit a review."}
                </span>
              </div>
            )}

            {hasPurchased && showReviewForm && (
              <motion.form 
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                onSubmit={handleSubmitReview}
                className="mb-8 bg-[#111827] p-5 rounded-xl border border-primary/30 shadow-[0_0_15px_rgba(16,185,129,0.1)]"
              >
                <div className="mb-4 flex items-center justify-between">
                  <h3 className="font-semibold text-text-inverse">Your Rating</h3>
                  <div className="flex space-x-1">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        key={star}
                        type="button"
                        onClick={() => setNewReviewStars(star)}
                        className="focus:outline-none"
                      >
                        <Star className={`w-6 h-6 ${star <= newReviewStars ? 'text-yellow-400 fill-current' : 'text-text-secondary'}`} />
                      </button>
                    ))}
                  </div>
                </div>
                <div className="mb-4">
                  <textarea
                    value={newReviewText}
                    onChange={(e) => setNewReviewText(e.target.value)}
                    placeholder="What did you think of the course?"
                    required
                    className="w-full bg-[#1a2333] border border-border rounded-lg p-3 text-text-inverse focus:outline-none focus:border-primary transition-colors resize-none h-24"
                  />
                </div>
                <div className="flex justify-end space-x-3">
                  <button 
                    type="button"
                    onClick={() => setShowReviewForm(false)}
                    className="px-4 py-2 text-text-muted hover:text-text-inverse transition-colors"
                  >
                    Cancel
                  </button>
                  <button 
                    type="submit"
                    className="flex items-center space-x-2 bg-primary hover:bg-primary text-text-inverse px-5 py-2 rounded-lg font-medium transition-colors shadow-lg"
                  >
                    <Send className="w-4 h-4" />
                    <span>Submit</span>
                  </button>
                </div>
              </motion.form>
            )}

            <div className="space-y-4">
              {reviews.length === 0 ? (
                <div className="text-center py-8 text-sm text-text-muted">
                  No reviews yet.
                </div>
              ) : reviews.map(review => (
                <div key={review.id} className="bg-[#111827] p-5 rounded-xl border border-border transition-colors hover:border-border">
                  <div className="flex justify-between items-start mb-3">
                    <div className="flex items-center space-x-3">
                      <div className="w-10 h-10 bg-gradient-to-br from-primary/20 to-sky-500/20 border border-primary/10 text-primary rounded-full flex items-center justify-center font-bold">
                        {review.name.charAt(0)}
                      </div>
                      <div>
                        <div className="font-semibold text-text-inverse">{review.name}</div>
                        <div className="text-xs text-text-muted mt-0.5">{review.date}</div>
                      </div>
                    </div>
                    <div className="flex text-yellow-400 space-x-0.5 mt-1">
                      {[...Array(5)].map((_, i) => (
                        <Star key={i} className={`w-3.5 h-3.5 ${i < review.stars ? 'fill-current' : 'text-text-primary fill-slate-700'}`} />
                      ))}
                    </div>
                  </div>
                  <p className="text-sm text-text-secondary leading-relaxed">
                    {review.text}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
