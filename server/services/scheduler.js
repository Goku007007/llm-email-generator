/**
 * EMAIL SCHEDULER SERVICE
 * 
 * Manages email sending with:
 * - Warmup mode (40 → 300 emails/day over 8 weeks)
 * - Business hours only (configurable)
 * - Random delays to appear human
 * - Daily limit enforcement
 * - Weekend/holiday skipping
 * - Follow-up automation
 */

import { PrismaClient } from '@prisma/client';
import env from '../config/env.js';

const prisma = new PrismaClient();

// Warmup schedule: [day] = max emails
// Ramps from 40/day to 100/day over ~5 weeks
const WARMUP_SCHEDULE = {
    1: 40, 2: 40, 3: 40, 4: 40, 5: 40, 6: 40, 7: 40,           // Week 1: 40/day
    8: 45, 9: 45, 10: 50, 11: 50, 12: 55, 13: 55, 14: 55,      // Week 2: 45-55/day
    15: 60, 16: 60, 17: 65, 18: 65, 19: 70, 20: 70, 21: 70,    // Week 3: 60-70/day
    22: 75, 23: 75, 24: 80, 25: 80, 26: 85, 27: 85, 28: 85,    // Week 4: 75-85/day
    29: 90, 30: 90, 31: 95, 32: 95, 33: 100, 34: 100, 35: 100, // Week 5: 90-100/day (MAX)
};

const MAX_DAILY_LIMIT = 100;

// US Federal Holidays 2024-2025 to skip
const HOLIDAYS = [
    '2024-12-25', // Christmas
    '2024-12-26', // Day after Christmas
    '2025-01-01', // New Year's Day
    '2025-01-20', // MLK Day
    '2025-02-17', // Presidents Day
    '2025-05-26', // Memorial Day
    '2025-07-04', // Independence Day
    '2025-09-01', // Labor Day
    '2025-11-27', // Thanksgiving
    '2025-11-28', // Day after Thanksgiving
    '2025-12-25', // Christmas 2025
];

/**
 * Get current daily limit based on warmup progress
 */
export async function getCurrentDailyLimit() {
    const settings = await getOrCreateSettings();

    if (!settings.warmupMode) {
        return settings.dailyLimit || MAX_DAILY_LIMIT;
    }

    const warmupDay = settings.warmupDay || 1;
    const warmupLimit = WARMUP_SCHEDULE[warmupDay] || WARMUP_SCHEDULE[56] || MAX_DAILY_LIMIT;

    // Use the lower of warmup limit and configured limit
    return Math.min(warmupLimit, settings.dailyLimit || MAX_DAILY_LIMIT);
}

/**
 * Get emails sent today
 */
export async function getEmailsSentToday() {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const stats = await prisma.dailyStats.findUnique({
        where: { date: today },
    });

    return stats?.emailsSent || 0;
}

/**
 * Check if we can send more emails today
 */
export async function canSendMore() {
    const limit = await getCurrentDailyLimit();
    const sent = await getEmailsSentToday();

    return {
        canSend: sent < limit,
        sent,
        limit,
        remaining: Math.max(0, limit - sent),
    };
}

/**
 * Check if current time is within business hours
 */
export function isBusinessHours() {
    const now = new Date();
    const hour = now.getHours();
    const day = now.getDay();

    // Skip weekends (0 = Sunday, 6 = Saturday)
    if (day === 0 || day === 6) {
        return false;
    }

    // Skip holidays
    const dateStr = now.toISOString().split('T')[0];
    if (HOLIDAYS.includes(dateStr)) {
        return false;
    }

    // Check business hours (default 9 AM - 6 PM)
    const startHour = env.SEND_START_HOUR || 9;
    const endHour = env.SEND_END_HOUR || 18;

    return hour >= startHour && hour < endHour;
}

/**
 * Get random delay between emails (2-5 minutes)
 */
export function getRandomDelay() {
    const minDelay = env.MIN_DELAY_MS || 120000;  // 2 minutes
    const maxDelay = env.MAX_DELAY_MS || 300000;  // 5 minutes

    return Math.floor(Math.random() * (maxDelay - minDelay)) + minDelay;
}

/**
 * Calculate next send time
 */
export async function getNextSendTime() {
    const now = new Date();

    // If we can't send now, find the next valid time
    if (!isBusinessHours()) {
        return getNextBusinessHour();
    }

    // Check if we've hit daily limit
    const status = await canSendMore();
    if (!status.canSend) {
        // Wait until tomorrow
        const tomorrow = new Date(now);
        tomorrow.setDate(tomorrow.getDate() + 1);
        tomorrow.setHours(env.SEND_START_HOUR || 9, 0, 0, 0);

        // Skip weekends
        while (tomorrow.getDay() === 0 || tomorrow.getDay() === 6) {
            tomorrow.setDate(tomorrow.getDate() + 1);
        }

        return tomorrow;
    }

    // Add random delay
    const delay = getRandomDelay();
    return new Date(now.getTime() + delay);
}

/**
 * Get next business hour
 */
function getNextBusinessHour() {
    const now = new Date();
    const next = new Date(now);

    // If it's after business hours, move to next day
    if (now.getHours() >= (env.SEND_END_HOUR || 18)) {
        next.setDate(next.getDate() + 1);
    }

    // Set to start of business hours
    next.setHours(env.SEND_START_HOUR || 9, 0, 0, 0);

    // Skip weekends
    while (next.getDay() === 0 || next.getDay() === 6) {
        next.setDate(next.getDate() + 1);
    }

    // Skip holidays
    let dateStr = next.toISOString().split('T')[0];
    while (HOLIDAYS.includes(dateStr)) {
        next.setDate(next.getDate() + 1);
        dateStr = next.toISOString().split('T')[0];
    }

    // Add small random offset (0-30 minutes) to seem more human
    const randomMinutes = Math.floor(Math.random() * 30);
    next.setMinutes(randomMinutes);

    return next;
}

/**
 * Schedule an email
 */
export async function scheduleEmail(emailId, preferredTime = null) {
    const sendAt = preferredTime || await getNextSendTime();

    await prisma.email.update({
        where: { id: emailId },
        data: {
            status: 'scheduled',
            scheduledAt: sendAt,
        },
    });

    return { emailId, scheduledAt: sendAt };
}

/**
 * Get pending scheduled emails
 */
export async function getScheduledEmails() {
    const emails = await prisma.email.findMany({
        where: {
            status: 'scheduled',
            scheduledAt: {
                lte: new Date(), // Due now or earlier
            },
        },
        include: {
            contact: true,
            resume: true, // Include resume for PDF attachment
            attachments: true, // Include additional file attachments
        },
        orderBy: {
            scheduledAt: 'asc',
        },
        take: 10, // Process 10 at a time
    });

    return emails;
}

/**
 * Increment warmup day (call at end of each day)
 */
export async function incrementWarmupDay() {
    const settings = await getOrCreateSettings();

    if (settings.warmupMode && settings.warmupDay < 56) {
        await prisma.settings.update({
            where: { id: 'settings' },
            data: { warmupDay: settings.warmupDay + 1 },
        });
    }

    return settings.warmupDay + 1;
}

/**
 * Record email sent
 */
export async function recordEmailSent(success = true) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    await prisma.dailyStats.upsert({
        where: { date: today },
        create: {
            date: today,
            emailsSent: success ? 1 : 0,
            emailsFailed: success ? 0 : 1,
        },
        update: {
            emailsSent: success ? { increment: 1 } : undefined,
            emailsFailed: success ? undefined : { increment: 1 },
        },
    });
}

/**
 * Get or create settings
 */
async function getOrCreateSettings() {
    let settings = await prisma.settings.findUnique({
        where: { id: 'settings' },
    });

    if (!settings) {
        settings = await prisma.settings.create({
            data: {
                id: 'settings',
                dailyLimit: 40,
                warmupMode: true,
                warmupDay: 1,
            },
        });
    }

    return settings;
}

/**
 * Get scheduler status
 */
export async function getSchedulerStatus() {
    const settings = await getOrCreateSettings();
    const sent = await getEmailsSentToday();
    const limit = await getCurrentDailyLimit();

    const scheduledCount = await prisma.email.count({
        where: { status: 'scheduled' },
    });

    return {
        warmupMode: settings.warmupMode,
        warmupDay: settings.warmupDay,
        currentLimit: limit,
        maxLimit: MAX_DAILY_LIMIT,
        emailsSentToday: sent,
        remaining: Math.max(0, limit - sent),
        scheduledEmails: scheduledCount,
        isBusinessHours: isBusinessHours(),
        nextSendTime: isBusinessHours() ? 'Now' : getNextBusinessHour().toISOString(),
    };
}

/**
 * Get follow-ups due
 */
export async function getFollowUpsDue() {
    const settings = await getOrCreateSettings();

    if (!settings.autoFollowUp) {
        return [];
    }

    const followUpDays = settings.followUpDays || 4;
    const maxFollowUps = settings.maxFollowUps || 3;
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - followUpDays);

    // Find contacts who:
    // 1. Had email sent more than X days ago
    // 2. Haven't replied
    // 3. Haven't reached max follow-ups
    const contacts = await prisma.contact.findMany({
        where: {
            status: 'sent',
            emails: {
                some: {
                    status: 'sent',
                    sentAt: { lte: cutoffDate },
                    repliedAt: null,
                },
                none: {
                    sequence: { gte: maxFollowUps + 1 },
                },
            },
        },
        include: {
            emails: {
                orderBy: { sequence: 'desc' },
                take: 1,
            },
        },
    });

    return contacts.map(c => ({
        contactId: c.id,
        contactName: c.name,
        company: c.company,
        lastEmailDate: c.emails[0]?.sentAt,
        currentSequence: c.emails[0]?.sequence || 1,
        nextSequence: (c.emails[0]?.sequence || 1) + 1,
    }));
}

export default {
    getCurrentDailyLimit,
    getEmailsSentToday,
    canSendMore,
    isBusinessHours,
    getRandomDelay,
    getNextSendTime,
    scheduleEmail,
    getScheduledEmails,
    incrementWarmupDay,
    recordEmailSent,
    getSchedulerStatus,
    getFollowUpsDue,
};
