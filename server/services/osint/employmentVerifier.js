/**
 * EMPLOYMENT VERIFICATION
 * 
 * Verifies that a person currently works at a company before finding their email.
 * Uses multiple public sources to confirm employment status.
 * 
 * Confidence Levels:
 * - Confirmed (95%+): LinkedIn shows "Present" + company website listing
 * - Likely (70-94%): LinkedIn "Present" OR company website
 * - Uncertain (<70%): No recent signals, may have left company
 */

// Cache employment verification results
const verificationCache = new Map();
const CACHE_TTL = 7 * 24 * 60 * 60 * 1000; // 7 days

/**
 * Main function: Verify employment
 */
export async function verifyEmployment({
    firstName,
    lastName,
    company,
    linkedInUrl,
    role,
}) {
    console.log(`\n🔍 Verifying employment: ${firstName} ${lastName} at ${company}...`);

    // Check cache
    const cacheKey = `${firstName}-${lastName}-${company}`.toLowerCase();
    const cached = verificationCache.get(cacheKey);
    if (cached && Date.now() - cached.timestamp < CACHE_TTL) {
        console.log(`✓ Employment found in cache: ${cached.verified ? 'VERIFIED' : 'UNCERTAIN'}`);
        return cached;
    }

    const signals = [];

    // Signal 1: LinkedIn profile
    if (linkedInUrl) {
        const linkedInSignal = await checkLinkedInCurrent(linkedInUrl, company);
        signals.push(linkedInSignal);
    }

    // Signal 2: Company website (team/leadership page)
    const websiteSignal = await checkCompanyWebsite(firstName, lastName, company);
    signals.push(websiteSignal);

    // Signal 3: Recent activity (news, blog posts, conferences)
    const activitySignal = await checkRecentActivity(firstName, lastName, company);
    signals.push(activitySignal);

    // Calculate confidence based on signals
    const positiveSignals = signals.filter(s => s.verified).length;
    const totalSignals = signals.filter(s => s.checked).length;

    let verified = false;
    let confidence = 0;

    if (positiveSignals >= 2) {
        verified = true;
        confidence = 95;
    } else if (positiveSignals === 1) {
        verified = true;
        confidence = 75;
    } else if (totalSignals > 0) {
        verified = false;
        confidence = 30; // Checked but couldn't confirm
    } else {
        verified = null; // Unable to check
        confidence = 50; // Neutral
    }

    const result = {
        verified,
        confidence,
        signals: signals.filter(s => s.checked),
        timestamp: Date.now(),
    };

    // Cache the result
    verificationCache.set(cacheKey, result);

    console.log(`${verified ? '✓' : '⚠️'} Employment ${verified ? 'VERIFIED' : 'UNCERTAIN'} (${confidence}% confidence, ${positiveSignals}/${totalSignals} signals)`);

    return result;
}

/**
 * Check if LinkedIn profile shows current employment
 */
async function checkLinkedInCurrent(linkedInUrl, company) {
    console.log(`  Checking LinkedIn: ${linkedInUrl}...`);

    try {
        // Fetch LinkedIn public profile
        const response = await fetch(linkedInUrl, {
            headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
            },
            signal: AbortSignal.timeout(10000),
        });

        if (!response.ok) {
            return { source: 'linkedin', checked: false, verified: false };
        }

        const html = await response.text();

        // Look for company name in current position
        const companyLower = company.toLowerCase();
        const htmlLower = html.toLowerCase();

        // Check if company name appears with "Present" or current status
        const hasCompany = htmlLower.includes(companyLower);
        const hasPresent = htmlLower.includes('present') ||
            htmlLower.includes('current') ||
            htmlLower.includes('now');

        // Look for specific patterns that indicate current employment
        const currentPatterns = [
            `${companyLower}.*?present`,
            `${companyLower}.*?current`,
            `present.*?${companyLower}`,
        ];

        const isCurrentlyEmployed = currentPatterns.some(pattern => {
            const regex = new RegExp(pattern, 'is');
            return regex.test(html);
        });

        if (isCurrentlyEmployed || (hasCompany && hasPresent)) {
            console.log(`  ✓ LinkedIn shows current employment`);
            return {
                source: 'linkedin',
                checked: true,
                verified: true,
                detail: 'Profile shows current employment',
            };
        }

        if (hasCompany) {
            console.log(`  ⚠️  LinkedIn shows ${company} but unclear if current`);
            return {
                source: 'linkedin',
                checked: true,
                verified: false,
                detail: 'Company mentioned but not confirmed as current',
            };
        }

        console.log(`  ✗ LinkedIn does not show current employment at ${company}`);
        return {
            source: 'linkedin',
            checked: true,
            verified: false,
            detail: 'No current employment found',
        };

    } catch (err) {
        console.log(`  ✗ LinkedIn check failed: ${err.message}`);
        return { source: 'linkedin', checked: false, verified: false };
    }
}

/**
 * Check company website for person listing
 */
async function checkCompanyWebsite(firstName, lastName, company) {
    console.log(`  Checking company website for ${firstName} ${lastName}...`);

    const domain = company.includes('.') ? company : `${company}.com`;
    const fullName = `${firstName} ${lastName}`.toLowerCase();

    const pagesToCheck = [
        `https://${domain}/team`,
        `https://${domain}/about`,
        `https://${domain}/about/team`,
        `https://${domain}/leadership`,
        `https://${domain}/company/team`,
        `https://${domain}/our-team`,
    ];

    for (const url of pagesToCheck) {
        try {
            const response = await fetch(url, {
                headers: {
                    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
                },
                signal: AbortSignal.timeout(5000),
            });

            if (!response.ok) continue;

            const html = await response.text();
            const htmlLower = html.toLowerCase();

            // Check for full name
            if (htmlLower.includes(fullName)) {
                console.log(`  ✓ Found on company website: ${url}`);
                return {
                    source: 'company-website',
                    checked: true,
                    verified: true,
                    detail: `Listed on ${url}`,
                };
            }

            // Check for last name (less confident)
            if (htmlLower.includes(lastName.toLowerCase())) {
                console.log(`  ⚠️  Last name found on ${url} (not confirmed)`);
                // Continue checking other pages
            }

        } catch (err) {
            continue;
        }
    }

    console.log(`  ✗ Not found on company website`);
    return { source: 'company-website', checked: true, verified: false };
}

/**
 * Check for recent activity (news, blogs, conferences)
 */
async function checkRecentActivity(firstName, lastName, company) {
    console.log(`  Checking recent activity...`);

    // This would ideally use:
    // - Google News API
    // - Company blog search
    // - Conference/event listings
    // - Press releases

    // For now, return not checked
    // TODO: Implement with search API or web scraping

    return { source: 'recent-activity', checked: false, verified: false };
}

/**
 * Quick check - just returns true/false without details
 */
export async function quickVerifyEmployment(firstName, lastName, company, linkedInUrl) {
    const result = await verifyEmployment({
        firstName,
        lastName,
        company,
        linkedInUrl,
    });

    return result.verified === true && result.confidence >= 70;
}

/**
 * Clear cache (useful for testing)
 */
export function clearCache() {
    verificationCache.clear();
}

export default {
    verifyEmployment,
    quickVerifyEmployment,
    clearCache,
};
