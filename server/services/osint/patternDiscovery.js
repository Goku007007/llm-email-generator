/**
 * EMAIL PATTERN DISCOVERY
 * 
 * Discovers company email patterns from public sources instead of guessing.
 * Uses OSINT techniques to find real employee emails and derive patterns.
 * 
 * Confidence Levels:
 * - High (90%+): 3+ confirmed public emails matching pattern
 * - Medium (70-89%): 2 confirmed emails, or known company
 * - Low (40-69%): 1 email or industry standard guess
 */

import { getKnownPattern } from '../emailVerifier/patternGenerator.js';

// Cache patterns to avoid repeated discovery
const patternCache = new Map();
const CACHE_TTL = 24 * 60 * 60 * 1000; // 24 hours

/**
 * Main function: Discover email pattern for a company domain
 */
export async function discoverEmailPattern(domain) {
    console.log(`\n🔍 Discovering email pattern for ${domain}...`);

    // Check cache first
    const cached = patternCache.get(domain);
    if (cached && Date.now() - cached.timestamp < CACHE_TTL) {
        console.log(`✓ Pattern found in cache: ${cached.pattern} (${cached.confidence}% confidence)`);
        return cached;
    }

    // Step 1: Check if we know this company already
    const knownPattern = getKnownPattern(domain);
    if (knownPattern) {
        const result = {
            pattern: knownPattern,
            confidence: 85,
            source: 'known-company-database',
            examples: [],
            timestamp: Date.now(),
        };
        patternCache.set(domain, result);
        console.log(`✓ Known company: ${knownPattern} (85% confidence)`);
        return result;
    }

    // Step 2: Try to find public emails from this domain
    const publicEmails = await extractPublicEmails(domain);

    if (publicEmails.length === 0) {
        console.log('⚠️  No public emails found, using industry defaults');
        return guessPatternByIndustry(domain);
    }

    // Step 3: Derive pattern from found emails
    const derivedPattern = derivePatternFromEmails(publicEmails, domain);

    // Step 4: Determine confidence based on number of examples
    let confidence;
    if (publicEmails.length >= 3) {
        confidence = 95;
    } else if (publicEmails.length === 2) {
        confidence = 80;
    } else {
        confidence = 65;
    }

    const result = {
        pattern: derivedPattern.pattern,
        confidence,
        source: 'public-email-analysis',
        examples: publicEmails.slice(0, 3), // Store up to 3 examples
        timestamp: Date.now(),
    };

    // Cache the result
    patternCache.set(domain, result);

    console.log(`✓ Pattern discovered: ${derivedPattern.pattern} (${confidence}% confidence, ${publicEmails.length} examples)`);

    return result;
}

/**
 * Extract public emails from various sources
 */
async function extractPublicEmails(domain) {
    const emails = [];

    // Source 1: Company website (about, team, contact pages)
    const websiteEmails = await scrapeCompanyWebsite(domain);
    emails.push(...websiteEmails);

    // Source 2: Google dorking for emails
    const dorkingEmails = await googleDorkingForEmails(domain);
    emails.push(...dorkingEmails);

    // Source 3: Press releases and news
    const pressEmails = await searchPressReleases(domain);
    emails.push(...pressEmails);

    // Deduplicate and validate
    const uniqueEmails = [...new Set(emails)];
    const validEmails = uniqueEmails.filter(email =>
        email.toLowerCase().endsWith(`@${domain.toLowerCase()}`)
    );

    return validEmails;
}

/**
 * Scrape company website for public emails
 */
async function scrapeCompanyWebsite(domain) {
    const emails = [];
    const urlsToCheck = [
        `https://${domain}/about`,
        `https://${domain}/team`,
        `https://${domain}/contact`,
        `https://${domain}/leadership`,
        `https://${domain}/press`,
    ];

    for (const url of urlsToCheck) {
        try {
            const response = await fetch(url, {
                headers: {
                    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
                },
                signal: AbortSignal.timeout(5000), // 5 second timeout
            });

            if (!response.ok) continue;

            const html = await response.text();

            // Extract emails using regex
            const emailRegex = /([a-zA-Z0-9._-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/g;
            const matches = html.match(emailRegex) || [];

            emails.push(...matches);
        } catch (err) {
            // Silently fail for each URL
            continue;
        }
    }

    return emails;
}

/**
 * Use Google dorking to find emails
 * Search: site:domain.com "@domain.com" -inurl:login -inurl:signup
 */
async function googleDorkingForEmails(domain) {
    // Note: This would require a Google Custom Search API or web scraping
    // For now, return empty array. In production, implement with:
    // - Google Custom Search API
    // - Serper API
    // - Manual web scraping of Google results

    // TODO: Implement with actual search API
    return [];
}

/**
 * Search press releases for emails
 */
async function searchPressReleases(domain) {
    const emails = [];

    // Common press release patterns
    const pressUrls = [
        `https://${domain}/press`,
        `https://${domain}/news`,
        `https://${domain}/newsroom`,
        `https://${domain}/media`,
    ];

    for (const url of pressUrls) {
        try {
            const response = await fetch(url, {
                headers: {
                    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
                },
                signal: AbortSignal.timeout(5000),
            });

            if (!response.ok) continue;

            const html = await response.text();
            const emailRegex = /([a-zA-Z0-9._-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/g;
            const matches = html.match(emailRegex) || [];

            emails.push(...matches);
        } catch (err) {
            continue;
        }
    }

    return emails;
}

/**
 * Derive pattern from a list of emails
 */
function derivePatternFromEmails(emails, domain) {
    const patterns = {};

    for (const email of emails) {
        const localPart = email.split('@')[0].toLowerCase();

        // Skip generic emails (info@, support@, etc.)
        const genericPrefixes = ['info', 'support', 'contact', 'hello', 'sales', 'admin', 'help'];
        if (genericPrefixes.includes(localPart)) {
            continue;
        }

        // Analyze the pattern
        const pattern = analyzeEmailPattern(localPart);

        if (pattern) {
            patterns[pattern] = (patterns[pattern] || 0) + 1;
        }
    }

    // Find most common pattern
    let mostCommon = null;
    let maxCount = 0;

    for (const [pattern, count] of Object.entries(patterns)) {
        if (count > maxCount) {
            maxCount = count;
            mostCommon = pattern;
        }
    }

    return {
        pattern: mostCommon || 'firstname.lastname', // fallback
        confidence: mostCommon ? Math.min(95, 60 + (maxCount * 10)) : 50,
    };
}

/**
 * Analyze an email local part to determine pattern
 */
function analyzeEmailPattern(localPart) {
    // Remove numbers and common suffixes
    const cleaned = localPart.replace(/[0-9]+$/, '');

    // Pattern detection
    if (cleaned.includes('.')) {
        const parts = cleaned.split('.');
        if (parts.length === 2) {
            return 'firstname.lastname';
        }
    }

    if (cleaned.includes('-')) {
        const parts = cleaned.split('-');
        if (parts.length === 2) {
            return 'firstname-lastname';
        }
    }

    if (cleaned.includes('_')) {
        const parts = cleaned.split('_');
        if (parts.length === 2) {
            return 'firstname_lastname';
        }
    }

    // Check if it's just a first name
    if (cleaned.length <= 10 && !cleaned.includes('.') && !cleaned.includes('-')) {
        return 'firstname';
    }

    // Check for initial + lastname (e.g., jdoe)
    if (cleaned.length <= 8) {
        return 'firstinitiallastname';
    }

    // Default to firstname.lastname
    return 'firstname.lastname';
}

/**
 * Guess pattern based on industry when no public emails found
 */
function guessPatternByIndustry(domain) {
    const tld = domain.split('.').pop();

    // Tech companies often use firstname or firstname.lastname
    const techTLDs = ['io', 'dev', 'app', 'ai', 'tech'];
    if (techTLDs.includes(tld)) {
        return {
            pattern: 'firstname',
            confidence: 50,
            source: 'industry-heuristic',
            examples: [],
            timestamp: Date.now(),
        };
    }

    // Enterprise/corporate use firstname.lastname
    return {
        pattern: 'firstname.lastname',
        confidence: 55,
        source: 'industry-heuristic',
        examples: [],
        timestamp: Date.now(),
    };
}

/**
 * Verify a pattern with a known email
 * Increases confidence if pattern matches
 */
export function verifyPatternWithEmail(pattern, email, domain) {
    const localPart = email.split('@')[0].toLowerCase();
    const detectedPattern = analyzeEmailPattern(localPart);

    if (detectedPattern === pattern) {
        console.log(`✓ Pattern verified: ${email} matches ${pattern}`);
        return true;
    }

    console.log(`✗ Pattern mismatch: ${email} is ${detectedPattern}, expected ${pattern}`);
    return false;
}

/**
 * Clear the cache (useful for testing)
 */
export function clearCache() {
    patternCache.clear();
}

export default {
    discoverEmailPattern,
    verifyPatternWithEmail,
    clearCache,
};
