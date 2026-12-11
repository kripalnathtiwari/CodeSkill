import express, { Request, Response, NextFunction } from 'express';
import multer from 'multer';
import { uploadResume, uploadJobDescription, triggerAnalysis, getAnalysis, getHistory } from '../controllers/atsController';
import { authenticateJWT } from '../middlewares/authMiddleware';

const router = express.Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 }, // 10 MB limit
});

const handleResumeUpload = (req: Request, res: Response, next: NextFunction) => {
  upload.single('resume')(req, res, (err: any) => {
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(400).json({ error: 'Resume file is too large. Maximum allowed size is 10MB.' });
      }
      return res.status(400).json({ error: err.message });
    }
    if (err) {
      return res.status(400).json({ error: err.message || 'Failed to receive uploaded file.' });
    }
    next();
  });
};

// Protect all ATS routes
router.use(authenticateJWT);

router.post('/upload-resume', handleResumeUpload, uploadResume);
router.post('/upload-job', uploadJobDescription);
router.post('/analyze', triggerAnalysis);
router.get('/analysis/:id', getAnalysis);
router.get('/history', getHistory);

export default router;
