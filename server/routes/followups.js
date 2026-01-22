import { Router } from 'express';
import { prisma } from '../index.js';
import { composeFollowUp, FOLLOW_UP_DAYS } from '../services/emailComposer.js';

const router = Router();

// ============================================
// FOLLOW-UP QUEUE - Review Before Sending
// Uses PROVEN TEMPLATE with 6-day timing
// ============================================

// Get all pending follow-ups for review
router.get('/', async (req, res) => {
    try {
        const { status = 'pending' } = req.query;

        const followUps = await prisma.followUp.findMany({
            where: status === 'all' ? {} : { status },
            orderBy: { dueDate: 'asc' },
        });

        res.json(followUps);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Generate follow-ups for contacts that need them
// Uses 6-day timing (proven to work better than 5-7)
router.post('/generate', async (req, res) => {
    try {
        const settings = await prisma.settings.findUnique({
            where: { id: 'settings' },
        });

        // Default to 6 days (proven optimal timing)
        const followUpDays = settings?.followUpDays || FOLLOW_UP_DAYS.FIRST_FOLLOWUP;
        const maxFollowUps = settings?.maxFollowUps || FOLLOW_UP_DAYS.MAX_FOLLOWUPS;
        const cutoffDate = new Date();
        cutoffDate.setDate(cutoffDate.getDate() - followUpDays);

        // Find contacts who need follow-ups
        const contacts = await prisma.contact.findMany({
            where: {
                status: 'sent',
                email: { not: null },
            },
            include: {
                emails: {
                    orderBy: { sequence: 'desc' },
                    take: 1,
                },
            },
        });

        const newFollowUps = [];

        for (const contact of contacts) {
            const lastEmail = contact.emails[0];

            // Skip if no emails or replied/bounced
            if (!lastEmail || lastEmail.repliedAt || lastEmail.status === 'bounced') {
                continue;
            }

            // Skip if sent less than X days ago
            if (lastEmail.sentAt && new Date(lastEmail.sentAt) > cutoffDate) {
                continue;
            }

            // Skip if reached max follow-ups (default: 2)
            if (lastEmail.sequence >= maxFollowUps + 1) {
                continue;
            }

            // Check if follow-up already exists
            const existing = await prisma.followUp.findFirst({
                where: {
                    contactId: contact.id,
                    sequence: lastEmail.sequence + 1,
                    status: { in: ['pending', 'approved'] },
                },
            });

            if (existing) continue;

            // Generate follow-up email using PROVEN TEMPLATE
            const followUpContent = await composeFollowUp({
                contactName: contact.name || `${contact.firstName} ${contact.lastName}`,
                company: contact.company,
                targetRole: contact.targetRole || lastEmail.targetRole || 'the role',
                senderName: settings?.yourName,
                senderLinkedIn: settings?.yourLinkedIn,
                originalEmailDate: lastEmail.sentAt,
                sequence: lastEmail.sequence + 1,
            });

            // Create follow-up for review
            const followUp = await prisma.followUp.create({
                data: {
                    contactId: contact.id,
                    contactName: contact.name || `${contact.firstName} ${contact.lastName}`,
                    company: contact.company,
                    email: contact.email,
                    sequence: lastEmail.sequence + 1,
                    subject: followUpContent.subject,
                    body: followUpContent.body,
                    dueDate: new Date(),
                },
            });

            newFollowUps.push(followUp);
        }

        res.json({
            generated: newFollowUps.length,
            followUps: newFollowUps,
            config: {
                followUpDays,
                maxFollowUps,
            },
        });
    } catch (err) {
        console.error('Generate follow-ups error:', err);
        res.status(500).json({ error: err.message });
    }
});

// Approve a follow-up
router.post('/:id/approve', async (req, res) => {
    try {
        const { id } = req.params;
        const { editedSubject, editedBody, notes } = req.body;

        const followUp = await prisma.followUp.update({
            where: { id },
            data: {
                status: 'approved',
                subject: editedSubject || undefined,
                body: editedBody || undefined,
                reviewedAt: new Date(),
                reviewNotes: notes,
            },
        });

        // Create the actual email and schedule it
        const contact = await prisma.contact.findUnique({
            where: { id: followUp.contactId },
        });

        if (contact) {
            const email = await prisma.email.create({
                data: {
                    contactId: followUp.contactId,
                    subject: followUp.subject,
                    body: followUp.body,
                    sequence: followUp.sequence,
                    status: 'scheduled',
                    scheduledAt: new Date(Date.now() + 3600000), // 1 hour from now
                },
            });

            // Update follow-up status
            await prisma.followUp.update({
                where: { id },
                data: { status: 'sent' },
            });

            res.json({ success: true, emailId: email.id, followUp });
        } else {
            res.status(404).json({ error: 'Contact not found' });
        }
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Reject a follow-up
router.post('/:id/reject', async (req, res) => {
    try {
        const { id } = req.params;
        const { reason } = req.body;

        const followUp = await prisma.followUp.update({
            where: { id },
            data: {
                status: 'rejected',
                reviewedAt: new Date(),
                reviewNotes: reason || 'Rejected by user',
            },
        });

        res.json({ success: true, followUp });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Edit a follow-up before approving
router.put('/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const { subject, body } = req.body;

        const followUp = await prisma.followUp.update({
            where: { id },
            data: { subject, body },
        });

        res.json(followUp);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Helper function to generate default follow-up
function generateDefaultFollowUp(name, sequence) {
    const firstName = name.split(' ')[0];

    if (sequence === 1) {
        return `Hi ${firstName},

I wanted to follow up on my previous email. I understand you're busy, but I'd love to connect briefly about potential opportunities on your team.

Would a quick 15-minute call work for you this week?

Best regards`;
    } else if (sequence === 2) {
        return `Hi ${firstName},

Just bumping this to the top of your inbox. I know timing can be tricky, so no pressure at all.

If this isn't a good time, feel free to let me know and I'll reach out again later.

Thanks!`;
    } else {
        return `Hi ${firstName},

I'll keep this brief - I'm still very interested in connecting. If there's a better way to reach you or a better time, I'm happy to accommodate.

Thanks for your consideration!`;
    }
}

export default router;
