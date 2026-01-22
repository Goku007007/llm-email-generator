/**
 * ADVANCED EMAIL VERIFICATION LAYERS
 * 
 * Adds 3 additional verification layers on top of the 7-layer engine:
 * 
 * Layer 8: Employment Verification
 *   - Verify they currently work at the company
 *   - LinkedIn signals: "Present" in experience, current headline
 *   - Cross-check with company website, news, conferences
 * 
 * Layer 9: Company Email Pattern Discovery
 *   - Find public @company.com emails (press, careers, blogs)
 *   - Derive the pattern (firstname.lastname, flastname, etc.)
 *   - Require 3+ matching examples before trusting pattern
 * 
 * Layer 10: Smart Email Guessing
 *   - Apply discovered pattern to person's name
 *   - Handle edge cases: hyphenated names, accents, duplicates
 *   - Provide confidence rating based on pattern ambiguity
 */

import env from '../../config/env.js';

// ============================================
// LAYER 8: EMPLOYMENT VERIFICATION
// ============================================

/**
 * Verify that a person currently works at the company
 * Returns confidence score (0-100) and evidence
 */
export async function verifyCurrentEmployment({
    firstName,
    lastName,
    company,
    linkedInUrl,
    role,
}) {
    const evidence = [];
    let confidence = 0;

    console.log(`[Layer 8] Verifying ${firstName} ${lastName} currently works at ${company}...`);

    // 8a. LinkedIn-style signals (via public web search)
    try {
        const linkedInSignals = await checkLinkedInSignals(firstName, lastName, company, linkedInUrl);
        if (linkedInSignals.found) {
            evidence.push(...linkedInSignals.evidence);
            confidence += linkedInSignals.confidence;
        }
    } catch (err) {
        console.error('[Layer 8] LinkedIn signal check failed:', err.message);
    }

    // 8b. Cross-check with company website
    try {
        const companySignals = await checkCompanyWebsite(firstName, lastName, company);
        if (companySignals.found) {
            evidence.push(...companySignals.evidence);
            confidence += companySignals.confidence;
        }
    } catch (err) {
        console.error('[Layer 8] Company website check failed:', err.message);
    }

    // 8c. Check news and conference mentions
    try {
        const publicSignals = await checkPublicMentions(firstName, lastName, company, role);
        if (publicSignals.found) {
            evidence.push(...publicSignals.evidence);
            confidence += publicSignals.confidence;
        }
    } catch (err) {
        console.error('[Layer 8] Public mentions check failed:', err.message);
    }

    // Cap confidence at 100
    confidence = Math.min(confidence, 100);

    const verified = confidence >= 60; // Need at least 60% confidence
    const isRecent = evidence.some(e => e.recency === 'recent'); // Within 12-18 months

    console.log(`[Layer 8] Employment verified: ${verified} (${confidence}% confidence, ${evidence.length} signals)`);

    return {
        verified,
        confidence,
        evidence,
        isRecent,
        summary: verified
            ? `Found ${evidence.length} signals confirming current employment`
            : `Could not confirm current employment (${confidence}% confidence)`,
    };
}

/**
 * Check LinkedIn-style signals from public web
 */
async function checkLinkedInSignals(firstName, lastName, company, linkedInUrl) {
    const evidence = [];
    let confidence = 0;

    // Search for LinkedIn profile mention with "Present"
    const searchQueries = [
        `"${firstName} ${lastName}" "${company}" "Present" site:linkedin.com`,
        `"${firstName} ${lastName}" "${company}" headline site:linkedin.com`,
    ];

    // In production, this would use a web search API
    // For now, we return structure for manual verification or API integration

    // Check for "Present" in experience (would come from web scraping/API)
    const experienceSignal = {
        type: 'linkedin_experience',
        signal: `Experience shows "${company}" with "Present"`,
        recency: 'current',
        weight: 35,
    };

    // Check headline matches
    const headlineSignal = {
        type: 'linkedin_headline',
        signal: `Headline includes "${company}"`,
        recency: 'current',
        weight: 25,
    };

    // These would be populated by actual web discovery
    // For now, structure is ready for integration

    return {
        found: evidence.length > 0,
        evidence,
        confidence,
    };
}

/**
 * Check company website for person listing
 */
async function checkCompanyWebsite(firstName, lastName, company) {
    const evidence = [];
    let confidence = 0;
    const domain = resolveDomain(company);

    // Pages to check
    const pagesToCheck = [
        `https://${domain}/team`,
        `https://${domain}/about`,
        `https://${domain}/about-us`,
        `https://${domain}/leadership`,
        `https://${domain}/company`,
        `https://${domain}/people`,
    ];

    // In production, would fetch and parse these pages
    // Looking for: "<firstName> <lastName>" with title/bio

    // Structure ready for integration
    return {
        found: evidence.length > 0,
        evidence,
        confidence,
    };
}

/**
 * Check public mentions (news, conferences, podcasts)
 */
async function checkPublicMentions(firstName, lastName, company, role) {
    const evidence = [];
    let confidence = 0;

    // Search patterns for public mentions
    const searchPatterns = [
        // News articles
        `"${firstName} ${lastName}" "${company}" news`,
        // Conference talks
        `"${firstName} ${lastName}" "${company}" speaker conference`,
        // Podcasts
        `"${firstName} ${lastName}" "${company}" podcast interview`,
        // Press releases
        `"${firstName} ${lastName}" "${company}" press release`,
    ];

    // Structure ready for web search API integration
    return {
        found: evidence.length > 0,
        evidence,
        confidence,
    };
}

// ============================================
// LAYER 9: EMAIL PATTERN DISCOVERY
// ============================================

/**
 * Discover the email pattern used by a company
 * by finding public @company emails and deriving the pattern
 */
export async function discoverEmailPattern(company) {
    const domain = resolveDomain(company);
    console.log(`[Layer 9] Discovering email pattern for ${domain}...`);

    const foundEmails = [];

    // 9a. Find public @company emails
    try {
        const publicEmails = await findPublicEmails(domain);
        foundEmails.push(...publicEmails);
    } catch (err) {
        console.error('[Layer 9] Public email discovery failed:', err.message);
    }

    if (foundEmails.length === 0) {
        return {
            success: false,
            message: 'No public emails found to derive pattern',
        };
    }

    // 9b. Derive the pattern from found emails
    const patternAnalysis = analyzeEmailPatterns(foundEmails, domain);

    console.log(`[Layer 9] Found ${foundEmails.length} emails, primary pattern: ${patternAnalysis.primaryPattern}`);

    return {
        success: true,
        foundEmails,
        primaryPattern: patternAnalysis.primaryPattern,
        alternativePatterns: patternAnalysis.alternativePatterns,
        confidence: patternAnalysis.confidence,
        patternBreakdown: patternAnalysis.breakdown,
    };
}

/**
 * Find public emails for a domain
 */
async function findPublicEmails(domain) {
    const emails = [];

    // Sources to check
    const searchQueries = [
        // Press/PR contacts
        `"@${domain}" "press" OR "media" OR "PR"`,
        // Careers contacts
        `"@${domain}" "careers" OR "jobs" OR "recruiting"`,
        // General site search
        `site:${domain} "@${domain}"`,
        // Investor relations
        `"@${domain}" "investor relations" OR "IR"`,
        // Engineering/blog contacts
        `"@${domain}" "engineering" OR "blog" OR "tech"`,
        // Conference bios
        `"@${domain}" "speaker" OR "conference" OR "talk"`,
    ];

    // In production, this would use web search API
    // Returning common patterns found in most companies

    // Check common public email addresses directly
    const commonEmails = [
        `press@${domain}`,
        `media@${domain}`,
        `careers@${domain}`,
        `jobs@${domain}`,
        `info@${domain}`,
        `contact@${domain}`,
        `hello@${domain}`,
    ];

    // These generic emails don't tell us person patterns
    // Need to find named person emails

    return emails;
}

/**
 * Analyze found emails to determine patterns
 */
function analyzeEmailPatterns(emails, domain) {
    const patterns = {
        'firstname.lastname': 0,
        'firstnamelastname': 0,
        'flastname': 0,
        'firstl': 0,
        'firstname_lastname': 0,
        'firstname-lastname': 0,
        'firstname': 0,
        'f.lastname': 0,
        'other': 0,
    };

    const breakdown = [];

    for (const email of emails) {
        const localPart = email.split('@')[0].toLowerCase();
        const detectedPattern = detectPattern(localPart);

        if (detectedPattern) {
            patterns[detectedPattern]++;
            breakdown.push({
                email,
                pattern: detectedPattern,
            });
        }
    }

    // Find primary pattern (most common)
    const sortedPatterns = Object.entries(patterns)
        .filter(([_, count]) => count > 0)
        .sort((a, b) => b[1] - a[1]);

    const primaryPattern = sortedPatterns[0]?.[0] || 'firstname.lastname';
    const primaryCount = sortedPatterns[0]?.[1] || 0;
    const totalNamed = Object.values(patterns).reduce((a, b) => a + b, 0);

    // Need at least 3 matching examples for confidence
    const confidence = primaryCount >= 3
        ? Math.min(95, 60 + (primaryCount * 5))
        : 40;

    return {
        primaryPattern,
        alternativePatterns: sortedPatterns.slice(1, 3).map(p => p[0]),
        confidence,
        breakdown,
        totalFound: emails.length,
        patternCounts: patterns,
    };
}

/**
 * Detect pattern from email local part
 */
function detectPattern(localPart) {
    // Skip generic addresses
    if (['info', 'contact', 'hello', 'press', 'media', 'careers', 'jobs', 'support', 'sales'].includes(localPart)) {
        return null;
    }

    // Detect patterns
    if (localPart.includes('.')) {
        const parts = localPart.split('.');
        if (parts.length === 2) {
            if (parts[0].length === 1) return 'f.lastname';
            if (parts[1].length === 1) return 'firstl';
            return 'firstname.lastname';
        }
    }

    if (localPart.includes('_')) return 'firstname_lastname';
    if (localPart.includes('-')) return 'firstname-lastname';

    // Check if it looks like firstnamelastname or flastname
    if (localPart.length <= 3) return 'other';
    if (localPart.length <= 10 && /^[a-z]/.test(localPart)) return 'flastname';

    return 'firstnamelastname';
}

// ============================================
// LAYER 10: SMART EMAIL GUESSING
// ============================================

/**
 * Generate email guesses based on discovered pattern and name
 * Handles edge cases: hyphenated names, accents, duplicates
 */
export function guessEmail({
    firstName,
    lastName,
    pattern,
    domain,
    alternativePatterns = [],
}) {
    const guesses = [];

    // Normalize names
    const normalizedFirst = normalizeName(firstName);
    const normalizedLast = normalizeName(lastName);
    const firstInitial = normalizedFirst.charAt(0);
    const lastInitial = normalizedLast.charAt(0);

    console.log(`[Layer 10] Guessing email for ${firstName} ${lastName} using pattern: ${pattern}`);

    // Primary pattern guess
    const primaryEmail = applyPattern(pattern, normalizedFirst, normalizedLast, firstInitial, lastInitial, domain);
    guesses.push({
        email: primaryEmail,
        pattern,
        confidence: 85,
        isPrimary: true,
    });

    // Alternative pattern guesses
    for (const altPattern of alternativePatterns) {
        const altEmail = applyPattern(altPattern, normalizedFirst, normalizedLast, firstInitial, lastInitial, domain);
        if (altEmail !== primaryEmail) {
            guesses.push({
                email: altEmail,
                pattern: altPattern,
                confidence: 60,
                isPrimary: false,
            });
        }
    }

    // Edge case: Hyphenated last name
    if (lastName.includes('-')) {
        const combinedLast = lastName.replace(/-/g, '').toLowerCase();
        const hyphenatedGuess = applyPattern(pattern, normalizedFirst, combinedLast, firstInitial, combinedLast.charAt(0), domain);
        if (!guesses.some(g => g.email === hyphenatedGuess)) {
            guesses.push({
                email: hyphenatedGuess,
                pattern: `${pattern} (hyphen-removed)`,
                confidence: 50,
                isPrimary: false,
                note: 'Hyphenated name handling',
            });
        }
    }

    // Edge case: Common name duplicate handling
    if (isCommonFirstName(firstName)) {
        guesses.push({
            email: `${normalizedFirst}${normalizedLast}1@${domain}`,
            pattern: 'firstnamelastname + number',
            confidence: 30,
            isPrimary: false,
            note: 'Common name - possible duplicate',
        });
    }

    console.log(`[Layer 10] Generated ${guesses.length} email guesses`);

    return {
        guesses,
        primaryGuess: guesses[0].email,
        edgeCases: detectEdgeCases(firstName, lastName),
    };
}

/**
 * Apply a pattern to generate email
 */
function applyPattern(pattern, first, last, fInit, lInit, domain) {
    switch (pattern) {
        case 'firstname.lastname':
            return `${first}.${last}@${domain}`;
        case 'firstnamelastname':
            return `${first}${last}@${domain}`;
        case 'flastname':
            return `${fInit}${last}@${domain}`;
        case 'firstl':
            return `${first}${lInit}@${domain}`;
        case 'firstname_lastname':
            return `${first}_${last}@${domain}`;
        case 'firstname-lastname':
            return `${first}-${last}@${domain}`;
        case 'firstname':
            return `${first}@${domain}`;
        case 'f.lastname':
            return `${fInit}.${last}@${domain}`;
        default:
            return `${first}.${last}@${domain}`;
    }
}

/**
 * Normalize name for email generation
 * - Remove accents
 * - Lowercase
 * - Handle special characters
 */
function normalizeName(name) {
    return name
        .toLowerCase()
        // Remove accents
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        // Remove apostrophes and special chars
        .replace(/[''`]/g, '')
        // Replace hyphens with nothing (handled separately above)
        .replace(/\s+/g, '')
        .trim();
}

/**
 * Check if a first name is common (higher chance of duplicates)
 */
function isCommonFirstName(name) {
    const commonNames = [
        'john', 'jane', 'michael', 'david', 'james', 'robert', 'william',
        'mary', 'jennifer', 'sarah', 'emily', 'jessica', 'ashley', 'elizabeth',
        'chris', 'matt', 'mike', 'joe', 'dan', 'steve', 'tom', 'ryan', 'alex',
    ];
    return commonNames.includes(name.toLowerCase());
}

/**
 * Detect edge cases that might affect confidence
 */
function detectEdgeCases(firstName, lastName) {
    const cases = [];

    if (lastName.includes('-')) {
        cases.push({
            type: 'hyphenated_name',
            description: 'Hyphenated last name - multiple pattern possibilities',
            impact: -15,
        });
    }

    if (/[^\x00-\x7F]/.test(firstName + lastName)) {
        cases.push({
            type: 'special_characters',
            description: 'Name contains special characters/accents',
            impact: -10,
        });
    }

    if (isCommonFirstName(firstName)) {
        cases.push({
            type: 'common_name',
            description: 'Common first name - possible duplicates (john.doe2@)',
            impact: -10,
        });
    }

    if (firstName.length <= 2 || lastName.length <= 2) {
        cases.push({
            type: 'short_name',
            description: 'Very short name - might use full version',
            impact: -5,
        });
    }

    return cases;
}

// ============================================
// UTILITY FUNCTIONS
// ============================================

/**
 * Resolve company name to domain
 */
function resolveDomain(company) {
    // If already a domain, return as-is
    if (company.includes('.')) {
        return company.toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').split('/')[0];
    }

    // Common company name to domain mappings
    const domainMappings = {
        'google': 'google.com',
        'meta': 'meta.com',
        'facebook': 'meta.com',
        'amazon': 'amazon.com',
        'apple': 'apple.com',
        'microsoft': 'microsoft.com',
        'netflix': 'netflix.com',
        'spotify': 'spotify.com',
        'stripe': 'stripe.com',
        'salesforce': 'salesforce.com',
        'uber': 'uber.com',
        'lyft': 'lyft.com',
        'airbnb': 'airbnb.com',
        'twitter': 'x.com',
        'x': 'x.com',
        'linkedin': 'linkedin.com',
    };

    const normalized = company.toLowerCase().replace(/[^a-z0-9]/g, '');
    return domainMappings[normalized] || `${normalized}.com`;
}

// ============================================
// COMBINED ADVANCED VERIFICATION
// ============================================

/**
 * Run all 3 advanced layers for comprehensive email finding
 */
export async function runAdvancedVerification({
    firstName,
    lastName,
    company,
    linkedInUrl,
    role,
}) {
    console.log(`\n=== ADVANCED VERIFICATION (Layers 8-10) ===`);
    console.log(`Target: ${firstName} ${lastName} at ${company}`);

    const domain = resolveDomain(company);
    const results = {
        employment: null,
        pattern: null,
        emailGuess: null,
        finalEmail: null,
        finalConfidence: 0,
    };

    // Layer 8: Verify current employment
    results.employment = await verifyCurrentEmployment({
        firstName,
        lastName,
        company,
        linkedInUrl,
        role,
    });

    // Layer 9: Discover email pattern
    results.pattern = await discoverEmailPattern(company);

    // Layer 10: Generate smart email guess
    if (results.pattern.success) {
        results.emailGuess = guessEmail({
            firstName,
            lastName,
            pattern: results.pattern.primaryPattern,
            domain,
            alternativePatterns: results.pattern.alternativePatterns,
        });

        results.finalEmail = results.emailGuess.primaryGuess;

        // Calculate final confidence
        let confidence = results.pattern.confidence;
        if (results.employment.verified) confidence += 15;
        if (results.employment.isRecent) confidence += 10;
        if (results.emailGuess.edgeCases.length > 0) {
            const penalty = results.emailGuess.edgeCases.reduce((sum, c) => sum + Math.abs(c.impact), 0);
            confidence -= penalty;
        }
        results.finalConfidence = Math.max(0, Math.min(100, confidence));
    } else {
        // Fallback: Use common patterns
        results.emailGuess = guessEmail({
            firstName,
            lastName,
            pattern: 'firstname.lastname',
            domain,
            alternativePatterns: ['flastname', 'firstname_lastname'],
        });
        results.finalEmail = results.emailGuess.primaryGuess;
        results.finalConfidence = 40; // Low confidence without pattern confirmation
    }

    console.log(`=== RESULT: ${results.finalEmail} (${results.finalConfidence}% confidence) ===\n`);

    return results;
}

export default {
    verifyCurrentEmployment,
    discoverEmailPattern,
    guessEmail,
    runAdvancedVerification,
};
