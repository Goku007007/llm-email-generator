/**
 * LAYER 1: DOMAIN RESOLUTION
 * 
 * Resolves a company name to its email domain.
 * Methods:
 * 1. Direct domain if provided
 * 2. LinkedIn company URL parsing
 * 3. Common domain patterns (company.com, company.io, etc.)
 * 4. DNS verification
 */

import dns from 'dns';
import { promisify } from 'util';

const resolveDns = promisify(dns.resolve);

// Common domain TLDs to try
const COMMON_TLDS = ['.com', '.io', '.co', '.ai', '.org', '.net', '.dev'];

// Company name to domain mapping for common companies
const KNOWN_DOMAINS = {
    'google': 'google.com',
    'alphabet': 'google.com',
    'meta': 'meta.com',
    'facebook': 'meta.com',
    'amazon': 'amazon.com',
    'aws': 'amazon.com',
    'microsoft': 'microsoft.com',
    'apple': 'apple.com',
    'netflix': 'netflix.com',
    'spotify': 'spotify.com',
    'uber': 'uber.com',
    'lyft': 'lyft.com',
    'airbnb': 'airbnb.com',
    'stripe': 'stripe.com',
    'shopify': 'shopify.com',
    'salesforce': 'salesforce.com',
    'twitter': 'x.com',
    'x': 'x.com',
    'linkedin': 'linkedin.com',
    'snap': 'snap.com',
    'snapchat': 'snap.com',
    'tiktok': 'tiktok.com',
    'bytedance': 'bytedance.com',
    'nvidia': 'nvidia.com',
    'intel': 'intel.com',
    'amd': 'amd.com',
    'oracle': 'oracle.com',
    'ibm': 'ibm.com',
    'cisco': 'cisco.com',
    'vmware': 'vmware.com',
    'dell': 'dell.com',
    'hp': 'hp.com',
    'adobe': 'adobe.com',
    'atlassian': 'atlassian.com',
    'slack': 'slack.com',
    'zoom': 'zoom.us',
    'dropbox': 'dropbox.com',
    'github': 'github.com',
    'gitlab': 'gitlab.com',
    'twilio': 'twilio.com',
    'datadog': 'datadoghq.com',
    'snowflake': 'snowflake.com',
    'databricks': 'databricks.com',
    'palantir': 'palantir.com',
    'coinbase': 'coinbase.com',
    'robinhood': 'robinhood.com',
    'square': 'squareup.com',
    'block': 'block.xyz',
    'plaid': 'plaid.com',
    'instacart': 'instacart.com',
    'doordash': 'doordash.com',
    'grubhub': 'grubhub.com',
    'reddit': 'reddit.com',
    'discord': 'discord.com',
    'pinterest': 'pinterest.com',
    'yelp': 'yelp.com',
    'zillow': 'zillow.com',
    'redfin': 'redfin.com',
    'opendoor': 'opendoor.com',
    'figma': 'figma.com',
    'canva': 'canva.com',
    'notion': 'notion.so',
    'airtable': 'airtable.com',
    'monday': 'monday.com',
    'asana': 'asana.com',
    'trello': 'trello.com',
    'jira': 'atlassian.com',
    'confluence': 'atlassian.com',
    'rippling': 'rippling.com',
    'gusto': 'gusto.com',
    'deel': 'deel.com',
    'remote': 'remote.com',
    'openai': 'openai.com',
    'anthropic': 'anthropic.com',
    'huggingface': 'huggingface.co',
    'cohere': 'cohere.com',
    'stability': 'stability.ai',
    'midjourney': 'midjourney.com',
    'vercel': 'vercel.com',
    'netlify': 'netlify.com',
    'supabase': 'supabase.com',
    'planetscale': 'planetscale.com',
    'mongodb': 'mongodb.com',
    'elastic': 'elastic.co',
    'confluent': 'confluent.io',
    'hashicorp': 'hashicorp.com',
    'docker': 'docker.com',
    'kubernetes': 'kubernetes.io',
};

// Company size indicators (for pattern prioritization)
const LARGE_COMPANIES = new Set([
    'google', 'meta', 'amazon', 'microsoft', 'apple', 'netflix',
    'uber', 'airbnb', 'stripe', 'salesforce', 'oracle', 'ibm',
    'cisco', 'intel', 'nvidia', 'adobe', 'vmware',
]);

/**
 * Resolve company name/URL to email domain
 */
export async function resolveDomain(companyInput, linkedInUrl) {
    let domain = null;
    let companySize = 'unknown';
    let industry = 'unknown';

    // Normalize input
    const company = companyInput.toLowerCase().trim();

    // Method 1: Check if input is already a domain
    if (company.includes('.') && !company.includes(' ')) {
        domain = cleanDomain(company);
        if (await verifyDomain(domain)) {
            return { domain, companySize, industry };
        }
    }

    // Method 2: Check known domains mapping
    const companyKey = company.replace(/[^a-z0-9]/g, '');
    if (KNOWN_DOMAINS[companyKey]) {
        domain = KNOWN_DOMAINS[companyKey];
        companySize = LARGE_COMPANIES.has(companyKey) ? 'large' : 'medium';
        return { domain, companySize, industry: 'tech' };
    }

    // Method 3: Extract from LinkedIn URL
    if (linkedInUrl) {
        const linkedInDomain = extractDomainFromLinkedIn(linkedInUrl);
        if (linkedInDomain && await verifyDomain(linkedInDomain)) {
            return { domain: linkedInDomain, companySize, industry };
        }
    }

    // Method 4: Try common TLDs
    const cleanCompany = company
        .replace(/[^a-z0-9]/g, '') // Remove special chars
        .replace(/inc$|llc$|corp$|ltd$|limited$/i, ''); // Remove suffixes

    for (const tld of COMMON_TLDS) {
        const testDomain = cleanCompany + tld;
        if (await verifyDomain(testDomain)) {
            domain = testDomain;
            break;
        }
    }

    // Method 5: Try with hyphens for multi-word companies
    if (!domain && company.includes(' ')) {
        const hyphenated = company.split(' ').join('-');
        for (const tld of COMMON_TLDS.slice(0, 3)) { // Only try top 3
            const testDomain = hyphenated.replace(/[^a-z0-9-]/g, '') + tld;
            if (await verifyDomain(testDomain)) {
                domain = testDomain;
                break;
            }
        }
    }

    return { domain, companySize, industry };
}

/**
 * Clean and normalize a domain
 */
function cleanDomain(input) {
    return input
        .toLowerCase()
        .replace(/^https?:\/\//, '')
        .replace(/^www\./, '')
        .replace(/\/.*$/, '')
        .trim();
}

/**
 * Extract company domain from LinkedIn URL
 */
function extractDomainFromLinkedIn(url) {
    // LinkedIn company URLs: linkedin.com/company/companyname
    const match = url.match(/linkedin\.com\/company\/([^\/\?]+)/i);
    if (match) {
        const companySlug = match[1].toLowerCase();
        // Check known domains
        if (KNOWN_DOMAINS[companySlug]) {
            return KNOWN_DOMAINS[companySlug];
        }
        // Try as domain
        return companySlug + '.com';
    }
    return null;
}

/**
 * Verify domain exists via DNS
 */
async function verifyDomain(domain) {
    try {
        // Try to resolve A records
        await resolveDns(domain, 'A');
        return true;
    } catch (err) {
        try {
            // Fallback to any records
            await resolveDns(domain, 'ANY');
            return true;
        } catch {
            return false;
        }
    }
}

export default { resolveDomain };
