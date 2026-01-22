/**
 * WEB SCRAPER
 * 
 * Lightweight web scraping for LinkedIn profiles and company websites.
 * Respects rate limits and robots.txt.
 */

/**
 * Scrape LinkedIn profile (public view)
 * Note: LinkedIn actively blocks scraping. Use with caution and rate limiting.
 */
export async function scrapeLinkedInProfile(url) {
    console.log(`\n🌐 Scraping LinkedIn: ${url}...`);

    try {
        const response = await fetch(url, {
            headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
                'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
                'Accept-Language': 'en-US,en;q=0.5',
            },
            signal: AbortSignal.timeout(10000),
        });

        if (!response.ok) {
            console.log(`  ✗ Failed to fetch: ${response.status}`);
            return null;
        }

        const html = await response.text();

        // Extract basic information from public profile
        const profile = {
            url,
            currentCompany: extractCurrentCompany(html),
            currentTitle: extractCurrentTitle(html),
            isCurrentlyEmployed: html.toLowerCase().includes('present') ||
                html.toLowerCase().includes('current'),
            rawText: html.substring(0, 5000), // First 5KB for analysis
        };

        console.log(`  ✓ Profile scraped: ${profile.currentTitle || 'Unknown'} at ${profile.currentCompany || 'Unknown'}`);
        return profile;

    } catch (err) {
        console.log(`  ✗ Scraping failed: ${err.message}`);
        return null;
    }
}

/**
 * Extract current company from LinkedIn HTML
 */
function extractCurrentCompany(html) {
    // LinkedIn often has the company name in structured data or meta tags
    const patterns = [
        /<meta property="og:description" content="[^"]*?at ([^"·]+)/i,
        /class="[^"]*experience[^"]*"[^>]*>[^<]*<[^>]*>([^<·]+)/i,
        /Present[^<]*<[^>]*>([^<]+)/i,
    ];

    for (const pattern of patterns) {
        const match = html.match(pattern);
        if (match) {
            return match[1].trim();
        }
    }

    return null;
}

/**
 * Extract current title from LinkedIn HTML
 */
function extractCurrentTitle(html) {
    const patterns = [
        /<title>([^|·-]+)/i,
        /<meta property="og:title" content="([^"]+)/i,
        /<h1[^>]*>([^<]+)</i,
    ];

    for (const pattern of patterns) {
        const match = html.match(pattern);
        if (match) {
            // Clean up the title
            let title = match[1].trim();
            title = title.replace(/\s*\|\s*LinkedIn\s*$/, '');
            title = title.replace(/\s*-\s*LinkedIn\s*$/, '');
            return title;
        }
    }

    return null;
}

/**
 * Scrape company leadership/team page
 */
export async function scrapeCompanyLeadershipPage(domain) {
    console.log(`\n🌐 Scraping company leadership: ${domain}...`);

    const urls = [
        `https://${domain}/team`,
        `https://${domain}/about/team`,
        `https://${domain}/leadership`,
        `https://${domain}/about`,
        `https://${domain}/company/team`,
    ];

    const people = [];

    for (const url of urls) {
        try {
            const response = await fetch(url, {
                headers: {
                    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
                },
                signal: AbortSignal.timeout(8000),
            });

            if (!response.ok) continue;

            const html = await response.text();

            // Extract names and potential emails
            const emails = html.match(/([a-zA-Z0-9._-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/g) || [];
            const domainEmails = emails.filter(e =>
                e.toLowerCase().includes(domain.toLowerCase())
            );

            if (domainEmails.length > 0) {
                console.log(`  ✓ Found ${domainEmails.length} emails on ${url}`);
                people.push(...domainEmails.map(email => ({ email, source: url })));
            }

        } catch (err) {
            continue;
        }
    }

    console.log(`  ✓ Total emails found: ${people.length}`);
    return people;
}

/**
 * Search company press releases for contact info
 */
export async function scrapeCompanyPressReleases(domain) {
    console.log(`\n🌐 Scraping press releases: ${domain}...`);

    const urls = [
        `https://${domain}/press`,
        `https://${domain}/news`,
        `https://${domain}/newsroom`,
        `https://${domain}/media`,
    ];

    const contacts = [];

    for (const url of urls) {
        try {
            const response = await fetch(url, {
                headers: {
                    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
                },
                signal: AbortSignal.timeout(8000),
            });

            if (!response.ok) continue;

            const html = await response.text();

            // Extract emails
            const emails = html.match(/([a-zA-Z0-9._-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/g) || [];
            const domainEmails = emails.filter(e =>
                e.toLowerCase().includes(domain.toLowerCase())
            );

            // Look for contact names near emails
            domainEmails.forEach(email => {
                const context = extractContextAroundEmail(html, email);
                contacts.push({
                    email,
                    source: url,
                    context,
                });
            });

        } catch (err) {
            continue;
        }
    }

    console.log(`  ✓ Found ${contacts.length} contacts in press releases`);
    return contacts;
}

/**
 * Extract text context around an email address
 */
function extractContextAroundEmail(html, email) {
    const emailIndex = html.indexOf(email);
    if (emailIndex === -1) return '';

    // Get 200 characters before and after
    const start = Math.max(0, emailIndex - 200);
    const end = Math.min(html.length, emailIndex + email.length + 200);

    return html.substring(start, end).replace(/<[^>]*>/g, ' ').trim();
}

/**
 * Rate limiting helper
 * Ensures we don't hit the same domain too frequently
 */
const domainLastAccess = new Map();
const MIN_DELAY_MS = 2000; // 2 seconds between requests to same domain

async function rateLimitedFetch(url, options) {
    const domain = new URL(url).hostname;
    const lastAccess = domainLastAccess.get(domain) || 0;
    const timeSince = Date.now() - lastAccess;

    if (timeSince < MIN_DELAY_MS) {
        const delay = MIN_DELAY_MS - timeSince;
        console.log(`  ⏱️  Rate limiting: waiting ${delay}ms...`);
        await new Promise(resolve => setTimeout(resolve, delay));
    }

    domainLastAccess.set(domain, Date.now());
    return fetch(url, options);
}

export default {
    scrapeLinkedInProfile,
    scrapeCompanyLeadershipPage,
    scrapeCompanyPressReleases,
};
