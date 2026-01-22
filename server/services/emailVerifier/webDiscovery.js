/**
 * LAYER 6: WEB DISCOVERY
 * 
 * Discovers emails from public web sources:
 * - Company website pages (about, team, contact)
 * - Press releases and PDFs
 * - Common patterns from public mentions
 */

// Email regex pattern
const EMAIL_REGEX = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;

/**
 * Discover emails from web sources
 * @param {Object} params - Discovery parameters
 * @returns {Object} - Discovery results
 */
export async function discoverFromWeb({ firstName, lastName, domain, company }) {
    const foundEmails = [];
    const sources = [];

    try {
        // Method 1: Try to fetch company website pages
        const companyWebsite = `https://${domain}`;
        const pagesToCheck = [
            '/',
            '/about',
            '/about-us',
            '/team',
            '/our-team',
            '/leadership',
            '/contact',
            '/contact-us',
            '/people',
        ];

        for (const page of pagesToCheck) {
            try {
                const url = `${companyWebsite}${page}`;
                const emails = await scrapeEmailsFromUrl(url, firstName, lastName, domain);

                if (emails.length > 0) {
                    foundEmails.push(...emails);
                    sources.push({ url, emailsFound: emails.length });
                }
            } catch (err) {
                // Page doesn't exist or can't be fetched, continue
            }
        }

        // Method 2: Pattern matching from known sources
        const f = firstName.toLowerCase();
        const l = lastName.toLowerCase();

        // Generate highly likely patterns based on web discovery
        const inferredPatterns = inferPatternsFromDiscovery(foundEmails, f, l, domain);

        // Remove duplicates
        const uniqueEmails = [...new Set([
            ...foundEmails.map(e => e.email),
            ...inferredPatterns,
        ])];

        return {
            success: true,
            foundEmails: uniqueEmails.map(email => ({
                email,
                source: getSource(email, sources),
                confidence: calculateConfidence(email, f, l),
            })),
            sources,
            pagesChecked: pagesToCheck.length,
        };

    } catch (err) {
        return {
            success: false,
            error: err.message,
            foundEmails: [],
            sources: [],
        };
    }
}

/**
 * Scrape emails from a URL that match the target person
 */
async function scrapeEmailsFromUrl(url, firstName, lastName, domain) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 10000);

    try {
        const response = await fetch(url, {
            signal: controller.signal,
            headers: {
                'User-Agent': 'Mozilla/5.0 (compatible; EmailVerifier/1.0)',
                'Accept': 'text/html,application/xhtml+xml',
            },
        });

        clearTimeout(timeoutId);

        if (!response.ok) {
            throw new Error(`HTTP ${response.status}`);
        }

        const html = await response.text();

        // Find all emails in the page
        const allEmails = html.match(EMAIL_REGEX) || [];

        // Filter for emails from the target domain
        const domainEmails = allEmails.filter(email =>
            email.toLowerCase().endsWith('@' + domain.toLowerCase())
        );

        // Filter for emails that might belong to the target person
        const f = firstName.toLowerCase();
        const l = lastName.toLowerCase();

        const relevantEmails = domainEmails.filter(email => {
            const localPart = email.split('@')[0].toLowerCase();
            return (
                localPart.includes(f) ||
                localPart.includes(l) ||
                localPart.includes(f[0] + l) ||
                localPart.includes(f + l[0])
            );
        });

        // Also return any domain emails found (for pattern learning)
        return relevantEmails.map(email => ({
            email: email.toLowerCase(),
            matchedPerson: true,
        }));

    } catch (err) {
        clearTimeout(timeoutId);
        throw err;
    }
}

/**
 * Infer patterns from discovered emails
 */
function inferPatternsFromDiscovery(discoveredEmails, firstName, lastName, domain) {
    if (discoveredEmails.length === 0) {
        return [];
    }

    const patterns = [];
    const f = firstName.toLowerCase();
    const l = lastName.toLowerCase();

    // Analyze discovered emails to detect company pattern
    for (const found of discoveredEmails) {
        const localPart = found.email.split('@')[0];

        // If we found an exact match, we're done
        if (localPart === `${f}.${l}` || localPart === `${f}${l}` || localPart === `${f[0]}${l}`) {
            patterns.push(found.email);
            continue;
        }

        // Try to detect the pattern used
        const patternType = detectPattern(localPart);
        if (patternType) {
            // Generate the target email using the same pattern
            const targetEmail = applyPattern(patternType, f, l, domain);
            if (targetEmail) {
                patterns.push(targetEmail);
            }
        }
    }

    return patterns;
}

/**
 * Detect the pattern used in an email local part
 */
function detectPattern(localPart) {
    // Common patterns to detect
    if (localPart.includes('.')) {
        const parts = localPart.split('.');
        if (parts.length === 2) {
            if (parts[0].length > 1) {
                return 'firstname.lastname';
            } else if (parts[0].length === 1) {
                return 'initial.lastname';
            }
        }
    } else if (localPart.includes('_')) {
        return 'firstname_lastname';
    } else if (localPart.includes('-')) {
        return 'firstname-lastname';
    }

    // No separator - could be firstnamelastname or initiallastname
    return null;
}

/**
 * Apply a pattern to generate an email
 */
function applyPattern(pattern, firstName, lastName, domain) {
    const f = firstName.toLowerCase();
    const l = lastName.toLowerCase();

    const patterns = {
        'firstname.lastname': `${f}.${l}@${domain}`,
        'initial.lastname': `${f[0]}.${l}@${domain}`,
        'firstname_lastname': `${f}_${l}@${domain}`,
        'firstname-lastname': `${f}-${l}@${domain}`,
        'firstnamelastname': `${f}${l}@${domain}`,
        'initiallastname': `${f[0]}${l}@${domain}`,
    };

    return patterns[pattern] || null;
}

/**
 * Get the source for a discovered email
 */
function getSource(email, sources) {
    for (const source of sources) {
        if (source.emailsFound > 0) {
            return source.url;
        }
    }
    return 'pattern-inference';
}

/**
 * Calculate confidence score for discovered email
 */
function calculateConfidence(email, firstName, lastName) {
    const localPart = email.split('@')[0].toLowerCase();
    const f = firstName.toLowerCase();
    const l = lastName.toLowerCase();

    // Exact match patterns get highest confidence
    if (localPart === `${f}.${l}`) return 95;
    if (localPart === `${f}${l}`) return 90;
    if (localPart === `${f[0]}${l}`) return 85;
    if (localPart === `${f}`) return 80;
    if (localPart === `${f[0]}.${l}`) return 85;
    if (localPart.includes(f) && localPart.includes(l)) return 75;
    if (localPart.includes(f) || localPart.includes(l)) return 60;

    return 50;
}

export default { discoverFromWeb };
