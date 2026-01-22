/**
 * COST TRACKER
 * 
 * Tracks GPT-4o Mini API usage and costs for OSINT operations.
 * Stores usage data in database for analysis.
 */

import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

// In-memory tracking for current session
const sessionStats = {
    totalCalls: 0,
    totalInputTokens: 0,
    totalOutputTokens: 0,
    totalCost: 0,
    operationCosts: {},
};

/**
 * Track an API usage event
 */
export async function trackApiUsage({
    operation, // 'research', 'pattern_discovery', 'employment_verification'
    inputTokens = 0,
    outputTokens = 0,
    success = true,
    metadata = {},
}) {
    // Calculate cost (GPT-4o Mini pricing)
    const INPUT_COST = 0.15 / 1_000_000; // $0.15 per 1M tokens
    const OUTPUT_COST = 0.60 / 1_000_000; // $0.60 per 1M tokens

    const cost = (inputTokens * INPUT_COST) + (outputTokens * OUTPUT_COST);

    // Update session stats
    sessionStats.totalCalls++;
    sessionStats.totalInputTokens += inputTokens;
    sessionStats.totalOutputTokens += outputTokens;
    sessionStats.totalCost += cost;

    if (!sessionStats.operationCosts[operation]) {
        sessionStats.operationCosts[operation] = 0;
    }
    sessionStats.operationCosts[operation] += cost;

    // Store in database
    try {
        // Note: You'll need to add this model to prisma/schema.prisma
        // For now, we'll skip database storage and just track in-memory

        console.log(`💰 Tracked API usage: ${operation} - $${cost.toFixed(5)} (${inputTokens + outputTokens} tokens)`);

    } catch (err) {
        console.error('Failed to track API usage:', err.message);
    }

    return {
        cost,
        totalSessionCost: sessionStats.totalCost,
    };
}

/**
 * Get usage statistics
 */
export function getUsageStats() {
    return {
        ...sessionStats,
        totalTokens: sessionStats.totalInputTokens + sessionStats.totalOutputTokens,
        averageCostPerCall: sessionStats.totalCalls > 0
            ? sessionStats.totalCost / sessionStats.totalCalls
            : 0,
    };
}

/**
 * Check if monthly budget is exceeded
 */
export function checkBudget(monthlyBudget = 5.00) {
    const stats = getUsageStats();

    if (stats.totalCost >= monthlyBudget) {
        console.warn(`⚠️  Monthly budget exceeded: $${stats.totalCost.toFixed(2)} / $${monthlyBudget.toFixed(2)}`);
        return {
            exceeded: true,
            current: stats.totalCost,
            limit: monthlyBudget,
        };
    }

    return {
        exceeded: false,
        current: stats.totalCost,
        limit: monthlyBudget,
        remaining: monthlyBudget - stats.totalCost,
    };
}

/**
 * Reset session stats (for testing or new month)
 */
export function resetStats() {
    sessionStats.totalCalls = 0;
    sessionStats.totalInputTokens = 0;
    sessionStats.totalOutputTokens = 0;
    sessionStats.totalCost = 0;
    sessionStats.operationCosts = {};
}

/**
 * Generate cost report
 */
export function generateCostReport() {
    const stats = getUsageStats();

    const report = {
        summary: {
            totalCalls: stats.totalCalls,
            totalTokens: stats.totalTokens,
            totalCost: `$${stats.totalCost.toFixed(4)}`,
            averageCostPerCall: `$${stats.averageCostPerCall.toFixed(5)}`,
        },
        breakdown: Object.entries(stats.operationCosts).map(([operation, cost]) => ({
            operation,
            cost: `$${cost.toFixed(5)}`,
            percentage: ((cost / stats.totalCost) * 100).toFixed(1) + '%',
        })),
        estimates: {
            costPer100Emails: `$${(stats.averageCostPerCall * 100).toFixed(2)}`,
            costPer1000Emails: `$${(stats.averageCostPerCall * 1000).toFixed(2)}`,
        },
    };

    return report;
}

export default {
    trackApiUsage,
    getUsageStats,
    checkBudget,
    resetStats,
    generateCostReport,
};
