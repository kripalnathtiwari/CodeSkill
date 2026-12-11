import { Job } from 'bullmq';
import { AtsAnalysisService, GENERAL_ATS_JD_SENTINEL } from '../../services/ats/AtsAnalysisService';
import prisma from '../../config/db';
import logger from '../../config/logger';

const activeAnalyses = new Set<string>();

/**
 * Computes ATS scores, matched/missing keywords, and improvement suggestions for a persisted AtsAnalysis record.
 * Safe to call from either BullMQ worker or inline controller fallback (idempotent & concurrency-guarded).
 */
export async function runAtsAnalysisById(analysisId: string) {
  const existing = await prisma.atsAnalysis.findUnique({
    where: { id: analysisId },
    include: {
      resume: { select: { id: true, fileName: true, extractedText: true } },
      jobDescription: { select: { id: true, title: true, content: true } },
    },
  });

  if (!existing) {
    throw new Error('ATS analysis record not found');
  }

  if (existing.status === 'COMPLETED') {
    return existing;
  }

  if (activeAnalyses.has(analysisId)) {
    return existing;
  }

  activeAnalyses.add(analysisId);

  try {
    await prisma.atsAnalysis.update({
      where: { id: analysisId },
      data: { status: 'PROCESSING', errorMessage: null },
    });

    const resume = existing.resume;
    const jd = existing.jobDescription;
    if (!resume || !jd) {
      throw new Error('Resume or Job Description not found');
    }

    const resumeText = (resume.extractedText || '').trim();
    const jdText = (jd.content || '').trim();
    const isGeneralReview = !jdText || jdText === GENERAL_ATS_JD_SENTINEL;

    // Extract structured resume & JD details (OpenAI with deterministic fallback)
    const resumeData = await AtsAnalysisService.extractResumeDetails(resumeText);
    const jdData = isGeneralReview
      ? { keywords: [] }
      : await AtsAnalysisService.extractJdDetails(jdText);

    await prisma.resume.update({
      where: { id: resume.id },
      data: { parsedData: resumeData as any },
    });

    if (!isGeneralReview) {
      await prisma.jobDescription.update({
        where: { id: jd.id },
        data: { extractedKeywords: jdData.keywords },
      });
    }

    const normalizedResumeText = resumeText.toLowerCase();
    const resumeSkills = (resumeData.skills || []).map((s: string) => s.toLowerCase());
    const foundSections = (resumeData.sections || []).map((s: string) => s.toLowerCase());

    let matchedKeywords: string[] = [];
    let missingKeywords: string[] = [];
    let keywordMatchScore = 0;
    let semanticMatchScore = 0;

    if (isGeneralReview) {
      // General ATS Readiness mode (no target JD pasted)
      matchedKeywords = Array.from(new Set(resumeData.skills || []));
      const recommendedSignals = ['Summary', 'Skills', 'Experience', 'Education', 'Projects'];
      missingKeywords = recommendedSignals.filter(
        (sec) => !foundSections.some((fs) => fs.includes(sec.toLowerCase()))
      );

      keywordMatchScore = resumeText.length < 80
        ? 20
        : Math.min(100, Math.round(45 + Math.min(matchedKeywords.length, 11) * 5));

      const hasMetrics = /\b\d+(\.\d+)?\s*(%|x|ms|s|users|requests|projects|clients|k\b|m\b)/i.test(resumeText);
      const hasLinks = /(github\.com|linkedin\.com|https?:\/\/)/i.test(resumeText);
      semanticMatchScore = resumeText.length < 80
        ? 25
        : Math.min(100, 55 + (hasMetrics ? 20 : 0) + (hasLinks ? 15 : 0) + (resumeData.experience.length > 0 ? 10 : 0));
    } else {
      const jdKeywords = Array.from(
        new Set((jdData.keywords || []).map((k: string) => k.trim()).filter(Boolean))
      );

      matchedKeywords = jdKeywords.filter((kw) => {
        const lowerKw = kw.toLowerCase();
        return (
          resumeSkills.some((s) => s.includes(lowerKw) || lowerKw.includes(s)) ||
          normalizedResumeText.includes(lowerKw)
        );
      });
      missingKeywords = jdKeywords.filter((kw) => !matchedKeywords.includes(kw));

      keywordMatchScore = jdKeywords.length > 0
        ? Math.round((matchedKeywords.length / jdKeywords.length) * 100)
        : Math.min(100, 50 + Math.min(resumeSkills.length, 10) * 5);

      const resumeEmbed = await AtsAnalysisService.generateEmbedding(
        `${resumeSkills.join(' ')} ${resumeText.substring(0, 3000)}`
      );
      const jdEmbed = await AtsAnalysisService.generateEmbedding(
        `${jdKeywords.join(' ')} ${jdText.substring(0, 3000)}`
      );
      const semanticSimilarity = AtsAnalysisService.cosineSimilarity(resumeEmbed, jdEmbed);
      semanticMatchScore = Math.max(0, Math.min(100, Math.round(semanticSimilarity * 100)));
    }

    // Formatting, Experience & Grammar heuristics based on actual CV content
    const requiredSections = ['summary', 'experience', 'education', 'skills'];
    const missingSections = requiredSections.filter(
      (s) => !foundSections.some((fs) => fs.includes(s))
    );

    const hasContact = Boolean(resumeData.email || resumeData.phone);
    const wordCount = resumeText ? resumeText.split(/\s+/).filter(Boolean).length : 0;

    const formattingIssues: string[] = [];
    if (wordCount < 60) {
      formattingIssues.push('Very low extractable text detected (your PDF may be image-based or scanned)');
    }
    for (const sec of missingSections) {
      formattingIssues.push(`Missing recommended section: ${sec.charAt(0).toUpperCase() + sec.slice(1)}`);
    }
    if (!hasContact) {
      formattingIssues.push('Contact email or phone number not clearly detected in plain text');
    }

    const formattingScore = wordCount < 60
      ? 25
      : Math.max(20, Math.min(100, 100 - missingSections.length * 15 - (hasContact ? 0 : 10)));

    const actionVerbCount = (
      resumeText.match(/\b(built|developed|designed|implemented|created|led|optimized|improved|architected|managed|delivered|launched|engineered)\b/gi) || []
    ).length;

    const experienceScore = wordCount < 60
      ? 20
      : Math.min(
          100,
          (resumeData.experience?.length > 0 ? 60 : 35) +
            Math.min(actionVerbCount * 5, 25) +
            (resumeData.education?.length > 0 ? 15 : 0)
        );

    const grammarScore = wordCount < 60
      ? 35
      : Math.min(
          100,
          70 +
            (wordCount >= 180 ? 15 : 5) +
            (actionVerbCount >= 3 ? 10 : 0) +
            (hasContact ? 5 : 0)
        );

    const overallScore = Math.max(
      0,
      Math.min(
        100,
        Math.round(
          keywordMatchScore * 0.35 +
            semanticMatchScore * 0.25 +
            experienceScore * 0.18 +
            formattingScore * 0.14 +
            grammarScore * 0.08
        )
      )
    );

    const suggestions = await AtsAnalysisService.generateSuggestions(
      resumeText,
      jdText,
      missingKeywords,
      resumeData
    );

    const completed = await prisma.atsAnalysis.update({
      where: { id: analysisId },
      data: {
        status: 'COMPLETED',
        overallScore,
        keywordMatchScore,
        semanticMatchScore,
        formattingScore,
        experienceScore,
        grammarScore,
        matchedKeywords,
        missingKeywords,
        aiSuggestions: suggestions,
        formattingIssues,
      },
      include: {
        resume: { select: { fileName: true } },
        jobDescription: { select: { title: true } },
      },
    });

    logger.info(`[ATS] Analysis ${analysisId} completed. Score: ${overallScore}`);
    return completed;
  } catch (error: any) {
    logger.error(`[ATS] Analysis ${analysisId} failed: ${error.message}`);
    await prisma.atsAnalysis.update({
      where: { id: analysisId },
      data: {
        status: 'FAILED',
        errorMessage: error.message || 'Unknown error occurred during analysis.',
      },
    });
    throw error;
  } finally {
    activeAnalyses.delete(analysisId);
  }
}

export async function processAtsAnalysis(job: Job) {
  const { analysisId } = job.data;
  return runAtsAnalysisById(analysisId);
}
