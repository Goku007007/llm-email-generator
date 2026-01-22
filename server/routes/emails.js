import { Router } from 'express';
import { prisma } from '../index.js';
import { composeEmail } from '../services/emailComposer.js';
import { sendEmail } from '../services/emailSender.js';
import { canSendMore, recordEmailSent } from '../services/scheduler.js';
import { writeFileSync, unlinkSync, existsSync, mkdirSync } from 'fs';
import { join, extname } from 'path';

const router = Router();

// Get all emails with optional filters
router.get('/', async (req, res) => {
    try {
        const { status, contactId, limit = 50, offset = 0 } = req.query;

        const where = {};
        if (status) {
            // Handle comma-separated status values
            const statuses = status.split(',').map(s => s.trim());
            if (statuses.length > 1) {
                where.status = { in: statuses };
            } else {
                where.status = status;
            }
        }
        if (contactId) where.contactId = contactId;

        const [emails, total] = await Promise.all([
            prisma.email.findMany({
                where,
                orderBy: { createdAt: 'desc' },
                take: parseInt(limit),
                skip: parseInt(offset),
                include: {
                    contact: {
                        select: { id: true, name: true, email: true, company: true, role: true, targetRole: true },
                    },
                    resume: {
                        select: { id: true, name: true, pdfFileName: true, pdfPath: true },
                    },
                    attachments: {
                        select: { id: true, fileName: true, fileType: true, fileSize: true },
                    },
                },
            }),
            prisma.email.count({ where }),
        ]);

        res.json({ emails, total });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Get single email
router.get('/:id', async (req, res) => {
    try {
        const email = await prisma.email.findUnique({
            where: { id: req.params.id },
            include: { contact: true },
        });

        if (!email) {
            return res.status(404).json({ error: 'Email not found' });
        }

        res.json(email);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Generate email draft for a contact
router.post('/generate', async (req, res) => {
    try {
        const { contactId, customPrompt } = req.body;

        const contact = await prisma.contact.findUnique({
            where: { id: contactId },
        });

        if (!contact) {
            return res.status(404).json({ error: 'Contact not found' });
        }

        // Get settings for resume and template
        const settings = await prisma.settings.findUnique({
            where: { id: 'settings' },
        });

        if (!settings?.resumeText) {
            return res.status(400).json({
                error: 'Please upload your resume first in Settings'
            });
        }

        const result = await composeEmail({
            contactName: contact.name,
            contactRole: contact.role,
            contactEmail: contact.email,
            company: contact.company,
            targetRole: contact.role,
            jobDescription: contact.jobDescription || '',
            resumeText: settings.resumeText,
            senderName: settings.yourName,
            senderLinkedIn: settings.yourLinkedIn,
        });

        // Save as draft
        const email = await prisma.email.create({
            data: {
                contactId,
                subject: result.subject,
                body: result.body,
                bodyHtml: result.bodyHtml,
                resumePath: settings.resumePath,
                status: 'draft',
            },
        });

        // Update contact status
        await prisma.contact.update({
            where: { id: contactId },
            data: { status: 'draft_ready' },
        });

        res.json(email);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Update email draft
router.patch('/:id', async (req, res) => {
    try {
        const { subject, body, bodyHtml } = req.body;

        // Build update data - regenerate bodyHtml if body is provided but bodyHtml isn't
        const updateData = {};
        if (subject !== undefined) updateData.subject = subject;
        if (body !== undefined) {
            updateData.body = body;
            // Regenerate HTML from body text using mobile-responsive formatting
            const { formatPlainMobileEmail } = await import('../utils/emailWrapping.js');
            updateData.bodyHtml = bodyHtml || formatPlainMobileEmail(body);
        }
        if (bodyHtml !== undefined && body === undefined) {
            updateData.bodyHtml = bodyHtml;
        }

        const email = await prisma.email.update({
            where: { id: req.params.id },
            data: updateData,
        });

        res.json(email);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Send an email immediately
router.post('/:id/send', async (req, res) => {
    try {
        const email = await prisma.email.findUnique({
            where: { id: req.params.id },
            include: {
                contact: true,
                resume: true,
                attachments: true,  // Include additional attachments
            },
        });

        if (!email) {
            return res.status(404).json({ error: 'Email not found' });
        }

        if (!email.contact.email) {
            return res.status(400).json({
                error: 'Contact does not have an email address'
            });
        }

        // Check daily limit
        const canSend = await canSendMore();
        if (!canSend.canSend) {
            return res.status(429).json({
                error: `Daily limit reached (${canSend.sent}/${canSend.limit}). Try again tomorrow.`,
                sent: canSend.sent,
                limit: canSend.limit,
            });
        }

        // Update status to sending
        await prisma.email.update({
            where: { id: req.params.id },
            data: { status: 'sending' },
        });

        try {
            // Get resume path from the resume relation (same as emailWorker)
            const resumePath = email.resume?.pdfPath || null;

            if (resumePath) {
                console.log(`📎 Attaching resume: ${resumePath}`);
            }

            if (email.attachments?.length > 0) {
                console.log(`📎 Attaching ${email.attachments.length} additional file(s)`);
            }

            const result = await sendEmail({
                to: email.contact.email,
                subject: email.subject,
                body: email.body,
                bodyHtml: email.bodyHtml,
                resumePath: resumePath,
                resumeFileName: email.resume?.pdfFileName || null,  // Pass the filename from database
                additionalAttachments: email.attachments || [],  // Pass additional attachments
            });

            // Update email as sent
            await prisma.email.update({
                where: { id: req.params.id },
                data: {
                    status: 'sent',
                    sentAt: new Date(),
                },
            });

            // Update contact status
            await prisma.contact.update({
                where: { id: email.contactId },
                data: { status: 'sent' },
            });

            // Record email sent
            await recordEmailSent(true);

            res.json({ success: true, messageId: result.messageId });
        } catch (sendErr) {
            // Update email as failed
            await prisma.email.update({
                where: { id: req.params.id },
                data: {
                    status: 'failed',
                    errorMessage: sendErr.message,
                },
            });

            throw sendErr;
        }
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Resend a failed email (optionally with a new email address)
router.post('/:id/resend', async (req, res) => {
    try {
        const { newEmail } = req.body;

        const email = await prisma.email.findUnique({
            where: { id: req.params.id },
            include: {
                contact: true,
                resume: true,
                attachments: true,
            },
        });

        if (!email) {
            return res.status(404).json({ error: 'Email not found' });
        }

        // If a new email is provided, update the contact's email
        if (newEmail && newEmail !== email.contact?.email) {
            await prisma.contact.update({
                where: { id: email.contactId },
                data: { email: newEmail },
            });
            // Refresh contact data
            email.contact.email = newEmail;
        }

        if (!email.contact?.email) {
            return res.status(400).json({
                error: 'Contact does not have an email address'
            });
        }

        // Check daily limit
        const canSend = await canSendMore();
        if (!canSend.canSend) {
            return res.status(429).json({
                error: `Daily limit reached (${canSend.sent}/${canSend.limit}). Try again tomorrow.`,
                sent: canSend.sent,
                limit: canSend.limit,
            });
        }

        // Reset status to sending and clear error message
        await prisma.email.update({
            where: { id: req.params.id },
            data: {
                status: 'sending',
                errorMessage: null,
            },
        });

        try {
            // Get resume path from the resume relation
            const resumePath = email.resume?.pdfPath || null;

            if (resumePath) {
                console.log(`📎 Attaching resume: ${resumePath}`);
            }

            if (email.attachments?.length > 0) {
                console.log(`📎 Attaching ${email.attachments.length} additional file(s)`);
            }

            const result = await sendEmail({
                to: email.contact.email,
                subject: email.subject,
                body: email.body,
                bodyHtml: email.bodyHtml,
                resumePath: resumePath,
                resumeFileName: email.resume?.pdfFileName || null,
                additionalAttachments: email.attachments || [],
            });

            // Update email as sent
            await prisma.email.update({
                where: { id: req.params.id },
                data: {
                    status: 'sent',
                    sentAt: new Date(),
                },
            });

            // Update contact status
            await prisma.contact.update({
                where: { id: email.contactId },
                data: { status: 'sent' },
            });

            // Record email sent
            await recordEmailSent(true);

            res.json({ success: true, messageId: result.messageId });
        } catch (sendErr) {
            // Update email as failed again
            await prisma.email.update({
                where: { id: req.params.id },
                data: {
                    status: 'failed',
                    errorMessage: sendErr.message,
                },
            });

            throw sendErr;
        }
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Schedule email for later
router.post('/:id/schedule', async (req, res) => {
    try {
        const { scheduledAt } = req.body;

        const email = await prisma.email.update({
            where: { id: req.params.id },
            data: {
                status: 'scheduled',
                scheduledAt: new Date(scheduledAt),
            },
        });

        res.json(email);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Delete email
router.delete('/:id', async (req, res) => {
    try {
        await prisma.email.delete({
            where: { id: req.params.id },
        });
        res.json({ success: true });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Compose email (for manual mode - doesn't require contactId)
router.post('/compose', async (req, res) => {
    try {
        const { contactName, contactRole, company, targetRole, jobDescription, resumeId } = req.body;

        if (!contactName || !company || !targetRole) {
            return res.status(400).json({ error: 'Contact name, company, and target role are required' });
        }

        // Get resume text if resumeId provided
        let resumeText = '';
        if (resumeId) {
            const resume = await prisma.resume.findUnique({ where: { id: resumeId } });
            if (resume) {
                resumeText = resume.textContent || '';
            }
        }

        // Fallback to settings resume if no specific resume
        if (!resumeText) {
            const settings = await prisma.settings.findUnique({ where: { id: 'settings' } });
            resumeText = settings?.resumeText || '';
        }

        const result = await composeEmail({
            contactName,
            contactRole,
            contactEmail: null, // Not provided in this route
            company,
            targetRole,
            jobDescription: jobDescription || '',
            resumeText,
            senderName: null, // Will use env default
            senderLinkedIn: null, // Will use env default
        });

        res.json(result);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Add email to queue as draft (for Email Generator)
router.post('/add-to-queue', async (req, res) => {
    try {
        const { to, subject, body, bodyHtml, contactData, resumeId } = req.body;

        // DEBUG: Log what we received
        console.log('🔍 /add-to-queue endpoint - resumeId received:', resumeId);
        console.log('🔍 /add-to-queue endpoint - Full request body:', JSON.stringify(req.body, null, 2));

        if (!to || !subject || !body) {
            return res.status(400).json({ error: 'To, subject, and body are required' });
        }

        // Create or update contact
        let contact = await prisma.contact.findFirst({
            where: { email: to },
        });

        if (!contact && contactData) {
            // Create new contact
            contact = await prisma.contact.create({
                data: {
                    name: `${contactData.firstName} ${contactData.lastName}`,
                    firstName: contactData.firstName,
                    lastName: contactData.lastName,
                    company: contactData.company,
                    email: to,
                    role: contactData.theirRole || 'Unknown',
                    targetRole: contactData.targetRole,
                    status: 'email_found',
                    source: 'manual',
                },
            });
        } else if (contact && contactData) {
            // Update existing contact with new data
            contact = await prisma.contact.update({
                where: { id: contact.id },
                data: {
                    name: `${contactData.firstName} ${contactData.lastName}`,
                    firstName: contactData.firstName,
                    lastName: contactData.lastName,
                    company: contactData.company,
                    role: contactData.theirRole || 'Unknown',
                    targetRole: contactData.targetRole,
                },
            });
        }

        if (!contact) {
            return res.status(400).json({ error: 'Could not create contact' });
        }

        // Format the body HTML using the same mobile-responsive formatter as AI-generated emails
        const { formatPlainMobileEmail } = await import('../utils/emailWrapping.js');
        const formattedBodyHtml = bodyHtml || formatPlainMobileEmail(body);

        // Create email as DRAFT (no scheduledAt)
        const email = await prisma.email.create({
            data: {
                contactId: contact.id,
                subject,
                body,
                bodyHtml: formattedBodyHtml,
                status: 'draft',
                resumeId: resumeId || null,
            },
        });

        // Update contact status
        await prisma.contact.update({
            where: { id: contact.id },
            data: { status: 'draft_ready' },
        });

        res.json({ email });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Schedule email (for manual mode)
router.post('/schedule', async (req, res) => {
    try {
        const { to, subject, body, bodyHtml, contactData, resumeId } = req.body;

        // DEBUG: Log what we received
        console.log('🔍 /schedule endpoint - resumeId received:', resumeId);
        console.log('🔍 /schedule endpoint - resumeId type:', typeof resumeId);
        console.log('🔍 /schedule endpoint - Full request body:', JSON.stringify(req.body, null, 2));

        if (!to || !subject || !body) {
            return res.status(400).json({ error: 'To, subject, and body are required' });
        }

        // Create or update contact
        let contact = await prisma.contact.findFirst({
            where: { email: to },
        });

        if (!contact && contactData) {
            // Create new contact
            contact = await prisma.contact.create({
                data: {
                    name: `${contactData.firstName} ${contactData.lastName}`,
                    firstName: contactData.firstName,
                    lastName: contactData.lastName,
                    company: contactData.company,
                    email: to,
                    role: contactData.theirRole || 'Unknown',
                    targetRole: contactData.targetRole,
                    status: 'email_found',
                    source: 'manual',
                },
            });
        } else if (contact && contactData) {
            // Update existing contact with new data
            contact = await prisma.contact.update({
                where: { id: contact.id },
                data: {
                    name: `${contactData.firstName} ${contactData.lastName}`,
                    firstName: contactData.firstName,
                    lastName: contactData.lastName,
                    company: contactData.company,
                    role: contactData.theirRole || 'Unknown',
                    targetRole: contactData.targetRole,
                },
            });
        }

        if (!contact) {
            return res.status(400).json({ error: 'Could not create contact' });
        }

        // Get next scheduled time
        const { getNextSendTime } = await import('../services/scheduler.js');
        const scheduledAt = await getNextSendTime();

        // Create email
        const email = await prisma.email.create({
            data: {
                contactId: contact.id,
                subject,
                body,
                bodyHtml: bodyHtml || body.replace(/\n/g, '<br>'),  // Use provided bodyHtml or fallback
                status: 'scheduled',
                scheduledAt,
                resumeId: resumeId || null,
            },
        });

        // Update contact status
        await prisma.contact.update({
            where: { id: contact.id },
            data: { status: 'scheduled' },
        });

        res.json({ email, scheduledAt });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Send email immediately (for manual mode)
router.post('/send', async (req, res) => {
    try {
        const { to, subject, body, bodyHtml, contactData } = req.body;

        if (!to || !subject || !body) {
            return res.status(400).json({ error: 'To, subject, and body are required' });
        }

        // Check daily limit
        const { canSendMore, recordEmailSent } = await import('../services/scheduler.js');
        const sendStatus = await canSendMore();

        if (!sendStatus.canSend) {
            return res.status(429).json({
                error: `Daily limit reached (${sendStatus.sent}/${sendStatus.limit}). Try again tomorrow.`,
                ...sendStatus,
            });
        }

        // Create or update contact
        let contact = await prisma.contact.findFirst({
            where: { email: to },
        });

        if (!contact && contactData) {
            // Create new contact
            contact = await prisma.contact.create({
                data: {
                    name: `${contactData.firstName} ${contactData.lastName}`,
                    firstName: contactData.firstName,
                    lastName: contactData.lastName,
                    company: contactData.company,
                    email: to,
                    role: contactData.theirRole || 'Unknown',
                    targetRole: contactData.targetRole,
                    status: 'email_found',
                    source: 'manual',
                },
            });
        } else if (contact && contactData) {
            // Update existing contact with new data
            contact = await prisma.contact.update({
                where: { id: contact.id },
                data: {
                    name: `${contactData.firstName} ${contactData.lastName}`,
                    firstName: contactData.firstName,
                    lastName: contactData.lastName,
                    company: contactData.company,
                    role: contactData.theirRole || 'Unknown',
                    targetRole: contactData.targetRole,
                },
            });
        }

        // Send email
        const result = await sendEmail({
            to,
            subject,
            body,
            bodyHtml: bodyHtml || body.replace(/\n/g, '<br>'),  // Use provided bodyHtml or fallback
        });

        // Create email record
        if (contact) {
            await prisma.email.create({
                data: {
                    contactId: contact.id,
                    subject,
                    body,
                    bodyHtml: bodyHtml || body.replace(/\n/g, '<br>'),  // Store the HTML version too
                    status: 'sent',
                    sentAt: new Date(),
                    gmailMessageId: result.messageId,
                },
            });

            await prisma.contact.update({
                where: { id: contact.id },
                data: { status: 'sent' },
            });
        }

        // Record the send
        await recordEmailSent(true);

        res.json({ success: true, messageId: result.messageId });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// AI-powered email review
router.post('/review', async (req, res) => {
    try {
        const { subject, body, recipientName, recipientRole, company } = req.body;

        if (!body) {
            return res.status(400).json({ error: 'Email body is required' });
        }

        // Use Gemini to review the email
        const env = (await import('../config/env.js')).default;

        if (!env.GEMINI_API_KEY) {
            return res.status(400).json({ error: 'Gemini API key not configured' });
        }

        const prompt = `You are an expert cold email reviewer for job outreach. Review this email and provide structured feedback.

RECIPIENT CONTEXT:
- Name: ${recipientName || 'Unknown'}
- Role: ${recipientRole || 'Unknown'}
- Company: ${company || 'Unknown'}

EMAIL:
Subject: ${subject || '(no subject)'}

Body:
${body}

Analyze this email and respond with ONLY valid JSON (no markdown, no explanation):
{
  "score": <1-10 integer>,
  "strengths": ["strength 1", "strength 2", "strength 3"],
  "improvements": ["improvement 1", "improvement 2", "improvement 3"],
  "rewrittenSubject": "<improved subject line or null if good>",
  "rewrittenBody": "<rewritten email if score < 7, otherwise null>"
}

SCORING CRITERIA:
- 9-10: Professional, personalized, clear value proposition, compelling CTA
- 7-8: Good structure but could be more personalized or compelling
- 5-6: Generic or too long, unclear value proposition
- 1-4: Spammy, too pushy, grammar issues, no clear purpose`;

        const geminiResponse = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${env.GEMINI_API_KEY}`,
            {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    contents: [{ parts: [{ text: prompt }] }],
                    generationConfig: {
                        temperature: 0.3,
                        maxOutputTokens: 2000,
                    },
                }),
            }
        );

        if (!geminiResponse.ok) {
            throw new Error('Gemini API request failed');
        }

        const geminiData = await geminiResponse.json();
        const responseText = geminiData.candidates?.[0]?.content?.parts?.[0]?.text || '';

        // Parse JSON from response (handle potential markdown wrapping)
        let review;
        try {
            const jsonMatch = responseText.match(/\{[\s\S]*\}/);
            if (jsonMatch) {
                review = JSON.parse(jsonMatch[0]);
            } else {
                throw new Error('No JSON found');
            }
        } catch (parseErr) {
            // Fallback review
            review = {
                score: 7,
                strengths: ['Email received for review'],
                improvements: ['Could not parse AI response - please try again'],
                rewrittenSubject: null,
                rewrittenBody: null,
            };
        }

        res.json(review);
    } catch (err) {
        console.error('Email review error:', err);
        res.status(500).json({ error: err.message });
    }
});

// ============================================
// ATTACHMENT ROUTES - Additional file attachments
// ============================================

// Upload attachment to an email
router.post('/:id/attachments', async (req, res) => {
    try {
        const emailId = req.params.id;
        const { fileName, fileData, fileType } = req.body;

        if (!fileName || !fileData || !fileType) {
            return res.status(400).json({ error: 'fileName, fileData, and fileType are required' });
        }

        // Validate file type (only images and PDFs allowed)
        const allowedTypes = ['image/jpeg', 'image/png', 'image/gif', 'image/webp', 'application/pdf'];
        if (!allowedTypes.includes(fileType)) {
            return res.status(400).json({ error: 'Only images (JPEG, PNG, GIF, WebP) and PDFs are allowed' });
        }

        // Check email exists
        const email = await prisma.email.findUnique({ where: { id: emailId } });
        if (!email) {
            return res.status(404).json({ error: 'Email not found' });
        }

        // Create attachments directory if it doesn't exist
        const attachmentsDir = join(process.cwd(), 'uploads', 'attachments');
        if (!existsSync(attachmentsDir)) {
            mkdirSync(attachmentsDir, { recursive: true });
        }

        // Generate unique filename
        const ext = extname(fileName) || (fileType.includes('pdf') ? '.pdf' : '.jpg');
        const uniqueFileName = `${emailId}_${Date.now()}${ext}`;
        const filePath = join(attachmentsDir, uniqueFileName);

        // Decode base64 and save file
        const fileBuffer = Buffer.from(fileData, 'base64');
        writeFileSync(filePath, fileBuffer);

        // Save attachment record
        const attachment = await prisma.emailAttachment.create({
            data: {
                emailId,
                fileName,
                filePath,
                fileType,
                fileSize: fileBuffer.length,
            },
        });

        res.json({
            success: true,
            attachment: {
                id: attachment.id,
                fileName: attachment.fileName,
                fileType: attachment.fileType,
                fileSize: attachment.fileSize,
            }
        });
    } catch (err) {
        console.error('Upload attachment error:', err);
        res.status(500).json({ error: err.message });
    }
});

// Get attachments for an email
router.get('/:id/attachments', async (req, res) => {
    try {
        const attachments = await prisma.emailAttachment.findMany({
            where: { emailId: req.params.id },
            select: { id: true, fileName: true, fileType: true, fileSize: true },
        });
        res.json(attachments);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Delete an attachment
router.delete('/:id/attachments/:attachmentId', async (req, res) => {
    try {
        const { attachmentId } = req.params;

        const attachment = await prisma.emailAttachment.findUnique({
            where: { id: attachmentId },
        });

        if (!attachment) {
            return res.status(404).json({ error: 'Attachment not found' });
        }

        // Delete file from disk
        if (existsSync(attachment.filePath)) {
            unlinkSync(attachment.filePath);
        }

        // Delete database record
        await prisma.emailAttachment.delete({
            where: { id: attachmentId },
        });

        res.json({ success: true });
    } catch (err) {
        console.error('Delete attachment error:', err);
        res.status(500).json({ error: err.message });
    }
});

// View/Download attachment
router.get('/:id/attachments/:attachmentId/download', async (req, res) => {
    try {
        const { attachmentId } = req.params;

        const attachment = await prisma.emailAttachment.findUnique({
            where: { id: attachmentId },
        });

        if (!attachment) {
            return res.status(404).json({ error: 'Attachment not found' });
        }

        if (!existsSync(attachment.filePath)) {
            return res.status(404).json({ error: 'File not found on disk' });
        }

        res.download(attachment.filePath, attachment.fileName);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

export default router;
