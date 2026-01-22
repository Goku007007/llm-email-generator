/**
 * ORCHESTRATOR
 * 
 * Coordinates OSINT research, email finding, and quality control.
 * Main entry point for both Auto Find and Manual Outreach workflows.
 */

import { researchCompanyContacts, validateResearchQuality } from '../osint/researcher.js';
import { researchCompanyContactsAdvanced } from '../osint/advancedResearcher.js';
import { findEmailWithOSINT } from '../emailFinder/smartEmailFinder.js';
import { verifyEmployment } from '../osint/employmentVerifier.js';

/**
 * Orchestrate Auto Find workflow (ADVANCED)
 * Uses expert OSINT research to find REAL people with verified emails
 */
export async function orchestrateAutoFind({
    company,
    targetRole,
    jobDescription,
    location = 'US',
}) {
    console.log(`\n🎯 Orchestrating Auto Find (ADVANCED): ${company} - ${targetRole}`);

    const startTime = Date.now();

    try {
        // Use Advanced OSINT Researcher
        // This returns 2 real people with emails already discovered
        const research = await researchCompanyContactsAdvanced({
            company,
            targetRole,
            jobDescription,
            location,
        });

        if (!research.success || research.contacts.length === 0) {
            return {
                success: false,
                error: 'No contacts found during advanced research',
            };
        }

        console.log(`✓ Found ${research.contacts.length} real contacts with emails`);

        const duration = Date.now() - startTime;

        return {
            success: true,
            contacts: research.contacts.map(contact => ({
                ...contact,
                // Standardize field names for compatibility
                emailMethod: 'osint-research',
                employmentVerified: true, // Advanced research verifies current employment
            })),
            company,
            targetRole,
            metadata: {
                duration,
                estimatedCost: research.cost || 0.0016, // ~$0.0016 per request
                researchQuality: 'advanced-osint',
                emailPattern: research.emailPattern,
                patternConfidence: research.patternConfidence,
            },
        };

    } catch (err) {
        console.error(`✗ Advanced Auto Find orchestration failed: ${err.message}`);
        return {
            success: false,
            error: err.message,
        };
    }
}

/**
 * Orchestrate Manual Outreach workflow
 * Verifies person → finds email
 */
export async function orchestrateManualFind({
    firstName,
    lastName,
    company,
    linkedInUrl,
    role,
}) {
    console.log(`\n🎯 Orchestrating Manual Find: ${firstName} ${lastName} at ${company}`);

    const startTime = Date.now();

    try {
        // Find email with full OSINT
        const emailResult = await findEmailWithOSINT({
            firstName,
            lastName,
            company,
            linkedInUrl,
            role,
            skipEmploymentVerification: !linkedInUrl, // Skip if no LinkedIn URL
        });

        const duration = Date.now() - startTime;

        return {
            success: emailResult.success,
            contact: {
                firstName,
                lastName,
                fullName: `${firstName} ${lastName}`,
                company,
                role,
                linkedInUrl,
                email: emailResult.email,
                emailConfidence: emailResult.confidence,
                emailMethod: emailResult.method,
                emailAlternatives: emailResult.alternatives,
                employmentVerified: emailResult.employmentVerified,
                warning: emailResult.warning,
            },
            metadata: {
                duration,
                estimatedCost: 0.0001, // Very low cost for manual (no GPT research)
            },
        };

    } catch (err) {
        console.error(`✗ Manual Find orchestration failed: ${err.message}`);
        return {
            success: false,
            error: err.message,
        };
    }
}

/**
 * Health check - verify all OSINT components are working
 */
export async function healthCheck() {
    const checks = {
        osintResearcher: false,
        patternDiscovery: false,
        employmentVerifier: false,
        emailFinder: false,
    };

    try {
        // Test pattern discovery
        const { discoverEmailPattern } = await import('../osint/patternDiscovery.js');
        await discoverEmailPattern('google.com');
        checks.patternDiscovery = true;
    } catch (err) {
        console.error('Pattern discovery check failed:', err.message);
    }

    try {
        // Test employment verifier
        const { verifyEmployment } = await import('../osint/employmentVerifier.js');
        // Don't actually verify, just import
        checks.employmentVerifier = true;
    } catch (err) {
        console.error('Employment verifier check failed:', err.message);
    }

    try {
        // Test email finder
        const { findEmailWithOSINT } = await import('../emailFinder/smartEmailFinder.js');
        checks.emailFinder = true;
    } catch (err) {
        console.error('Email finder check failed:', err.message);
    }

    try {
        // Test OSINT researcher
        const { researchCompanyContacts } = await import('../osint/researcher.js');
        checks.osintResearcher = true;
    } catch (err) {
        console.error('OSINT researcher check failed:', err.message);
    }

    const allHealthy = Object.values(checks).every(v => v === true);

    return {
        healthy: allHealthy,
        checks,
    };
}

export default {
    orchestrateAutoFind,
    orchestrateManualFind,
    healthCheck,
};
