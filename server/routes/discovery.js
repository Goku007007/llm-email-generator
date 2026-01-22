/**
 * DISCOVERY ROUTES
 * 
 * API endpoints for OSINT research and contact discovery
 */

import express from 'express';
import { orchestrateAutoFind } from '../services/intelligence/orchestrator.js';
import { generateCostReport } from '../services/intelligence/costTracker.js';

const router = express.Router();

/**
 * POST /api/discovery/research
 * Research a company to find key contacts
 */
router.post('/research', async (req, res) => {
    try {
        const { company, targetRole, jobDescription, location } = req.body;

        if (!company || !targetRole) {
            return res.status(400).json({
                success: false,
                error: 'Missing required fields: company, targetRole',
            });
        }

        console.log(`\n🔬 API Request: Research ${company} for ${targetRole}`);

        const result = await orchestrateAutoFind({
            company,
            targetRole,
            jobDescription,
            location: location || 'US',
        });

        res.json(result);

    } catch (err) {
        console.error('Discovery research error:', err);
        res.status(500).json({
            success: false,
            error: err.message,
        });
    }
});

/**
 * GET /api/discovery/cost-report
 * Get cost tracking report
 */
router.get('/cost-report', (req, res) => {
    try {
        const report = generateCostReport();
        res.json({
            success: true,
            report,
        });
    } catch (err) {
        console.error('Cost report error:', err);
        res.status(500).json({
            success: false,
            error: err.message,
        });
    }
});

export default router;
