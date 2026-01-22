/**
 * AUTO DISCOVERY ORCHESTRATOR
 * 
 * Coordinates the complete Auto Find workflow:
 * 1. OSINT: Find recruiter + hiring manager (GPT-4o)
 * 2. Verify: Check emails via 7-layer engine
 * 3. Compose: Generate personalized emails for both contacts
 * 
 * This is the brain that connects osintPeopleFinder → emailFinder → emailComposer
 */

import { findPeopleOSINT, extractContacts, splitName } from './osintPeopleFinder.js';
import { findEmail } from './emailFinder.js';
import { composeEmail } from './emailComposer.js';

/**
 * Main orchestrator function for Auto Find & Reach mode
 * 
 * @param {Object} params
 * @param {string} params.companyName - Target company (e.g., "Salesforce")
 * @param {string} params.targetRole - Role to find people for (e.g., "Enterprise Sales")
 * @param {string} [params.location] - Optional location preference
 * @param {string} [params.jobDescription] - Optional job description for context
 * @param {string} [params.resumeText] - Your resume text for email personalization
 * @param {string} [params.senderName] - Your name for email composition
 * @returns {Promise<Object>} Complete results with verified contacts and composed emails
 */
export async function autoDiscoverAndCompose({
    companyName,
    targetRole,
    location = null,
    jobDescription = null,
    resumeText = '',
    senderName = null,
}) {
    console.log(`\n🤖 AUTO DISCOVERY: Starting for ${targetRole} at ${companyName}...`);

    const startTime = Date.now();
    const results = {
        success: false,
        companyName,
        targetRole,
        location,
        contacts: [],
        errors: [],
        meta: {
            started_at: new Date().toISOString(),
        },
    };

    try {
        // ====================================================================
        // STEP 1: OSINT - Find People
        // ====================================================================
        console.log('\n📍 Step 1/3: Finding people via OSINT...');

        const osintResult = await findPeopleOSINT({
            companyName,
            targetRole,
            location,
            jobDescription,
        });

        if (!osintResult.success || !osintResult.people || osintResult.people.length === 0) {
            results.errors.push({
                step: 'osint',
                error: osintResult.error || 'No people found',
            });
            results.meta.completed_at = new Date().toISOString();
            results.meta.processing_time_ms = Date.now() - startTime;
            return results;
        }

        const { recruiter, hiringManager } = extractContacts(osintResult);

        console.log(`✓ Found ${osintResult.people.length} people`);
        if (recruiter) console.log(`  - Recruiter: ${recruiter.full_name}`);
        if (hiringManager) console.log(`  - Hiring Manager: ${hiringManager.full_name}`);

        // Validate people (check for placeholders/hallucinations)
        const { validatePerson } = await import('./osintPeopleFinder.js');
        const validPeople = [];

        for (const person of osintResult.people) {
            const validation = validatePerson(person);
            if (!validation.valid) {
                console.log(`⚠ Rejecting ${person.full_name}: ${validation.issues.join(', ')}`);
            } else {
                validPeople.push(person);
            }
        }

        if (validPeople.length === 0) {
            results.errors.push({
                step: 'osint',
                error: 'All found people failed validation (likely placeholders or hallucinations)',
            });
            results.meta.completed_at = new Date().toISOString();
            results.meta.processing_time_ms = Date.now() - startTime;
            return results;
        }

        console.log(`✓ ${validPeople.length} valid people after filtering`);

        // ====================================================================
        // STEP 2: Verify Emails via 7-Layer Engine
        // ====================================================================
        console.log('\n📍 Step 2/3: Verifying emails via 7-layer engine...');

        const contactsToProcess = validPeople.filter(Boolean);

        for (const person of contactsToProcess) {
            const { firstName, lastName } = splitName(person.full_name);

            console.log(`\n  Verifying: ${person.full_name}...`);

            // Call 7-layer email verification
            let verificationResult;
            try {
                verificationResult = await findEmail({
                    firstName,
                    lastName,
                    company: companyName,
                    linkedInUrl: person.linkedin_url,
                });
            } catch (err) {
                console.error(`  ✗ Verification failed: ${err.message}`);
                verificationResult = {
                    success: false,
                    error: err.message,
                };
            }

            // Determine final email
            const llmEmail = person.work_email;
            const llmConfidence = person.email_confidence;

            let finalEmail = null;
            let finalConfidence = 0;
            let finalSource = 'none';

            if (verificationResult.success && verificationResult.email) {
                // Prefer 7-layer verified email
                finalEmail = verificationResult.email;
                finalConfidence = verificationResult.confidence || 0;
                finalSource = '7-layer-verified';
                console.log(`  ✓ Verified: ${finalEmail} (${finalConfidence}% confidence)`);
            } else if (llmEmail) {
                // Fallback to LLM prediction if verification failed
                finalEmail = llmEmail;
                finalConfidence = mapLLMConfidence(llmConfidence);
                finalSource = 'llm-prediction';
                console.log(`  ⚠ Using LLM prediction: ${finalEmail} (${llmConfidence} confidence)`);
            } else {
                console.log(`  ✗ No email found`);
            }

            // Store contact with verification results
            results.contacts.push({
                // Original OSINT data
                full_name: person.full_name,
                job_title: person.job_title,
                company: person.company,
                location: person.location,
                linkedin_url: person.linkedin_url,
                is_recruiter: person.is_recruiter,
                seniority_level: person.seniority_level,
                why_chosen: person.why_chosen,

                // Email verification results
                llm_predicted_email: llmEmail,
                llm_confidence: llmConfidence,
                verification_result: verificationResult,
                final_email: finalEmail,
                final_confidence: finalConfidence,
                final_source: finalSource,

                // Composed email (will be filled in step 3)
                composed_email: null,
            });
        }

        // ====================================================================
        // STEP 3: Compose Personalized Emails
        // ====================================================================
        console.log('\n📍 Step 3/3: Composing personalized emails...');

        for (const contact of results.contacts) {
            if (!contact.final_email) {
                console.log(`\n  ✗ Skipping ${contact.full_name} (no email)`);
                continue;
            }

            console.log(`\n  Composing for: ${contact.full_name}...`);

            try {
                const emailContent = await composeEmail({
                    contactName: contact.full_name,
                    contactRole: contact.job_title,
                    contactEmail: contact.final_email,
                    company: companyName,
                    targetRole,
                    jobDescription: jobDescription || '',
                    resumeText,
                    senderName,
                });

                contact.composed_email = {
                    subject: emailContent.subject,
                    body: emailContent.body,
                    html: emailContent.html,
                };

                console.log(`  ✓ Email composed: "${emailContent.subject}"`);

            } catch (err) {
                console.error(`  ✗ Composition failed: ${err.message}`);
                results.errors.push({
                    step: 'compose',
                    contact: contact.full_name,
                    error: err.message,
                });
            }
        }

        // ====================================================================
        // Final Results
        // ====================================================================
        results.success = results.contacts.some(c => c.composed_email !== null);
        results.meta.completed_at = new Date().toISOString();
        results.meta.processing_time_ms = Date.now() - startTime;
        results.meta.osint_data = {
            company: osintResult.company,
            function: osintResult.function,
            assumptions: osintResult.assumptions,
        };

        console.log(`\n✅ AUTO DISCOVERY COMPLETE`);
        console.log(`   - Contacts found: ${results.contacts.length}`);
        console.log(`   - Emails composed: ${results.contacts.filter(c => c.composed_email).length}`);
        console.log(`   - Processing time: ${results.meta.processing_time_ms}ms`);

        return results;

    } catch (err) {
        console.error('\n💥 AUTO DISCOVERY FAILED:', err.message);

        results.success = false;
        results.errors.push({
            step: 'orchestrator',
            error: err.message,
        });
        results.meta.completed_at = new Date().toISOString();
        results.meta.processing_time_ms = Date.now() - startTime;

        return results;
    }
}

/**
 * Map LLM confidence labels to numeric scores
 */
function mapLLMConfidence(label) {
    const map = {
        high: 85,
        medium: 70,
        low: 50,
        none: 0,
    };
    return map[label] || 0;
}

// ============================================================================
// EXPORTS
// ============================================================================

export default {
    autoDiscoverAndCompose,
};
