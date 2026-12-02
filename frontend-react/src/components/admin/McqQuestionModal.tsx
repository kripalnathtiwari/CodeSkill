import React, { useState } from "react";
import { HelpCircle, X, Upload, Loader2, CheckCircle2, AlertTriangle, Trash2 } from "lucide-react";
import {
  type McqDraft,
  OPTION_LETTERS,
  type OptionLetter,
  parseMcqDraftsFromPdf,
} from "../../utils/pdfQuestionParser";

interface McqQuestionModalProps {
  isOpen: boolean;
  isEditing: boolean;
  targetLabel: string;
  mcqTitle: string;
  setMcqTitle: (val: string) => void;
  mcqDifficulty: string;
  setMcqDifficulty: (val: string) => void;
  mcqTopics: string;
  setMcqTopics: (val: string) => void;
  optionA: string;
  setOptionA: (val: string) => void;
  optionB: string;
  setOptionB: (val: string) => void;
  optionC: string;
  setOptionC: (val: string) => void;
  optionD: string;
  setOptionD: (val: string) => void;
  correctOption: OptionLetter;
  setCorrectOption: (val: OptionLetter) => void;
  mcqExplanation: string;
  setMcqExplanation: (val: string) => void;
  onSaveSingle: () => void;
  onSaveBulk: (drafts: McqDraft[]) => void;
  onClose: () => void;
}

export default function McqQuestionModal({
  isOpen,
  isEditing,
  targetLabel,
  mcqTitle,
  setMcqTitle,
  mcqDifficulty,
  setMcqDifficulty,
  mcqTopics,
  setMcqTopics,
  optionA,
  setOptionA,
  optionB,
  setOptionB,
  optionC,
  setOptionC,
  optionD,
  setOptionD,
  correctOption,
  setCorrectOption,
  mcqExplanation,
  setMcqExplanation,
  onSaveSingle,
  onSaveBulk,
  onClose,
}: McqQuestionModalProps) {
  const [isParsingPdf, setIsParsingPdf] = useState(false);
  const [pdfError, setPdfError] = useState<string | null>(null);
  const [pdfNotice, setPdfNotice] = useState<string | null>(null);
  const [bulkDrafts, setBulkDrafts] = useState<McqDraft[]>([]);

  if (!isOpen) return null;

  const resetPdfState = () => {
    setIsParsingPdf(false);
    setPdfError(null);
    setPdfNotice(null);
    setBulkDrafts([]);
  };

  const handleCloseModal = () => {
    resetPdfState();
    onClose();
  };

  const handlePdfUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) {
      setPdfError("Please select a valid PDF file (.pdf).");
      setPdfNotice(null);
      return;
    }

    setIsParsingPdf(true);
    setPdfError(null);
    setPdfNotice(null);

    try {
      const drafts = await parseMcqDraftsFromPdf(file);
      if (drafts.length === 0) {
        setPdfError("Could not detect MCQ questions in this PDF. Check that options (A-D or 1-4) are readable text.");
        return;
      }

      if (drafts.length === 1) {
        const single = drafts[0];
        setBulkDrafts([]);
        setMcqTitle(single.title);
        setOptionA(single.optionA);
        setOptionB(single.optionB);
        setOptionC(single.optionC);
        setOptionD(single.optionD);
        setCorrectOption(single.correctOption);
        setMcqExplanation(single.explanation);
        setPdfNotice(
          single.hasDetectedCorrectOption
            ? `Fetched 1 question, options, and marked Option ${single.correctOption} as correct.`
            : "Fetched 1 question and options. No answer marker was detected — verify the correct option below."
        );
      } else {
        setBulkDrafts(drafts);
        const markedCount = drafts.filter((d) => d.hasDetectedCorrectOption).length;
        setPdfNotice(
          `Fetched ${drafts.length} questions from PDF (${markedCount}/${drafts.length} with detected correct option). Review and save all below.`
        );
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to read PDF file.";
      setPdfError(message);
    } finally {
      setIsParsingPdf(false);
    }
  };

  const updateDraft = (index: number, patch: Partial<McqDraft>) => {
    setBulkDrafts((prev) => prev.map((item, i) => (i === index ? { ...item, ...patch } : item)));
  };

  const removeDraft = (index: number) => {
    setBulkDrafts((prev) => prev.filter((_, i) => i !== index));
  };

  const handleBulkSubmit = () => {
    const invalidIdx = bulkDrafts.findIndex((q) => !q.title.trim() || !q.optionA.trim() || !q.optionB.trim());
    if (invalidIdx !== -1) {
      setPdfError(`Question #${invalidIdx + 1} is missing a statement or at least Options A and B.`);
      return;
    }
    const draftsToSave = bulkDrafts;
    resetPdfState();
    onSaveBulk(draftsToSave);
  };

  const isBulkMode = !isEditing && bulkDrafts.length > 0;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4 overflow-y-auto">
      <div className={`bg-slate-50 dark:bg-slate-900 border border-border rounded-2xl w-full p-6 space-y-5 shadow-2xl my-8 ${isBulkMode ? "max-w-3xl" : "max-w-2xl"}`}>
        <div className="flex items-center justify-between border-b border-border pb-4">
          <h3 className="text-lg font-bold text-text-primary flex items-center">
            <HelpCircle className="w-5 h-5 mr-2 text-purple-400" />
            {isEditing ? "Edit MCQ Question" : `Add MCQ Question to ${targetLabel}`}
          </h3>
          <button onClick={handleCloseModal} className="text-text-muted hover:text-text-primary">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-4 max-h-[70vh] overflow-y-auto pr-2">
          {/* PDF Upload Import Bar (Create mode) */}
          {!isEditing && (
            <div className="rounded-xl border border-dashed border-purple-500/40 bg-purple-500/5 p-3.5 space-y-2.5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-bold uppercase tracking-wider text-purple-400">
                    Import from Question PDF
                  </p>
                  <p className="text-xs text-text-muted mt-0.5">
                    Upload a PDF containing MCQ question(s), options (A–D), and correct answers to auto-fill and mark answers.
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {isBulkMode && (
                    <button
                      type="button"
                      onClick={resetPdfState}
                      className="px-3 py-2 rounded-lg text-xs font-semibold text-text-muted hover:text-text-primary bg-white dark:bg-slate-950 border border-border transition-colors"
                    >
                      Single Form
                    </button>
                  )}
                  <label className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                    isParsingPdf
                      ? "bg-purple-600/40 text-white cursor-wait"
                      : "bg-purple-600 hover:bg-purple-700 text-white shadow-sm"
                  }`}>
                    {isParsingPdf ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Parsing PDF...</span>
                      </>
                    ) : (
                      <>
                        <Upload className="w-3.5 h-3.5" />
                        <span>Upload PDF</span>
                      </>
                    )}
                    <input
                      type="file"
                      accept=".pdf,application/pdf"
                      onChange={handlePdfUpload}
                      disabled={isParsingPdf}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>

              {pdfNotice && (
                <div className="flex items-start gap-2 rounded-lg bg-emerald-500/10 border border-emerald-500/25 px-3 py-2 text-xs text-emerald-400">
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{pdfNotice}</span>
                </div>
              )}

              {pdfError && (
                <div className="flex items-start gap-2 rounded-lg bg-amber-500/10 border border-amber-500/25 px-3 py-2 text-xs text-amber-400">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{pdfError}</span>
                </div>
              )}
            </div>
          )}

          {isBulkMode && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold uppercase text-text-muted mb-1.5">
                  Difficulty (Applied to All)
                </label>
                <select
                  value={mcqDifficulty}
                  onChange={(e) => setMcqDifficulty(e.target.value)}
                  className="w-full bg-white dark:bg-slate-950 border border-border rounded-xl px-4 py-2.5 text-sm text-text-primary focus:outline-none focus:border-purple-500"
                >
                  <option value="Easy">Easy</option>
                  <option value="Medium">Medium</option>
                  <option value="Hard">Hard</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase text-text-muted mb-1.5">
                  Topic Tags (Applied to All)
                </label>
                <input
                  type="text"
                  placeholder="e.g. Array, Time Complexity, OS"
                  value={mcqTopics}
                  onChange={(e) => setMcqTopics(e.target.value)}
                  className="w-full bg-white dark:bg-slate-950 border border-border rounded-xl px-4 py-2.5 text-sm text-text-primary focus:outline-none focus:border-purple-500"
                />
              </div>
            </div>
          )}

          {!isBulkMode ? (
            <>
              <div>
                <label className="block text-xs font-semibold uppercase text-text-muted mb-1.5">
                  Question Statement
                </label>
                <textarea
                  rows={3}
                  placeholder="Enter the MCQ question statement..."
                  value={mcqTitle}
                  onChange={(e) => setMcqTitle(e.target.value)}
                  className="w-full bg-white dark:bg-slate-950 border border-border rounded-xl px-4 py-2.5 text-sm text-text-primary focus:outline-none focus:border-purple-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold uppercase text-text-muted mb-1.5">
                    Difficulty
                  </label>
                  <select
                    value={mcqDifficulty}
                    onChange={(e) => setMcqDifficulty(e.target.value)}
                    className="w-full bg-white dark:bg-slate-950 border border-border rounded-xl px-4 py-2.5 text-sm text-text-primary focus:outline-none focus:border-purple-500"
                  >
                    <option value="Easy">Easy</option>
                    <option value="Medium">Medium</option>
                    <option value="Hard">Hard</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase text-text-muted mb-1.5">
                    Topic Tags
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Array, Time Complexity, OS"
                    value={mcqTopics}
                    onChange={(e) => setMcqTopics(e.target.value)}
                    className="w-full bg-white dark:bg-slate-950 border border-border rounded-xl px-4 py-2.5 text-sm text-text-primary focus:outline-none focus:border-purple-500"
                  />
                </div>
              </div>

              <div className="space-y-3 pt-1">
                <label className="block text-xs font-semibold uppercase text-text-muted">
                  Options (Select Correct Answer)
                </label>
                {OPTION_LETTERS.map((optLetter) => {
                  const isSelected = correctOption === optLetter;
                  return (
                    <div
                      key={optLetter}
                      className={`flex items-center space-x-3 bg-white dark:bg-slate-950 p-2 rounded-xl border transition-colors ${
                        isSelected ? "border-emerald-500/60 ring-1 ring-emerald-500/20" : "border-border"
                      }`}
                    >
                      <input
                        type="radio"
                        name="correctOption"
                        checked={isSelected}
                        onChange={() => setCorrectOption(optLetter)}
                        className="w-4 h-4 text-purple-600 accent-purple-500 cursor-pointer"
                      />
                      <span className="text-sm font-bold text-text-secondary w-6">{optLetter}.</span>
                      <input
                        type="text"
                        placeholder={`Option ${optLetter}`}
                        value={
                          optLetter === "A" ? optionA :
                          optLetter === "B" ? optionB :
                          optLetter === "C" ? optionC : optionD
                        }
                        onChange={(e) => {
                          if (optLetter === "A") setOptionA(e.target.value);
                          if (optLetter === "B") setOptionB(e.target.value);
                          if (optLetter === "C") setOptionC(e.target.value);
                          if (optLetter === "D") setOptionD(e.target.value);
                        }}
                        className="flex-1 bg-transparent text-sm text-text-primary focus:outline-none"
                      />
                      {isSelected && (
                        <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 shrink-0">
                          Correct
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase text-text-muted mb-1.5">
                  Explanation / Editorial (Optional)
                </label>
                <textarea
                  rows={2}
                  placeholder="Explain why the selected option is correct..."
                  value={mcqExplanation}
                  onChange={(e) => setMcqExplanation(e.target.value)}
                  className="w-full bg-white dark:bg-slate-950 border border-border rounded-xl px-4 py-2.5 text-sm text-text-primary focus:outline-none focus:border-purple-500"
                />
              </div>
            </>
          ) : (
            <div className="space-y-4">
              {bulkDrafts.map((q, idx) => (
                <div
                  key={q.id}
                  className="rounded-xl border border-border bg-white dark:bg-slate-950 p-4 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded-md bg-purple-500/15 text-purple-400 text-xs font-bold">
                        Q{idx + 1}
                      </span>
                      <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                        q.hasDetectedCorrectOption
                          ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/20"
                          : "bg-amber-500/10 text-amber-400 border border-amber-500/20"
                      }`}>
                        {q.hasDetectedCorrectOption
                          ? `Marked: Option ${q.correctOption}`
                          : "Verify correct option"}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeDraft(idx)}
                      className="p-1.5 rounded-lg text-text-muted hover:text-rose-400 hover:bg-rose-500/10 transition-colors"
                      title="Remove question"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  <textarea
                    rows={2}
                    value={q.title}
                    onChange={(e) => updateDraft(idx, { title: e.target.value })}
                    placeholder="Question statement..."
                    className="w-full bg-slate-50 dark:bg-slate-900 border border-border rounded-lg px-3 py-2 text-sm text-text-primary focus:outline-none focus:border-purple-500"
                  />

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {OPTION_LETTERS.map((optLetter) => {
                      const optKey = `option${optLetter}` as "optionA" | "optionB" | "optionC" | "optionD";
                      const isSelected = q.correctOption === optLetter;
                      return (
                        <div
                          key={optLetter}
                          className={`flex items-center gap-2 px-2.5 py-2 rounded-lg border text-sm transition-colors ${
                            isSelected
                              ? "border-emerald-500/60 bg-emerald-500/5"
                              : "border-border bg-slate-50 dark:bg-slate-900"
                          }`}
                        >
                          <input
                            type="radio"
                            name={`bulk-correct-${q.id}`}
                            checked={isSelected}
                            onChange={() =>
                              updateDraft(idx, {
                                correctOption: optLetter,
                                hasDetectedCorrectOption: true,
                              })
                            }
                            className="w-3.5 h-3.5 accent-emerald-500 cursor-pointer shrink-0"
                          />
                          <span className="text-xs font-bold text-text-secondary shrink-0">
                            {optLetter}.
                          </span>
                          <input
                            type="text"
                            value={q[optKey]}
                            onChange={(e) => updateDraft(idx, { [optKey]: e.target.value })}
                            placeholder={`Option ${optLetter}`}
                            className="flex-1 min-w-0 bg-transparent text-xs sm:text-sm text-text-primary focus:outline-none"
                          />
                        </div>
                      );
                    })}
                  </div>

                  <input
                    type="text"
                    value={q.explanation}
                    onChange={(e) => updateDraft(idx, { explanation: e.target.value })}
                    placeholder="Explanation (optional)..."
                    className="w-full bg-slate-50 dark:bg-slate-900 border border-border rounded-lg px-3 py-1.5 text-xs text-text-primary focus:outline-none focus:border-purple-500"
                  />
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="flex items-center justify-end space-x-3 pt-4 border-t border-border">
          <button
            onClick={handleCloseModal}
            className="px-4 py-2 rounded-xl text-sm font-semibold text-text-muted hover:text-text-inverse bg-slate-100 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 transition-colors"
          >
            Cancel
          </button>
          {!isBulkMode ? (
            <button
              onClick={onSaveSingle}
              className="px-5 py-2 rounded-xl text-sm font-semibold text-white bg-purple-600 hover:bg-purple-700 transition-colors shadow-lg shadow-purple-600/20"
            >
              Save MCQ Question
            </button>
          ) : (
            <button
              onClick={handleBulkSubmit}
              className="px-5 py-2 rounded-xl text-sm font-semibold text-white bg-purple-600 hover:bg-purple-700 transition-colors shadow-lg shadow-purple-600/20"
            >
              Save All {bulkDrafts.length} MCQ Questions
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
