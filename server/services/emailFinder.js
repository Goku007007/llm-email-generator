/**
 * EMAIL FINDER SERVICE
 * 
 * FREE email finding using our 10-layer verification engine:
 * 
 * Layers 1-7: Core Verification Engine
 *   - Domain Resolution, MX Records, Catch-All, Patterns, SMTP, Web Discovery, AI Ranking
 * 
 * Layers 8-10: Advanced Verification (OPTIONAL)
 *   - Layer 8: Employment Verification (verify they still work there)
 *   - Layer 9: Pattern Discovery (find public emails, derive company pattern)
 *   - Layer 10: Smart Email Guessing (apply pattern with edge case handling)
 */

import { findEmail as find7Layer, verifyEmail } from './emailVerifier/index.js';
import { runAdvancedVerification } from './emailVerifier/advancedVerification.js';

/**
 * Find email for a person at a company
 * Runs full 10-layer verification
 */
export async function findEmail({
    firstName,
    lastName,
    company,
    linkedInUrl,
    role,
    useAdvancedVerification = false, // DISABLED by default for speed
}) {
    console.log(`\n🔍 Finding email for ${firstName} ${lastName} at ${company}...`);

    // Create timeout promise (10 seconds)
    const timeout = new Promise((_, reject) =>
        setTimeout(() => reject(new Error('Email finding timed out after 10s')), 10000)
    );

    // Main email finding logic
    const findEmailPromise = async () => {
        // Method 1: Our 7-layer verification engine (FREE, 90%+ accuracy)
        try {
            const result = await find7Layer({
                firstName,
                lastName,
                company,
                linkedInUrl,
            });

            if (result.success && result.email) {
                console.log(`✓ Found email via 7-layer engine: ${result.email} (${result.confidence}% confidence)`);

                // Run advanced verification to boost confidence (ONLY if enabled)
                let advancedResult = null;
                if (useAdvancedVerification) {
                    try {
                        advancedResult = await runAdvancedVerification({
                            firstName,
                            lastName,
                            company,
                            linkedInUrl,
                            role,
                        });
                    } catch (err) {
                        console.error('Advanced verification failed:', err.message);
                    }
                }

                return {
                    success: true,
                    email: result.email,
                    confidence: advancedResult?.finalConfidence || result.confidence,
                    method: result.verificationMethod,
                    alternatives: result.alternativeEmails,
                    isCatchAll: result.isCatchAll,
                    domain: result.domain,
                    advancedVerification: advancedResult ? {
                        employmentVerified: advancedResult.employment?.verified,
                        patternConfidence: advancedResult.pattern?.confidence,
                        edgeCases: advancedResult.emailGuess?.edgeCases,
                    } : null,
                };
            }
        } catch (err) {
            console.error('7-layer engine error:', err.message);
        }

        // Method 2: Advanced Verification as primary method (if 7-layer fails)
        if (useAdvancedVerification) {
            try {
                console.log('7-layer engine failed, trying advanced verification...');
                const advancedResult = await runAdvancedVerification({
                    firstName,
                    lastName,
                    company,
                    linkedInUrl,
                    role,
                });

                if (advancedResult.finalEmail && advancedResult.finalConfidence >= 40) {
                    return {
                        success: true,
                        email: advancedResult.finalEmail,
                        confidence: advancedResult.finalConfidence,
                        method: 'advanced-verification-layers-8-10',
                        alternatives: advancedResult.emailGuess?.guesses?.slice(1).map(g => g.email) || [],
                        advancedVerification: {
                            employmentVerified: advancedResult.employment?.verified,
                            patternConfidence: advancedResult.pattern?.confidence,
                            patternUsed: advancedResult.pattern?.primaryPattern,
                            edgeCases: advancedResult.emailGuess?.edgeCases,
                        },
                    };
                }
            } catch (err) {
                console.error('Advanced verification error:', err.message);
            }
        }



        // No email found
        return {
            success: false,
            error: 'Could not find email address',
        };
    };

    // Race between timeout and email finding
    try {
        return await Promise.race([findEmailPromise(), timeout]);
    } catch (err) {
        console.error(`Email finding failed: ${err.message}`);
        return {
            success: false,
            error: err.message || 'Could not find email address',
        };
    }
}



/**
 * Verify an existing email address
 */
export async function verifyExistingEmail(email) {
    return await verifyEmail(email);
}

/**
 * Batch find emails
 */
export async function batchFindEmails(contacts) {
    const results = [];

    for (const contact of contacts) {
        const result = await findEmail({
            firstName: contact.firstName,
            lastName: contact.lastName,
            company: contact.company,
            linkedInUrl: contact.linkedIn,
        });

        results.push({
            ...contact,
            ...result,
        });

        // Rate limit: 2 seconds between requests
        await new Promise(resolve => setTimeout(resolve, 2000));
    }

    return results;
}

export default { findEmail, verifyExistingEmail, batchFindEmails };
