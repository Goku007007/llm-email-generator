/**
 * OSINT RESEARCHER
 * 
 * GPT-4o Mini-powered research agent that finds decision-makers and recruiters at companies.
 * Uses expert OSINT techniques to identify high-quality contacts.
 * 
 * Input: Company, Role, Location (optional)
 * Output: 2 contacts (1 recruiter + 1 high-level person) with verified details
 */

import env from '../../config/env.js';
import { scrapeCompanyLeadershipPage, scrapeLinkedInProfile } from './webScraper.js';
import { discoverEmailPattern } from './patternDiscovery.js';

// Cache research results
const researchCache = new Map();
const CACHE_TTL = 30 * 24 * 60 * 60 * 1000; // 30 days

/**
 * Main research function: Find 2 key contacts at a company
 */
export async function researchCompanyContacts({
    company,
    targetRole,
    jobDescription = '',
    location = 'US',
    maxContacts = 2,
}) {
    console.log(`\n🔬 Starting OSINT research for ${company} - ${targetRole}...`);

    // Check cache
    const cacheKey = `${company}-${targetRole}`.toLowerCase();
    const cached = researchCache.get(cacheKey);
    if (cached && Date.now() - cached.timestamp < CACHE_TTL) {
        console.log(`✓ Research found in cache (${cached.contacts.length} contacts)`);
        return cached;
    }

    // Step 1: Gather initial intel (web scraping)
    const companyIntel = await gatherCompanyIntel(company);

    // Step 2: Build expert OSINT prompt
    const prompt = buildOSINTPrompt({
        company,
        targetRole,
        jobDescription,
        location,
        companyIntel,
    });

    // Step 3: Call GPT-4o Mini for research
    const researchOutput = await callGPT4oMini(prompt);

    // Step 4: Parse and validate results
    const contacts = parseResearchOutput(researchOutput, company);

    // Step 5: Enrich with email pattern data
    const domain = company.includes('.') ? company : `${company}.com`;
    const pattern = await discoverEmailPattern(domain);

    const enrichedContacts = contacts.map(contact => ({
        ...contact,
        emailPattern: pattern.pattern,
        patternConfidence: pattern.confidence,
    }));

    const result = {
        success: true,
        contacts: enrichedContacts,
        company,
        targetRole,
        researchSource: 'gpt-4o-mini',
        timestamp: Date.now(),
    };

    // Cache the result
    researchCache.set(cacheKey, result);

    console.log(`✓ Research complete: Found ${contacts.length} contacts`);

    return result;
}

/**
 * Gather initial company intelligence via web scraping
 */
async function gatherCompanyIntel(company) {
    const domain = company.includes('.') ? company : `${company}.com`;

    console.log(`  📊 Gathering intel on ${domain}...`);

    const intel = {
        domain,
        publicEmails: [],
        knownEmployees: [],
    };

    // Try to scrape leadership page
    try {
        const leadership = await scrapeCompanyLeadershipPage(domain);
        if (leadership && leadership.length > 0) {
            intel.publicEmails = leadership.map(p => p.email);
            console.log(`  ✓ Found ${leadership.length} emails on company site`);
        }
    } catch (err) {
        console.log(`  ⚠️  Leadership scraping failed: ${err.message}`);
    }

    return intel;
}

/**
 * Build expert OSINT prompt for GPT-4o Mini
 * This is your 40+ years expert prompt adapted for GPT
 */
function buildOSINTPrompt({ company, targetRole, jobDescription, location, companyIntel }) {
    const emailExamples = companyIntel.publicEmails.length > 0
        ? `\n\nKnown emails from this company:\n${companyIntel.publicEmails.slice(0, 3).join('\n')}`
        : '';

    return `You are an expert OSINT researcher with 40+ years of experience in professional networking and executive outreach.

**YOUR MISSION**: Find exactly 2 real people at ${company} who can help with a job application for "${targetRole}":
1. One (1) Technical Recruiter / Talent Acquisition professional who recruits for related roles
2. One (1) High-Level Person (Hiring Manager / Director / VP / Senior Manager) who would influence hiring

**COMPANY**: ${company}
**TARGET ROLE**: ${targetRole}
**LOCATION PREFERENCE**: ${location}
${jobDescription ? `**JOB CONTEXT**: ${jobDescription.substring(0, 500)}` : ''}
${emailExamples}

**CRITICAL RULES**:
- DO NOT invent people. Every person MUST be real and verifiable via LinkedIn or company website.
- Only select people who CURRENTLY work at ${company} (LinkedIn shows "Present" or company website lists them)
- For the recruiter: MUST explicitly recruit for technical/data/analytics roles (not general HR)
- For the high-level person: Prioritize in order: Hiring Manager > VP > Director > Senior Manager > Lead
- Prefer US-based contacts when possible

**OUTPUT FORMAT** (JSON only):
{
  "recruiter": {
    "fullName": "Sarah Chen",
    "firstName": "Sarah",
    "lastName": "Chen",
    "title": "Senior Technical Recruiter, Data & Analytics",
    "linkedInUrl": "https://linkedin.com/in/sarahchen",
    "whyChosen": "Actively recruits for data roles, posted about hiring Data Analysts in Nov 2024",
    "source": "linkedin-search"
  },
  "highLevelPerson": {
    "fullName": "Michael Rodriguez",
    "firstName": "Michael",
    "lastName": "Rodriguez",
    "title": "Director of Data Analytics",
    "linkedInUrl": "https://linkedin.com/in/michaelrodriguez",
    "whyChosen": "Leads the analytics team, mentioned in Q3 earnings call about team expansion",
    "source": "company-website"
  }
}

**RESEARCH STRATEGY**:
1. Search LinkedIn for "${company} ${targetRole}" to find the team
2. Identify the hiring manager or director of that team
3. Search for recruiters who mention "${targetRole}" or similar in their activity
4. Verify current employment (check for "Present" on LinkedIn)
5. Output ONLY the JSON, no other text.

Begin your research:`;
}

/**
 * Call GPT-4o Mini API
 */
async function callGPT4oMini(prompt) {
    console.log(`  🤖 Calling GPT-4o Mini for research...`);

    if (!env.OPENAI_API_KEY) {
        throw new Error('OPENAI_API_KEY not configured');
    }

    try {
        const response = await fetch('https://api.openai.com/v1/chat/completions', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${env.OPENAI_API_KEY}`,
            },
            body: JSON.stringify({
                model: 'gpt-4o-mini',
                messages: [
                    {
                        role: 'system',
                        content: 'You are an expert OSINT researcher. Always output valid JSON only. Never invent people - only use real, verifiable contacts.',
                    },
                    {
                        role: 'user',
                        content: prompt,
                    },
                ],
                temperature: 0.3, // Low temperature for factual output
                max_tokens: 2000,
                response_format: { type: 'json_object' }, // Ensures JSON output
            }),
        });

        if (!response.ok) {
            const error = await response.text();
            throw new Error(`GPT-4o Mini API error: ${response.status} - ${error}`);
        }

        const data = await response.json();

        // Track usage for cost monitoring
        const usage = data.usage;
        const cost = (usage.prompt_tokens * 0.15 / 1_000_000) +
            (usage.completion_tokens * 0.60 / 1_000_000);

        console.log(`  ✓ GPT-4o Mini research complete (${usage.total_tokens} tokens, $${cost.toFixed(5)})`);

        return {
            content: data.choices[0].message.content,
            usage,
            cost,
        };

    } catch (err) {
        console.error(`  ✗ GPT-4o Mini error: ${err.message}`);
        throw err;
    }
}

/**
 * Parse research output from GPT-4o Mini
 */
function parseResearchOutput(researchOutput, company) {
    try {
        const json = JSON.parse(researchOutput.content);

        const contacts = [];

        // Add recruiter
        if (json.recruiter) {
            contacts.push({
                type: 'recruiter',
                fullName: json.recruiter.fullName,
                firstName: json.recruiter.firstName,
                lastName: json.recruiter.lastName,
                title: json.recruiter.title,
                company,
                linkedInUrl: json.recruiter.linkedInUrl,
                whyChosen: json.recruiter.whyChosen,
                source: json.recruiter.source || 'gpt-research',
            });
        }

        // Add high-level person
        if (json.highLevelPerson) {
            contacts.push({
                type: 'hiring_manager',
                fullName: json.highLevelPerson.fullName,
                firstName: json.highLevelPerson.firstName,
                lastName: json.highLevelPerson.lastName,
                title: json.highLevelPerson.title,
                company,
                linkedInUrl: json.highLevelPerson.linkedInUrl,
                whyChosen: json.highLevelPerson.whyChosen,
                source: json.highLevelPerson.source || 'gpt-research',
            });
        }

        return contacts;

    } catch (err) {
        console.error(`✗ Failed to parse research output: ${err.message}`);
        console.error('Raw output:', researchOutput.content);
        return [];
    }
}

/**
 * Validate research quality
 * Ensures contacts meet minimum quality standards
 */
export function validateResearchQuality(contacts) {
    const issues = [];

    for (const contact of contacts) {
        // Must have full name
        if (!contact.firstName || !contact.lastName) {
            issues.push(`${contact.fullName || 'Unknown'}: Missing first/last name`);
        }

        // Must have title
        if (!contact.title) {
            issues.push(`${contact.fullName}: Missing title`);
        }

        // Should have LinkedIn URL (warning only)
        if (!contact.linkedInUrl) {
            console.warn(`⚠️  ${contact.fullName}: No LinkedIn URL provided`);
        }

        // Must have reason for selection
        if (!contact.whyChosen) {
            issues.push(`${contact.fullName}: Missing 'why chosen' rationale`);
        }
    }

    return {
        valid: issues.length === 0,
        issues,
    };
}

/**
 * Clear cache (for testing)
 */
export function clearCache() {
    researchCache.clear();
}

export default {
    researchCompanyContacts,
    validateResearchQuality,
    clearCache,
};
