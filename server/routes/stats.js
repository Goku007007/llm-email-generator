import { Router } from 'express';
import { prisma } from '../index.js';
import config from '../config/env.js';

const router = Router();

// Get dashboard stats
router.get('/dashboard', async (req, res) => {
    try {
        const today = new Date();
        today.setHours(0, 0, 0, 0);

        // Get today's stats
        const dailyStats = await prisma.dailyStats.findUnique({
            where: { date: today },
        });

        // Get overall counts
        const [
            totalContacts,
            pendingContacts,
            emailsFound,
            draftReady,
            scheduled,
            sent,
            replied,
        ] = await Promise.all([
            prisma.contact.count(),
            prisma.contact.count({ where: { status: 'pending' } }),
            prisma.contact.count({ where: { status: 'email_found' } }),
            prisma.contact.count({ where: { status: 'draft_ready' } }),
            prisma.contact.count({ where: { status: 'scheduled' } }),
            prisma.contact.count({ where: { status: 'sent' } }),
            prisma.contact.count({ where: { status: 'replied' } }),
        ]);

        // Get emails by status
        const [
            draftEmails,
            scheduledEmails,
            sentEmails,
            failedEmails,
        ] = await Promise.all([
            prisma.email.count({ where: { status: 'draft' } }),
            prisma.email.count({ where: { status: 'scheduled' } }),
            prisma.email.count({ where: { status: 'sent' } }),
            prisma.email.count({ where: { status: 'failed' } }),
        ]);

        res.json({
            today: {
                sent: dailyStats?.emailsSent || 0,
                failed: dailyStats?.emailsFailed || 0,
                limit: config.emailLimits.dailyLimit,
                remaining: config.emailLimits.dailyLimit - (dailyStats?.emailsSent || 0),
            },
            contacts: {
                total: totalContacts,
                pending: pendingContacts,
                emailsFound,
                draftReady,
                scheduled,
                sent,
                replied,
            },
            emails: {
                draft: draftEmails,
                scheduled: scheduledEmails,
                sent: sentEmails,
                failed: failedEmails,
            },
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Get historical stats (last 30 days)
router.get('/history', async (req, res) => {
    try {
        const thirtyDaysAgo = new Date();
        thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

        const stats = await prisma.dailyStats.findMany({
            where: {
                date: { gte: thirtyDaysAgo },
            },
            orderBy: { date: 'asc' },
        });

        res.json(stats);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Get scheduler status
router.get('/scheduler', async (req, res) => {
    try {
        const { getSchedulerStatus } = await import('../services/scheduler.js');
        const status = await getSchedulerStatus();
        res.json(status);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Main stats endpoint for dashboard
router.get('/', async (req, res) => {
    try {
        const { getSchedulerStatus } = await import('../services/scheduler.js');
        const schedulerStatus = await getSchedulerStatus();

        // Get count of emails in queue (both draft and scheduled)
        const scheduledEmails = await prisma.email.count({
            where: { status: { in: ['scheduled', 'draft'] } },
        });

        // Get replies (contacts with replied status)
        const replies = await prisma.contact.count({
            where: { status: 'replied' },
        });

        // Get interviews
        const interviews = await prisma.contact.count({
            where: { status: 'interview' },
        });

        res.json({
            emailsSentToday: schedulerStatus.emailsSentToday,
            currentLimit: schedulerStatus.currentLimit,
            scheduledEmails,
            replies,
            interviews,
            warmupDay: schedulerStatus.warmupDay,
            isBusinessHours: schedulerStatus.isBusinessHours,
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

export default router;
