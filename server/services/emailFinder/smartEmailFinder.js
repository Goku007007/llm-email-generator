/**
 * SMART EMAIL FINDER
 * 
 * Enhanced email finding with OSINT integration.
 * Combines employment verification, pattern discovery, and intelligent email generation.
 * 
 * This replaces the old emailFinder.js with a smarter, OSINT-powered approach.
 */

import { verifyEmployment } from '../osint/employmentVerifier.js';
import { discoverEmailPattern } from '../osint/patternDiscovery.js';
import { generatePatterns } from '../emailVerifier/patternGenerator.js';
import { verifyEmail } from '../emailVerifier/index.js';
import env from '../../config/env.js';

/**
 * Find email with full OSINT intelligence
 */
export async function findEmailWithOSINT({
    firstName,
    lastName,
    company,
    linkedInUrl,
    role,
    skipEmploymentVerification = false,
}) {
    console.log(`\n📧 Finding email for ${firstName} ${lastName} at ${company}...`);

    const domain = company.includes('.') ? company : `${company}.com`;
    const results = {
        firstName,
        lastName,
        company: domain,
        email: null,
        confidence: 0,
        method: null,
        alternatives: [],
    };

    // Step 1: Employment Verification (optional but recommended)
    let employment = null;
    if (!skipEmploymentVerification && linkedInUrl) {
        try {
            employment = await verifyEmployment({
                firstName,
                lastName,
                company,
                linkedInUrl,
                role,
            });

            if (employment.verified === false && employment.confidence > 60) {
                console.log(`⚠️  Employment verification suggests person may not work at ${company}`);
                results.warning = 'Person may no longer work at this company';
                results.employmentConfidence = employment.confidence;
            }
        } catch (err) {
            console.log(`⚠️  Employment verification failed: ${err.message}`);
        }
    }

    // Step 2: Discover Email Pattern (OSINT)
    let discoveredPattern = null;
    try {
        discoveredPattern = await discoverEmailPattern(domain);
        console.log(`✓ Pattern discovered: ${discoveredPattern.pattern} (${discoveredPattern.confidence}% confidence)`);
    } catch (err) {
        console.log(`⚠️  Pattern discovery failed: ${err.message}`);
    }

    // Step 3: Generate Email Candidates
    const candidates = generateSmartCandidates({
        firstName,
        lastName,
        domain,
        discoveredPattern,
    });

    console.log(`  Generated ${candidates.length} email candidates`);

    // Step 4: Verify Candidates (SMTP)
    const verifiedCandidates = [];

    for (const candidate of candidates.slice(0, 5)) { // Check top 5
        try {
            const verification = await verifyEmail(candidate.email);

            verifiedCandidates.push({
                ...candidate,
                smtpVerified: verification.valid,
                smtpConfidence: verification.confidence,
                isCatchAll: verification.isCatchAll,
            });

            // If we find a valid email, stop checking
            if (verification.valid === true && verification.confidence >= 80) {
                break;
            }

        } catch (err) {
            verifiedCandidates.push({
                ...candidate,
                smtpVerified: 'error',
                smtpConfidence: 0,
            });
        }
    }

    // Step 5: Select Best Email
    const bestEmail = selectBestEmail(verifiedCandidates, discoveredPattern, employment);

    if (bestEmail) {
        results.success = true;
        results.email = bestEmail.email;
        results.confidence = bestEmail.finalConfidence;
        results.method = bestEmail.method;
        results.patternSource = discoveredPattern?.source;
        results.employmentVerified = employment?.verified;
        results.alternatives = verifiedCandidates
            .filter(c => c.email !== bestEmail.email && c.smtpConfidence > 30)
            .map(c => ({ email: c.email, confidence: c.smtpConfidence }))
            .slice(0, 3);

        console.log(`✓ Email found: ${results.email} (${results.confidence}% confidence)`);
    } else {
        results.success = false;
        results.error = 'Could not confidently determine email address';
        console.log(`✗ No high-confidence email found`);
    }

    return results;
}

/**
 * Generate smart email candidates using discovered pattern
 */
function generateSmartCandidates({ firstName, lastName, domain, discoveredPattern }) {
    const candidates = [];

    // Priority 1: Use discovered pattern if available and high confidence
    if (discoveredPattern && discoveredPattern.confidence >= 70) {
        const email = applyPattern(discoveredPattern.pattern, firstName, lastName, domain);
        if (email) {
            candidates.push({
                email,
                pattern: discoveredPattern.pattern,
                priority: 1,
                baseConfidence: discoveredPattern.confidence,
                source: 'osint-discovered-pattern',
            });
        }
    }

    // Priority 2: Generate all standard patterns (fallback)
    const standardPatterns = generatePatterns(firstName, lastName, domain, {
        companySize: 'medium',
        industry: 'tech',
    });

    standardPatterns.forEach((pattern, index) => {
        // Skip if already added from discovered pattern
        if (discoveredPattern && pattern.pattern === discoveredPattern.pattern) {
            return;
        }

        candidates.push({
            email: pattern.email,
            pattern: pattern.pattern,
            priority: index + 2,
            baseConfidence: pattern.likelihood,
            source: 'standard-pattern-generation',
        });
    });

    // Sort by priority
    candidates.sort((a, b) => a.priority - b.priority);

    return candidates;
}

/**
 * Apply a pattern to generate an email
 */
function applyPattern(patternName, firstName, lastName, domain) {
    const f = firstName.toLowerCase().replace(/[^a-z]/g, '');
    const l = lastName.toLowerCase().replace(/[^a-z]/g, '');
    const fi = f[0];
    const li = l ? l[0] : '';

    const patterns = {
        'firstname.lastname': `${f}.${l}@${domain}`,
        'firstnamelastname': `${f}${l}@${domain}`,
        'firstinitiallastname': `${fi}${l}@${domain}`,
        'firstname': `${f}@${domain}`,
        'firstname_lastname': `${f}_${l}@${domain}`,
        'firstname-lastname': `${f}-${l}@${domain}`,
        'lastname.firstname': `${l}.${f}@${domain}`,
        'initial.lastname': `${fi}.${l}@${domain}`,
        'firstnamelastinitial': `${f}${li}@${domain}`,
    };

    return patterns[patternName] || null;
}

/**
 * Select the best email from verified candidates
 */
function selectBestEmail(candidates, discoveredPattern, employment) {
    if (candidates.length === 0) return null;

    // Score each candidate
    const scored = candidates.map(candidate => {
        let score = candidate.baseConfidence || 50;

        // Boost for SMTP verification
        if (candidate.smtpVerified === true) {
            score += 30;
        } else if (candidate.smtpVerified === false) {
            score = 0; // Invalid emails get zero
        }

        // Boost if matches discovered pattern
        if (discoveredPattern && candidate.pattern === discoveredPattern.pattern) {
            score += 15;
        }

        // Penalty for catch-all domains (less certain)
        if (candidate.isCatchAll) {
            score -= 20;
        }

        // Boost if employment is verified
        if (employment && employment.verified && employment.confidence >= 70) {
            score += 10;
        }

        return {
            ...candidate,
            finalConfidence: Math.min(95, Math.max(0, score)),
            method: determineMethod(candidate, discoveredPattern),
        };
    });

    // Sort by confidence
    scored.sort((a, b) => b.finalConfidence - a.finalConfidence);

    // Return best if confidence >= 50
    const best = scored[0];
    return best.finalConfidence >= 50 ? best : null;
}

/**
 * Determine the method used to find the email
 */
function determineMethod(candidate, discoveredPattern) {
    if (candidate.smtpVerified === true && candidate.source === 'osint-discovered-pattern') {
        return 'osint-pattern-smtp-verified';
    }
    if (candidate.smtpVerified === true) {
        return 'pattern-smtp-verified';
    }
    if (candidate.source === 'osint-discovered-pattern') {
        return 'osint-pattern-guess';
    }
    return 'pattern-guess';
}

/**
 * Batch find emails for multiple people
 */
export async function batchFindEmails(contacts) {
    const results = [];

    for (const contact of contacts) {
        try {
            const result = await findEmailWithOSINT({
                firstName: contact.firstName,
                lastName: contact.lastName,
                company: contact.company,
                linkedInUrl: contact.linkedInUrl,
                role: contact.role,
            });

            results.push({
                ...contact,
                ...result,
            });

            // Rate limiting: 3 seconds between requests
            await new Promise(resolve => setTimeout(resolve, 3000));

        } catch (err) {
            results.push({
                ...contact,
                success: false,
                error: err.message,
            });
        }
    }

    return results;
}

export default {
    findEmailWithOSINT,
    batchFindEmails,
};
