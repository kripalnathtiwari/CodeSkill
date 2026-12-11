import { Request, Response } from 'express';
import prisma from '../config/db';
import { atsQueue } from '../jobs/queues/atsQueue';
import { runAtsAnalysisById } from '../jobs/processors/atsProcessor';
import { GENERAL_ATS_JD_SENTINEL } from '../services/ats/AtsAnalysisService';
import { PdfParserService } from '../services/ats/PdfParserService';
import { uploadMedia } from '../services/cloudinaryService';
import { isQueueRedisConfigured } from '../lib/redis';

const ALLOWED_EXTENSIONS = new Set(['pdf', 'docx', 'doc', 'txt', 'json']);

const hasCloudinaryConfig = (): boolean =>
  Boolean(
    process.env.CLOUDINARY_CLOUD_NAME &&
      process.env.CLOUDINARY_API_KEY &&
      process.env.CLOUDINARY_API_SECRET
  );

const checkActiveAtsWorkers = async (timeoutMs = 1200): Promise<number> => {
  if (!isQueueRedisConfigured()) return 0;
  try {
    const count = await Promise.race<number>([
      atsQueue.getWorkersCount(),
      new Promise<number>((resolve) => setTimeout(() => resolve(0), timeoutMs)),
    ]);
    return Number.isFinite(count) ? count : 0;
  } catch {
    return 0;
  }
};

export const uploadResume = async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user?.id;
    if (!userId) return res.status(401).json({ error: 'Unauthorized' });

    if (!req.file) {
      return res.status(400).json({ error: 'No file uploaded' });
    }

    const fileExt = req.file.originalname.split('.').pop()?.toLowerCase() || '';
    if (!ALLOWED_EXTENSIONS.has(fileExt)) {
      return res.status(400).json({
        error: 'Unsupported file format. Please upload a PDF, DOCX, DOC, TXT, or JSON resume.',
      });
    }

    const clientFallbackText =
      typeof req.body?.extractedText === 'string' ? req.body.extractedText.trim() : '';

    let extractedText = '';
    try {
      const parsed = await PdfParserService.parseResumeBuffer(req.file.buffer, fileExt);
      extractedText = (parsed.text || '').trim();
    } catch (parseErr) {
      console.warn('Server resume parse warning:', parseErr instanceof Error ? parseErr.message : parseErr);
    }

    if (!extractedText && clientFallbackText) {
      extractedText = clientFallbackText;
    }

    // Upload to Cloudinary only if configured; never block ATS analysis on storage failure
    let fileUrl: string | null = null;
    if (hasCloudinaryConfig()) {
      try {
        const result = await uploadMedia(req.file.buffer, 'lms/pdfs/resumes', 'raw', req.file.originalname);
        fileUrl = result.secure_url;
      } catch (storageErr) {
        console.warn('Cloudinary resume upload failed (continuing without fileUrl):', storageErr instanceof Error ? storageErr.message : storageErr);
      }
    }

    const resume = await prisma.resume.create({
      data: {
        userId,
        fileName: req.file.originalname,
        extractedText,
        fileUrl,
      },
    });

    res.status(201).json({
      message: 'Resume uploaded successfully',
      resumeId: resume.id,
      fileName: resume.fileName,
      extractedLength: extractedText.length,
    });
  } catch (error) {
    console.error('Resume upload error:', error);
    res.status(500).json({
      error: 'Failed to upload resume',
      details: error instanceof Error ? error.message : String(error),
    });
  }
};

export const uploadJobDescription = async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user?.id;
    if (!userId) return res.status(401).json({ error: 'Unauthorized' });

    const rawContent = typeof req.body?.content === 'string' ? req.body.content.trim() : '';
    const title =
      typeof req.body?.title === 'string' && req.body.title.trim()
        ? req.body.title.trim()
        : rawContent
        ? 'Target Job Description'
        : 'General ATS Readiness Review';

    const content = rawContent || GENERAL_ATS_JD_SENTINEL;

    const jd = await prisma.jobDescription.create({
      data: {
        userId,
        content,
        title,
      },
    });

    res.status(201).json({ message: 'Job Description saved', jobDescriptionId: jd.id });
  } catch (error) {
    console.error('JD upload error:', error);
    res.status(500).json({
      error: 'Failed to save job description',
      details: error instanceof Error ? error.message : String(error),
    });
  }
};

export const triggerAnalysis = async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user?.id;
    if (!userId) return res.status(401).json({ error: 'Unauthorized' });

    const { resumeId } = req.body;
    let { jobDescriptionId } = req.body;

    if (!resumeId) {
      return res.status(400).json({ error: 'Missing resumeId' });
    }

    const resume = await prisma.resume.findFirst({ where: { id: resumeId, userId } });
    if (!resume) {
      return res.status(404).json({ error: 'Resume not found' });
    }

    let jd = jobDescriptionId
      ? await prisma.jobDescription.findFirst({ where: { id: jobDescriptionId, userId } })
      : null;

    if (!jd) {
      jd = await prisma.jobDescription.create({
        data: {
          userId,
          content: GENERAL_ATS_JD_SENTINEL,
          title: 'General ATS Readiness Review',
        },
      });
      jobDescriptionId = jd.id;
    }

    // Reuse an already-completed analysis only if it isn't stale? For PENDING/PROCESSING, prevent duplicates
    const existingAnalysis = await prisma.atsAnalysis.findFirst({
      where: {
        userId,
        resumeId,
        jobDescriptionId,
        status: { in: ['PENDING', 'PROCESSING'] },
      },
    });

    const analysis =
      existingAnalysis ||
      (await prisma.atsAnalysis.create({
        data: {
          userId,
          resumeId,
          jobDescriptionId,
          status: 'PENDING',
        },
      }));

    // If no active BullMQ worker is attached (or Redis is unavailable), run analysis inline immediately
    const activeWorkers = await checkActiveAtsWorkers();
    if (activeWorkers > 0) {
      try {
        const jobId = `ats-${analysis.id}`;
        await Promise.race([
          atsQueue.add(
            'ats-analysis',
            {
              analysisId: analysis.id,
              resumeId,
              jobDescriptionId,
            },
            { jobId }
          ),
          new Promise((_, reject) => setTimeout(() => reject(new Error('Queue enqueue timed out')), 2500)),
        ]);

        return res.status(202).json({
          message: 'Analysis started',
          analysisId: analysis.id,
          status: analysis.status,
        });
      } catch (queueErr) {
        console.warn('ATS queue enqueue failed, running inline analysis:', queueErr instanceof Error ? queueErr.message : queueErr);
      }
    }

    const completed = await runAtsAnalysisById(analysis.id);
    return res.status(200).json({
      message: 'Analysis completed',
      analysisId: completed.id,
      status: completed.status,
      analysis: completed,
    });
  } catch (error) {
    console.error('Trigger analysis error:', error);
    res.status(500).json({
      error: 'Failed to analyze resume',
      details: error instanceof Error ? error.message : String(error),
    });
  }
};

export const getAnalysis = async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user?.id;
    const { id } = req.params;

    if (!userId) return res.status(401).json({ error: 'Unauthorized' });

    let analysis = await prisma.atsAnalysis.findFirst({
      where: { id, userId },
      include: {
        resume: { select: { fileName: true } },
        jobDescription: { select: { title: true } },
      },
    });

    if (!analysis) return res.status(404).json({ error: 'Analysis not found' });

    // Safety net: if a queued job stayed PENDING for >4s without a worker picking it up, execute inline
    if (
      analysis.status === 'PENDING' &&
      Date.now() - new Date(analysis.createdAt).getTime() > 4000
    ) {
      try {
        analysis = await runAtsAnalysisById(analysis.id);
      } catch (inlineErr) {
        analysis =
          (await prisma.atsAnalysis.findFirst({
            where: { id, userId },
            include: {
              resume: { select: { fileName: true } },
              jobDescription: { select: { title: true } },
            },
          })) || analysis;
      }
    }

    res.status(200).json(analysis);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch analysis' });
  }
};

export const getHistory = async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user?.id;
    if (!userId) return res.status(401).json({ error: 'Unauthorized' });

    const history = await prisma.atsAnalysis.findMany({
      where: { userId },
      include: {
        resume: { select: { fileName: true } },
        jobDescription: { select: { title: true, content: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    res.status(200).json(history);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch history' });
  }
};
