/**
 * ANALYTICS ROUTES
 * 
 * Track and analyze all email data to improve reply rates.
 * Learn what works: template, time, day, recipient type, etc.
 */

import { Router } from 'express';
import { prisma } from '../index.js';

const router = Router();

// ============================================
// GET ALL RECORDS - Complete email history
// ============================================
router.get('/records', async (req, res) => {
    try {
        const {
            page = 1,
            limit = 50,
            outcome,
            template,
            sortBy = 'sentAt',
            sortOrder = 'desc'
        } = req.query;

        const skip = (parseInt(page) - 1) * parseInt(limit);

        // Build where clause
        const where = {};
        if (outcome) where.outcome = outcome;
        if (template) where.templateUsed = template;

        const [records, total] = await Promise.all([
            prisma.emailMetrics.findMany({
                where,
                orderBy: { [sortBy]: sortOrder },
                skip,
                take: parseInt(limit),
            }),
            prisma.emailMetrics.count({ where }),
        ]);

        // Enhance with contact info
        const enhancedRecords = await Promise.all(
            records.map(async (record) => {
                const email = await prisma.email.findUnique({
                    where: { id: record.emailId },
                    include: { contact: true },
                });
                return {
                    ...record,
                    email: email ? {
                        subject: email.subject,
                        to: email.contact?.email,
                        company: email.contact?.company,
                        contactName: email.contact?.name || `${email.contact?.firstName} ${email.contact?.lastName}`,
                    } : null,
                };
            })
        );

        res.json({
            records: enhancedRecords,
            pagination: {
                page: parseInt(page),
                limit: parseInt(limit),
                total,
                totalPages: Math.ceil(total / parseInt(limit)),
            },
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// ============================================
// SUMMARY STATS - Overview metrics
// ============================================
router.get('/summary', async (req, res) => {
    try {
        const { days = 30 } = req.query;
        const since = new Date();
        since.setDate(since.getDate() - parseInt(days));

        const metrics = await prisma.emailMetrics.findMany({
            where: {
                createdAt: { gte: since },
            },
        });

        const total = metrics.length;
        const replied = metrics.filter(m => m.outcome === 'replied').length;
        const interviews = metrics.filter(m => m.outcome === 'interview').length;
        const bounced = metrics.filter(m => m.outcome === 'bounced').length;
        const noReply = metrics.filter(m => m.outcome === 'no_reply').length;
        const pending = metrics.filter(m => m.outcome === 'pending').length;

        // Calculate rates
        const replyRate = total > 0 ? ((replied / total) * 100).toFixed(1) : 0;
        const interviewRate = total > 0 ? ((interviews / total) * 100).toFixed(1) : 0;
        const bounceRate = total > 0 ? ((bounced / total) * 100).toFixed(1) : 0;

        // Average reply time
        const repliedWithTime = metrics.filter(m => m.replyTimeHours);
        const avgReplyTime = repliedWithTime.length > 0
            ? (repliedWithTime.reduce((sum, m) => sum + m.replyTimeHours, 0) / repliedWithTime.length).toFixed(1)
            : null;

        res.json({
            period: `Last ${days} days`,
            total,
            outcomes: {
                replied,
                interviews,
                bounced,
                noReply,
                pending,
            },
            rates: {
                reply: parseFloat(replyRate),
                interview: parseFloat(interviewRate),
                bounce: parseFloat(bounceRate),
            },
            avgReplyTimeHours: avgReplyTime ? parseFloat(avgReplyTime) : null,
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// ============================================
// TEMPLATE PERFORMANCE - Which template works best
// ============================================
router.get('/by-template', async (req, res) => {
    try {
        const metrics = await prisma.emailMetrics.findMany({
            where: {
                templateUsed: { not: null },
            },
        });

        const byTemplate = {};

        for (const m of metrics) {
            const t = m.templateUsed;
            if (!byTemplate[t]) {
                byTemplate[t] = {
                    template: t,
                    sent: 0,
                    replied: 0,
                    interviews: 0,
                    bounced: 0,
                    noReply: 0,
                    totalReplyTimeHours: 0,
                    repliedWithTime: 0,
                };
            }
            byTemplate[t].sent++;
            if (m.outcome === 'replied') byTemplate[t].replied++;
            if (m.outcome === 'interview') byTemplate[t].interviews++;
            if (m.outcome === 'bounced') byTemplate[t].bounced++;
            if (m.outcome === 'no_reply') byTemplate[t].noReply++;
            if (m.replyTimeHours) {
                byTemplate[t].totalReplyTimeHours += m.replyTimeHours;
                byTemplate[t].repliedWithTime++;
            }
        }

        // Calculate rates and sort by reply rate
        const results = Object.values(byTemplate).map(t => ({
            template: t.template,
            sent: t.sent,
            replied: t.replied,
            interviews: t.interviews,
            bounced: t.bounced,
            replyRate: t.sent > 0 ? ((t.replied / t.sent) * 100).toFixed(1) : 0,
            interviewRate: t.sent > 0 ? ((t.interviews / t.sent) * 100).toFixed(1) : 0,
            avgReplyTimeHours: t.repliedWithTime > 0
                ? (t.totalReplyTimeHours / t.repliedWithTime).toFixed(1)
                : null,
        })).sort((a, b) => parseFloat(b.replyRate) - parseFloat(a.replyRate));

        res.json({
            byTemplate: results,
            bestTemplate: results[0] || null,
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// ============================================
// TIME PERFORMANCE - Best hour/day to send
// ============================================
router.get('/by-time', async (req, res) => {
    try {
        const metrics = await prisma.emailMetrics.findMany({
            where: {
                sentHour: { not: null },
            },
        });

        // By hour
        const byHour = {};
        const byDayOfWeek = {};
        const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

        for (const m of metrics) {
            // By hour
            const hour = m.sentHour;
            if (!byHour[hour]) {
                byHour[hour] = { hour, sent: 0, replied: 0 };
            }
            byHour[hour].sent++;
            if (m.outcome === 'replied' || m.outcome === 'interview') {
                byHour[hour].replied++;
            }

            // By day of week
            const day = m.sentDayOfWeek;
            if (day !== null) {
                if (!byDayOfWeek[day]) {
                    byDayOfWeek[day] = { day, dayName: dayNames[day], sent: 0, replied: 0 };
                }
                byDayOfWeek[day].sent++;
                if (m.outcome === 'replied' || m.outcome === 'interview') {
                    byDayOfWeek[day].replied++;
                }
            }
        }

        // Calculate rates
        const hourResults = Object.values(byHour).map(h => ({
            ...h,
            replyRate: h.sent > 0 ? ((h.replied / h.sent) * 100).toFixed(1) : 0,
        })).sort((a, b) => parseFloat(b.replyRate) - parseFloat(a.replyRate));

        const dayResults = Object.values(byDayOfWeek).map(d => ({
            ...d,
            replyRate: d.sent > 0 ? ((d.replied / d.sent) * 100).toFixed(1) : 0,
        })).sort((a, b) => parseFloat(b.replyRate) - parseFloat(a.replyRate));

        res.json({
            byHour: hourResults,
            byDayOfWeek: dayResults,
            bestHour: hourResults[0] || null,
            bestDay: dayResults[0] || null,
            recommendation: hourResults[0] && dayResults[0]
                ? `Send on ${dayResults[0].dayName} at ${hourResults[0].hour}:00`
                : 'Not enough data yet',
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// ============================================
// BY RECIPIENT TYPE - Which roles respond most
// ============================================
router.get('/by-recipient', async (req, res) => {
    try {
        const metrics = await prisma.emailMetrics.findMany({
            where: {
                recipientRole: { not: null },
            },
        });

        const byRole = {};
        const byLevel = {};

        for (const m of metrics) {
            // By role
            const role = m.recipientRole;
            if (role) {
                if (!byRole[role]) {
                    byRole[role] = { role, sent: 0, replied: 0, interviews: 0 };
                }
                byRole[role].sent++;
                if (m.outcome === 'replied') byRole[role].replied++;
                if (m.outcome === 'interview') byRole[role].interviews++;
            }

            // By level
            const level = m.recipientLevel;
            if (level) {
                if (!byLevel[level]) {
                    byLevel[level] = { level, sent: 0, replied: 0, interviews: 0 };
                }
                byLevel[level].sent++;
                if (m.outcome === 'replied') byLevel[level].replied++;
                if (m.outcome === 'interview') byLevel[level].interviews++;
            }
        }

        const roleResults = Object.values(byRole).map(r => ({
            ...r,
            replyRate: r.sent > 0 ? ((r.replied / r.sent) * 100).toFixed(1) : 0,
            interviewRate: r.sent > 0 ? ((r.interviews / r.sent) * 100).toFixed(1) : 0,
        })).sort((a, b) => parseFloat(b.replyRate) - parseFloat(a.replyRate));

        const levelResults = Object.values(byLevel).map(l => ({
            ...l,
            replyRate: l.sent > 0 ? ((l.replied / l.sent) * 100).toFixed(1) : 0,
            interviewRate: l.sent > 0 ? ((l.interviews / l.sent) * 100).toFixed(1) : 0,
        })).sort((a, b) => parseFloat(b.replyRate) - parseFloat(a.replyRate));

        res.json({
            byRole: roleResults.slice(0, 10),
            byLevel: levelResults,
            bestRole: roleResults[0] || null,
            bestLevel: levelResults[0] || null,
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// ============================================
// WEEKLY TRENDS - Performance over time
// ============================================
router.get('/weekly', async (req, res) => {
    try {
        const { weeks = 8 } = req.query;

        const weeklyData = await prisma.weeklyAnalytics.findMany({
            orderBy: { weekStart: 'desc' },
            take: parseInt(weeks),
        });

        res.json({
            weeks: weeklyData.reverse(),
            trend: weeklyData.length >= 2
                ? weeklyData[weeklyData.length - 1].replyRate - weeklyData[0].replyRate
                : null,
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// ============================================
// RECORD OUTCOME - Update when reply/bounce happens
// ============================================
router.post('/record-outcome', async (req, res) => {
    try {
        const { emailId, outcome, notes } = req.body;

        if (!emailId || !outcome) {
            return res.status(400).json({ error: 'emailId and outcome required' });
        }

        const now = new Date();
        const updateData = {
            outcome,
            updatedAt: now,
        };

        // Get the original metric to calculate reply time
        const existing = await prisma.emailMetrics.findUnique({
            where: { emailId },
        });

        if (outcome === 'replied' && existing?.sentAt) {
            updateData.repliedAt = now;
            updateData.replyTimeHours = Math.round(
                (now.getTime() - new Date(existing.sentAt).getTime()) / (1000 * 60 * 60)
            );
        } else if (outcome === 'bounced') {
            updateData.bouncedAt = now;
        } else if (outcome === 'interview') {
            updateData.interviewAt = now;
            if (!existing?.repliedAt) {
                updateData.repliedAt = now;
            }
        }

        const metric = await prisma.emailMetrics.upsert({
            where: { emailId },
            update: updateData,
            create: {
                emailId,
                contactId: req.body.contactId || '',
                outcome,
                ...updateData,
            },
        });

        res.json({ success: true, metric });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// ============================================
// TRACK EMAIL SEND - Record when email is sent
// ============================================
router.post('/track-send', async (req, res) => {
    try {
        const {
            emailId,
            contactId,
            templateUsed,
            templateReason,
            subject,
            body,
            recipientRole,
            recipientLevel,
            companySize,
            industry,
            sequence = 1,
            aiParts,
        } = req.body;

        const now = new Date();

        const metric = await prisma.emailMetrics.create({
            data: {
                emailId,
                contactId,
                templateUsed,
                templateReason,
                subjectLength: subject?.length,
                bodyLength: body?.length,
                hasLinkedIn: body?.includes('linkedin') || false,
                sentAt: now,
                sentHour: now.getHours(),
                sentDayOfWeek: now.getDay(),
                sentWeekOfYear: getWeekNumber(now),
                sentMonth: now.getMonth(),
                recipientRole,
                recipientLevel,
                companySize,
                industry,
                sequence,
                specificReasons: aiParts?.specificReasons,
                recentWin: aiParts?.recentWin,
            },
        });

        res.json({ success: true, metric });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// ============================================
// INSIGHTS - AI-generated recommendations
// ============================================
router.get('/insights', async (req, res) => {
    try {
        const [templateStats, timeStats, summary] = await Promise.all([
            fetch(`http://localhost:${process.env.PORT || 3000}/api/analytics/by-template`).then(r => r.json()),
            fetch(`http://localhost:${process.env.PORT || 3000}/api/analytics/by-time`).then(r => r.json()),
            fetch(`http://localhost:${process.env.PORT || 3000}/api/analytics/summary`).then(r => r.json()),
        ]);

        const insights = [];

        // Template insight
        if (templateStats.bestTemplate) {
            insights.push({
                type: 'template',
                title: 'Best Template',
                message: `"${templateStats.bestTemplate.template}" has a ${templateStats.bestTemplate.replyRate}% reply rate`,
                recommendation: `Use this template more often for similar contacts`,
            });
        }

        // Time insight
        if (timeStats.bestHour && timeStats.bestDay) {
            insights.push({
                type: 'timing',
                title: 'Best Send Time',
                message: `${timeStats.bestDay.dayName} at ${timeStats.bestHour.hour}:00 gets the most replies`,
                recommendation: `Schedule your emails for this time`,
            });
        }

        // Reply rate insight
        if (summary.rates) {
            if (summary.rates.reply < 5) {
                insights.push({
                    type: 'warning',
                    title: 'Low Reply Rate',
                    message: `Your reply rate is ${summary.rates.reply}%`,
                    recommendation: `Try more personalization in your "specific reasons" section`,
                });
            } else if (summary.rates.reply > 15) {
                insights.push({
                    type: 'success',
                    title: 'Great Reply Rate!',
                    message: `${summary.rates.reply}% reply rate is excellent`,
                    recommendation: `Keep doing what you're doing`,
                });
            }
        }

        res.json({ insights });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Helper: Get week number
function getWeekNumber(date) {
    const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
    d.setUTCDate(d.getUTCDate() + 4 - (d.getUTCDay() || 7));
    const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
    return Math.ceil((((d - yearStart) / 86400000) + 1) / 7);
}

export default router;
