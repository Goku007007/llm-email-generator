import { Router } from 'express';
import { prisma } from '../index.js';

const router = Router();

// ============================================
// REMINDERS & BOUNCE TRACKING
// ============================================

// Get all active reminders
router.get('/', async (req, res) => {
    try {
        const { status = 'pending' } = req.query;

        const reminders = await prisma.reminder.findMany({
            where: status === 'all' ? {} : { status },
            orderBy: { dueDate: 'asc' },
        });

        res.json(reminders);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Create a reminder (6-day bounce check)
router.post('/create-bounce-check', async (req, res) => {
    try {
        // Find emails sent 6+ days ago with no reply
        const sixDaysAgo = new Date();
        sixDaysAgo.setDate(sixDaysAgo.getDate() - 6);

        const emailsToCheck = await prisma.email.findMany({
            where: {
                status: 'sent',
                sentAt: { lte: sixDaysAgo },
                repliedAt: null,
            },
            include: { contact: true },
        });

        const newReminders = [];

        for (const email of emailsToCheck) {
            // Check if reminder already exists
            const existing = await prisma.reminder.findFirst({
                where: {
                    emailId: email.id,
                    type: 'bounce_check',
                    status: 'pending',
                },
            });

            if (existing) continue;

            const reminder = await prisma.reminder.create({
                data: {
                    contactId: email.contactId,
                    emailId: email.id,
                    type: 'bounce_check',
                    title: `Check email to ${email.contact.name}`,
                    message: `Email sent 6 days ago to ${email.contact.email} at ${email.contact.company}. Check if it bounced or if follow-up is needed.`,
                    dueDate: new Date(),
                    priority: 'normal',
                },
            });

            newReminders.push(reminder);
        }

        res.json({ created: newReminders.length, reminders: newReminders });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Mark reminder as completed
router.post('/:id/complete', async (req, res) => {
    try {
        const { id } = req.params;
        const { action } = req.body; // 'bounced', 'no_reply', 'replied'

        const reminder = await prisma.reminder.update({
            where: { id },
            data: {
                status: 'completed',
                completedAt: new Date(),
            },
        });

        // If marked as bounced, update email and contact
        if (action === 'bounced' && reminder.emailId) {
            await prisma.email.update({
                where: { id: reminder.emailId },
                data: { status: 'bounced' },
            });

            await prisma.contact.update({
                where: { id: reminder.contactId },
                data: { status: 'bounced' },
            });

            // Log the bounce
            await prisma.bounceLog.create({
                data: {
                    emailId: reminder.emailId,
                    contactId: reminder.contactId,
                    emailAddress: '', // Will be filled from contact
                    bounceType: 'unknown',
                    reason: 'Manually marked as bounced',
                },
            });
        }

        res.json({ success: true, reminder });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Dismiss a reminder
router.post('/:id/dismiss', async (req, res) => {
    try {
        const { id } = req.params;

        const reminder = await prisma.reminder.update({
            where: { id },
            data: { status: 'dismissed' },
        });

        res.json({ success: true, reminder });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// ============================================
// BOUNCE TRACKING
// ============================================

// Get all bounces
router.get('/bounces', async (req, res) => {
    try {
        const bounces = await prisma.bounceLog.findMany({
            orderBy: { detectedAt: 'desc' },
        });
        res.json(bounces);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Mark email as bounced
router.post('/mark-bounced', async (req, res) => {
    try {
        const { emailId, reason, bounceType = 'unknown' } = req.body;

        const email = await prisma.email.findUnique({
            where: { id: emailId },
            include: { contact: true },
        });

        if (!email) {
            return res.status(404).json({ error: 'Email not found' });
        }

        // Update email status
        await prisma.email.update({
            where: { id: emailId },
            data: { status: 'bounced' },
        });

        // Update contact status
        await prisma.contact.update({
            where: { id: email.contactId },
            data: { status: 'bounced' },
        });

        // Log the bounce
        const bounceLog = await prisma.bounceLog.create({
            data: {
                emailId,
                contactId: email.contactId,
                emailAddress: email.contact.email || '',
                bounceType,
                reason: reason || 'Email delivery failed',
            },
        });

        res.json({ success: true, bounceLog });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

export default router;
