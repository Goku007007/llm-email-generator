import { Router } from 'express';
import { prisma } from '../index.js';
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import multer from 'multer';
import { extractTextFromPDF } from '../utils/pdfExtractor.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Configure multer for PDF uploads
const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        const uploadsDir = join(__dirname, '..', '..', 'uploads', 'resumes');
        if (!existsSync(uploadsDir)) {
            mkdirSync(uploadsDir, { recursive: true });
        }
        cb(null, uploadsDir);
    },
    filename: (req, file, cb) => {
        const uniqueName = `${Date.now()}-${file.originalname}`;
        cb(null, uniqueName);
    }
});

const upload = multer({
    storage,
    fileFilter: (req, file, cb) => {
        if (file.mimetype === 'application/pdf') {
            cb(null, true);
        } else {
            cb(new Error('Only PDF files allowed'), false);
        }
    },
    limits: { fileSize: 5 * 1024 * 1024 } // 5MB limit
});

const router = Router();

// Get current settings
router.get('/', async (req, res) => {
    try {
        let settings = await prisma.settings.findUnique({
            where: { id: 'settings' },
        });

        if (!settings) {
            settings = await prisma.settings.create({
                data: { id: 'settings' },
            });
        }

        res.json(settings);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Update settings (enhanced for dashboard)
router.put('/', async (req, res) => {
    try {
        const {
            dailyLimit,
            warmupMode,
            warmupDay,
            sendStartHour,
            sendEndHour,
            autoFollowUp,
            followUpDays,
            maxFollowUps,
            userName,
            userSignature,
            emailTemplate,
            llmPrompt,
        } = req.body;

        const settings = await prisma.settings.upsert({
            where: { id: 'settings' },
            update: {
                dailyLimit: dailyLimit !== undefined ? parseInt(dailyLimit) : undefined,
                warmupMode: warmupMode !== undefined ? warmupMode : undefined,
                warmupDay: warmupDay !== undefined ? parseInt(warmupDay) : undefined,
                sendStartHour: sendStartHour !== undefined ? parseInt(sendStartHour) : undefined,
                sendEndHour: sendEndHour !== undefined ? parseInt(sendEndHour) : undefined,
                autoFollowUp: autoFollowUp !== undefined ? autoFollowUp : undefined,
                followUpDays: followUpDays !== undefined ? parseInt(followUpDays) : undefined,
                maxFollowUps: maxFollowUps !== undefined ? parseInt(maxFollowUps) : undefined,
                userName: userName !== undefined ? userName : undefined,
                userSignature: userSignature !== undefined ? userSignature : undefined,
                emailTemplate: emailTemplate !== undefined ? emailTemplate : undefined,
                llmPrompt: llmPrompt !== undefined ? llmPrompt : undefined,
            },
            create: {
                id: 'settings',
                dailyLimit: dailyLimit ? parseInt(dailyLimit) : 100,
            },
        });

        res.json(settings);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// PATCH settings (legacy support)
router.patch('/', async (req, res) => {
    try {
        const { emailTemplate, llmPrompt, dailyLimit } = req.body;

        const settings = await prisma.settings.upsert({
            where: { id: 'settings' },
            update: {
                emailTemplate,
                llmPrompt,
                dailyLimit: dailyLimit ? parseInt(dailyLimit) : undefined,
            },
            create: {
                id: 'settings',
                emailTemplate,
                llmPrompt,
                dailyLimit: dailyLimit ? parseInt(dailyLimit) : 80,
            },
        });

        res.json(settings);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// ============================================
// MULTI-RESUME MANAGEMENT
// ============================================

// Get all resumes
router.get('/resumes', async (req, res) => {
    try {
        const resumes = await prisma.resume.findMany({
            orderBy: { order: 'asc' },
        });
        res.json(resumes);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Get single resume
router.get('/resumes/:id', async (req, res) => {
    try {
        const resume = await prisma.resume.findUnique({
            where: { id: req.params.id },
        });
        if (!resume) {
            return res.status(404).json({ error: 'Resume not found' });
        }
        res.json(resume);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Create new resume (supports both multipart and base64 uploads)
router.post('/resumes', upload.single('pdf'), async (req, res) => {
    try {
        const { name, description, textContent, fileContent, fileName } = req.body;

        if (!name) {
            return res.status(400).json({ error: 'Resume name is required' });
        }

        // Get next order number
        const lastResume = await prisma.resume.findFirst({
            orderBy: { order: 'desc' },
        });
        const order = (lastResume?.order || 0) + 1;

        let pdfPath = null;
        let pdfFileName = null;
        let pdfSize = null;
        let extractedText = textContent || '';

        // Handle multer upload (multipart form)
        if (req.file) {
            pdfPath = req.file.path;
            pdfFileName = 'Gokul_Nandakumar_Resume.pdf';  // Always use this name for email attachments
            pdfSize = req.file.size;

            // Extract text from PDF
            const pdfBuffer = readFileSync(req.file.path);
            extractedText = await extractTextFromPDF(pdfBuffer) || '';
        }
        // Handle base64 upload (legacy)
        else if (fileContent && fileName) {
            const resumesDir = join(__dirname, '..', '..', 'uploads', 'resumes');
            if (!existsSync(resumesDir)) {
                mkdirSync(resumesDir, { recursive: true });
            }

            const buffer = Buffer.from(fileContent, 'base64');
            pdfPath = join(resumesDir, `${Date.now()}_${fileName}`);
            pdfFileName = 'Gokul_Nandakumar_Resume.pdf';  // Always use this name for email attachments
            pdfSize = buffer.length;

            writeFileSync(pdfPath, buffer);

            // Extract text from PDF
            if (fileName.toLowerCase().endsWith('.pdf')) {
                extractedText = await extractTextFromPDF(buffer) || '';
            } else {
                extractedText = buffer.toString('utf-8');
            }
        }

        const resume = await prisma.resume.create({
            data: {
                name,
                description: description || null,
                pdfPath,
                pdfFileName,
                pdfSize,
                textContent: extractedText,
                order,
                isActive: order === 1, // First resume is active by default
            },
        });

        res.status(201).json(resume);
    } catch (err) {
        console.error('Resume creation error:');
        console.error('Error message:', err.message);
        console.error('Error stack:', err.stack);
        console.error('Request body:', req.body);
        res.status(500).json({ error: err.message });
    }
});

// Update resume
router.put('/resumes/:id', async (req, res) => {
    try {
        const { name, description, textContent, isActive } = req.body;

        const resume = await prisma.resume.update({
            where: { id: req.params.id },
            data: {
                name,
                description,
                textContent,
                isActive,
            },
        });

        res.json(resume);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Delete resume
router.delete('/resumes/:id', async (req, res) => {
    try {
        await prisma.resume.delete({
            where: { id: req.params.id },
        });
        res.json({ success: true });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// ============================================
// LEGACY SINGLE RESUME (for backward compat)
// ============================================

// Upload resume (base64 encoded)
router.post('/resume', async (req, res) => {
    try {
        const { filename, content } = req.body;

        if (!filename || !content) {
            return res.status(400).json({ error: 'Filename and content are required' });
        }

        // Create data/resumes directory if it doesn't exist
        const resumesDir = join(__dirname, '..', '..', 'data', 'resumes');
        if (!existsSync(resumesDir)) {
            mkdirSync(resumesDir, { recursive: true });
        }

        // Decode base64 and save file
        const buffer = Buffer.from(content, 'base64');
        const filepath = join(resumesDir, filename);
        writeFileSync(filepath, buffer);

        // Extract text from PDF
        let resumeText = '';
        if (filename.toLowerCase().endsWith('.pdf')) {
            try {
                resumeText = await extractTextFromPDF(buffer) || 'Error extracting text from PDF';
            } catch (pdfErr) {
                console.error('PDF parse error:', pdfErr);
                resumeText = 'Error extracting text from PDF';
            }
        } else {
            resumeText = buffer.toString('utf-8');
        }

        // Save to settings
        const settings = await prisma.settings.upsert({
            where: { id: 'settings' },
            update: {
                resumePath: filepath,
                resumeText,
            },
            create: {
                id: 'settings',
                resumePath: filepath,
                resumeText,
            },
        });

        res.json({
            success: true,
            path: filepath,
            textLength: resumeText.length,
            textPreview: resumeText.slice(0, 500) + '...',
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Get resume text
router.get('/resume', async (req, res) => {
    try {
        const settings = await prisma.settings.findUnique({
            where: { id: 'settings' },
        });

        if (!settings?.resumeText) {
            return res.status(404).json({ error: 'No resume uploaded' });
        }

        res.json({
            path: settings.resumePath,
            text: settings.resumeText,
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Download resume PDF
router.get('/resumes/:id/download', async (req, res) => {
    try {
        const resume = await prisma.resume.findUnique({
            where: { id: req.params.id },
        });

        if (!resume || !resume.pdfPath) {
            return res.status(404).json({ error: 'Resume PDF not found' });
        }

        res.download(resume.pdfPath, resume.pdfFileName || 'resume.pdf');
    } catch (err) {
        console.error('Download resume error:', err);
        res.status(500).json({ error: err.message });
    }
});

// View resume PDF inline (for browser viewing)
router.get('/resumes/:id/pdf', async (req, res) => {
    try {
        const resume = await prisma.resume.findUnique({
            where: { id: req.params.id },
        });

        if (!resume || !resume.pdfPath) {
            return res.status(404).json({ error: 'Resume PDF not found' });
        }

        // Send PDF with inline disposition for browser viewing
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `inline; filename="${resume.pdfFileName || 'resume.pdf'}"`);
        res.sendFile(resume.pdfPath);
    } catch (err) {
        console.error('View PDF error:', err);
        res.status(500).json({ error: err.message });
    }
});

export default router;
