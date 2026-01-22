/**
 * AUTO-DISCOVERY SERVICE
 * 
 * Simplified and enhanced with OSINT intelligence.
 * Now uses GPT-4o Mini to find real people instead of guessing.
 */

import { orchestrateAutoFind } from './intelligence/orchestrator.js';
import { findEmailWithOSINT } from './emailFinder/smartEmailFinder.js';

/**
 * Discover contacts at a company for a target role
 * NOW WITH OSINT INTELLIGENCE
 */
export async function discoverContacts({
    company,
    companyDomain,
    targetRole,
    jobDescription,
    location = 'US',
    maxContacts = 2,
}) {
    console.log(`\n🔍 Auto-discovering contacts at ${company} for ${targetRole}...`);

    try {
        // Use the orchestrator to handle full OSINT research
        const result = await orchestrateAutoFind({
            company: companyDomain || company,
            targetRole,
            jobDescription,
            location,
        });

        if (!result.success) {
            throw new Error(result.error || 'Research failed');
        }

        // Format results for backward compatibility
        return result.contacts.map(contact => ({
            name: contact.fullName,
            firstName: contact.firstName,
            lastName: contact.lastName,
            role: contact.title,
            type: contact.type, // 'recruiter' or 'hiring_manager'
            email: contact.email,
            emailConfidence: contact.emailConfidence,
            emailVerified: contact.emailConfidence >= 80,
            emailSource: contact.emailMethod,
            linkedInUrl: contact.linkedInUrl,
            whyChosen: contact.whyChosen,
            company: contact.company,
            source: 'osint-research',
        }));

    } catch (err) {
        console.error(`✗ Auto-discovery failed: ${err.message}`);

        // Fallback: return generic role-based emails (old behavior)
        return fallbackToGenericEmails(company, companyDomain);
    }
}

/**
 * Fallback to basic role-based emails if OSINT fails
 */
function fallbackToGenericEmails(company, domain) {
    const normalizedDomain = domain?.includes('.') ? domain : `${company}.com`;

    console.log(`⚠️  Falling back to generic emails for ${normalizedDomain}`);

    return [
        {
            name: 'Recruiting Team',
            role: 'Recruiting',
            email: `recruiting@${normalizedDomain}`,
            emailConfidence: 40,
            emailVerified: false,
            source: 'generic-fallback',
        },
        {
            name: 'Hiring Manager',
            role: 'Hiring',
            email: `hiring@${normalizedDomain}`,
            emailConfidence: 35,
            emailVerified: false,
            source: 'generic-fallback',
        },
    ];
}

/**
 * Find a specific person at a company
 * ENHANCED WITH OSINT
 */
export async function findPerson({
    firstName,
    lastName,
    company,
    companyDomain,
    linkedIn,
    role,
    targetRole,
}) {
    console.log(`\n📧 Finding email for ${firstName} ${lastName} at ${company}...`);

    const result = await findEmailWithOSINT({
        firstName,
        lastName,
        company: companyDomain || company,
        linkedInUrl: linkedIn,
        role,
    });

    if (result.success) {
        return {
            name: `${firstName} ${lastName}`,
            firstName,
            lastName,
            company,
            companyDomain: result.company,
            email: result.email,
            emailConfidence: result.confidence,
            emailVerified: result.confidence >= 90,
            emailSource: result.method,
            role: role || 'Unknown',
            targetRole,
            alternativeEmails: result.alternatives,
            employmentVerified: result.employmentVerified,
            source: 'osint-enhanced',
        };
    }

    return {
        name: `${firstName} ${lastName}`,
        firstName,
        lastName,
        company,
        email: null,
        error: result.error,
        source: 'osint-enhanced',
    };
}

/**
 * Batch find emails for multiple contacts
 */
export async function batchFindEmails(contacts) {
    const results = [];

    for (const contact of contacts) {
        try {
            const result = await findPerson(contact);
            results.push(result);

            // Rate limiting between requests
            await new Promise(resolve => setTimeout(resolve, 3000));
        } catch (err) {
            results.push({
                ...contact,
                email: null,
                error: err.message,
            });
        }
    }

    return results;
}

export default { discoverContacts, findPerson, batchFindEmails };
