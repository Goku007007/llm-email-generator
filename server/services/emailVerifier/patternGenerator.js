/**
 * LAYER 4: SMART PATTERN GENERATION
 * 
 * Generates possible email patterns based on:
 * - First name and last name
 * - Company size (large companies use firstname.lastname)
 * - Industry patterns
 * - Statistical likelihood
 */

// Pattern templates with relative likelihood scores
const PATTERNS = [
    { template: '{f}.{l}', score: 100, name: 'firstname.lastname' },
    { template: '{f}{l}', score: 90, name: 'firstnamelastname' },
    { template: '{fi}{l}', score: 80, name: 'initiallastname' },
    { template: '{f}', score: 70, name: 'firstname' },
    { template: '{f}_{l}', score: 60, name: 'firstname_lastname' },
    { template: '{f}-{l}', score: 55, name: 'firstname-lastname' },
    { template: '{l}.{f}', score: 50, name: 'lastname.firstname' },
    { template: '{l}{f}', score: 45, name: 'lastnamefirstname' },
    { template: '{fi}.{l}', score: 40, name: 'initial.lastname' },
    { template: '{f}{li}', score: 35, name: 'firstnamelastinitial' },
    { template: '{l}', score: 30, name: 'lastname' },
    { template: '{l}{fi}', score: 25, name: 'lastnamefirstinitial' },
    { template: '{fi}{li}', score: 20, name: 'initials' },
    { template: '{f}.{li}', score: 15, name: 'firstname.lastinitial' },
];

// Company size pattern preferences
const SIZE_BOOSTS = {
    large: {
        'firstname.lastname': 50,
        'firstnamelastname': 30,
        'initiallastname': 20,
    },
    startup: {
        'firstname': 50,
        'firstname.lastname': 20,
    },
    medium: {
        'firstname.lastname': 30,
        'firstname': 20,
        'initiallastname': 15,
    },
};

// Industry pattern preferences
const INDUSTRY_BOOSTS = {
    tech: {
        'firstname': 20,
        'firstname.lastname': 10,
    },
    finance: {
        'firstname.lastname': 30,
        'initiallastname': 20,
    },
    consulting: {
        'firstname.lastname': 25,
        'initial.lastname': 15,
    },
    legal: {
        'initiallastname': 30,
        'firstname.lastname': 20,
    },
};

/**
 * Generate email patterns for a person
 * @param {string} firstName - First name
 * @param {string} lastName - Last name
 * @param {string} domain - Email domain
 * @param {Object} options - Additional context
 * @returns {Array} - Sorted list of email patterns with confidence
 */
export function generatePatterns(firstName, lastName, domain, options = {}) {
    const { companySize = 'medium', industry = 'tech' } = options;

    // Normalize names
    const f = firstName.toLowerCase().replace(/[^a-z]/g, '');
    const l = lastName.toLowerCase().replace(/[^a-z]/g, '');

    if (!f) {
        throw new Error('First name is required');
    }

    const fi = f[0]; // First initial
    const li = l ? l[0] : ''; // Last initial

    const patterns = [];

    for (const pattern of PATTERNS) {
        // Skip patterns that need last name if not provided
        if (!l && pattern.template.includes('{l}')) {
            continue;
        }

        // Generate the email
        const email = pattern.template
            .replace('{f}', f)
            .replace('{l}', l)
            .replace('{fi}', fi)
            .replace('{li}', li)
            + '@' + domain;

        // Calculate score with boosts
        let score = pattern.score;

        // Apply company size boost
        const sizeBoosts = SIZE_BOOSTS[companySize] || {};
        if (sizeBoosts[pattern.name]) {
            score += sizeBoosts[pattern.name];
        }

        // Apply industry boost
        const industryBoosts = INDUSTRY_BOOSTS[industry] || {};
        if (industryBoosts[pattern.name]) {
            score += industryBoosts[pattern.name];
        }

        patterns.push({
            email,
            pattern: pattern.name,
            score,
            template: pattern.template,
        });
    }

    // Sort by score (highest first)
    patterns.sort((a, b) => b.score - a.score);

    // Normalize scores to percentages
    const maxScore = patterns[0]?.score || 100;
    patterns.forEach(p => {
        p.likelihood = Math.round((p.score / maxScore) * 100);
    });

    return patterns;
}

/**
 * Rank patterns based on verification results
 */
export function rankPatterns(patterns, verificationResults) {
    // Update pattern scores based on SMTP results
    const ranked = patterns.map(pattern => {
        const result = verificationResults.find(r => r.email === pattern.email);

        if (!result) {
            return { ...pattern, status: 'not-checked' };
        }

        if (result.valid === true) {
            return { ...pattern, status: 'verified', finalScore: pattern.score + 200 };
        }

        if (result.valid === false) {
            return { ...pattern, status: 'invalid', finalScore: 0 };
        }

        // Unknown status (greylisting, timeout)
        return { ...pattern, status: 'unknown', finalScore: pattern.score };
    });

    // Sort by final score
    ranked.sort((a, b) => (b.finalScore || b.score) - (a.finalScore || a.score));

    return ranked;
}

/**
 * Get the most common pattern for known companies
 */
export function getKnownPattern(domain) {
    const knownPatterns = {
        'google.com': 'firstname.lastname',
        'meta.com': 'firstname.lastname',
        'amazon.com': 'firstnamelastname',
        'microsoft.com': 'firstname.lastname',
        'apple.com': 'firstname.lastname',
        'stripe.com': 'firstname',
        'shopify.com': 'firstname.lastname',
        'netflix.com': 'firstname.lastname',
        'uber.com': 'firstname.lastname',
        'airbnb.com': 'firstname.lastname',
        'linkedin.com': 'firstname.lastname',
        'twitter.com': 'firstname',
        'x.com': 'firstname',
        'snap.com': 'firstname',
        'salesforce.com': 'firstname.lastname',
        'oracle.com': 'firstname.lastname',
        'ibm.com': 'initiallastname',
        'cisco.com': 'firstnamelastname',
        'intel.com': 'firstname.lastname',
        'nvidia.com': 'firstname.lastname',
        'amd.com': 'firstname.lastname',
        'adobe.com': 'firstname.lastname',
        'vmware.com': 'firstname.lastname',
        'github.com': 'firstname',
        'gitlab.com': 'firstname.lastname',
        'atlassian.com': 'firstname.lastname',
        'twilio.com': 'firstname.lastname',
        'datadog.com': 'firstname.lastname',
        'snowflake.com': 'firstname.lastname',
        'databricks.com': 'firstname.lastname',
        'openai.com': 'firstname',
        'anthropic.com': 'firstname',
        'figma.com': 'firstname',
        'notion.so': 'firstname',
        'vercel.com': 'firstname',
        'supabase.com': 'firstname',
    };

    return knownPatterns[domain.toLowerCase()] || null;
}

export default { generatePatterns, rankPatterns, getKnownPattern };
