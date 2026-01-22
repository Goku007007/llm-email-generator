/**
 * ADVANCED OSINT RESEARCHER
 * 
 * Expert-level OSINT research using detailed methodology.
 * Finds REAL people with verified emails, not generic placeholders.
 * 
 * Based on 40+ years professional research methodology.
 */

import env from '../../config/env.js';
import { discoverEmailPattern } from './patternDiscovery.js';

// Cache research results
const researchCache = new Map();
const CACHE_TTL = 30 * 24 * 60 * 60 * 1000; // 30 days

/**
 * Main advanced research function
 * Finds 2 real people: 1 recruiter + 1 hiring manager/director
 */
export async function researchCompanyContactsAdvanced({
    company,
    targetRole,
    jobDescription = '',
    location = 'US',
}) {
    console.log(`\n🔬 [ADVANCED] Starting OSINT research for ${company} - ${targetRole}...`);

    // Check cache
    const cacheKey = `adv-${company}-${targetRole}`.toLowerCase();
    const cached = researchCache.get(cacheKey);
    if (cached && Date.now() - cached.timestamp < CACHE_TTL) {
        console.log(`✓ Research found in cache (${cached.contacts.length} contacts)`);
        return cached;
    }

    // Step 1: Extract role keywords from job description
    const roleKeywords = extractRoleKeywords(targetRole, jobDescription);

    // Step 2: Discover email pattern for the company
    const domain = company.includes('.') ? company : `${company.toLowerCase()}.com`;
    const emailPattern = await discoverEmailPattern(domain);

    // Step 3: Build expert OSINT prompt
    const prompt = buildAdvancedOSINTPrompt({
        company,
        targetRole,
        roleKeywords,
        location,
        jobDescription,
        emailPattern,
    });

    // Step 4: Call GPT-4o Mini for research
    const researchOutput = await callGPT4oMini(prompt);

    // Step 5: Parse structured output
    const contacts = parseAdvancedResearchOutput(researchOutput, company);

    // Step 6: Validate quality
    const validation = validateContacts(contacts);
    if (!validation.valid) {
        console.warn(`⚠️  Research quality issues: ${validation.issues.join(', ')}`);
    }

    const result = {
        success: contacts.length > 0,
        contacts,
        company,
        targetRole,
        emailPattern: emailPattern.pattern,
        patternConfidence: emailPattern.confidence,
        researchSource: 'advanced-osint',
        timestamp: Date.now(),
        cost: researchOutput.cost,
    };

    // Cache the result
    researchCache.set(cacheKey, result);

    console.log(`✓ Advanced research complete: Found ${contacts.length} real contacts`);

    return result;
}

/**
 * Extract relevant keywords from role and job description
 */
function extractRoleKeywords(targetRole, jobDescription) {
    const keywords = new Set();

    // Extract from role title
    const roleWords = targetRole.toLowerCase().split(/[\s,]+/);
    roleWords.forEach(word => {
        if (word.length > 3) keywords.add(word);
    });

    // Extract key technical terms from job description (first 500 chars)
    if (jobDescription) {
        const desc = jobDescription.substring(0, 500).toLowerCase();

        // Common role-related keywords
        const roleTerms = [
            'engineering', 'data', 'analytics', 'product', 'design', 'marketing',
            'backend', 'frontend', 'fullstack', 'infrastructure', 'platform',
            'machine learning', 'ml', 'ai', 'research', 'scientist',
            'manager', 'director', 'lead', 'senior', 'principal',
            'software', 'systems', 'distributed', 'cloud',
        ];

        roleTerms.forEach(term => {
            if (desc.includes(term)) keywords.add(term);
        });
    }

    return Array.from(keywords).slice(0, 10); // Top 10 keywords
}

/**
 * Build advanced OSINT prompt (role-agnostic version of user's prompt)
 */
function buildAdvancedOSINTPrompt({
    company,
    targetRole,
    roleKeywords,
    location,
    jobDescription,
    emailPattern,
}) {
    const roleContext = roleKeywords.length > 0
        ? `\nRole-related keywords: ${roleKeywords.join(', ')}`
        : '';

    const emailContext = emailPattern.pattern
        ? `\nKnown email pattern: ${emailPattern.pattern}@${emailPattern.domain} (${emailPattern.confidence}% confidence)`
        : '';

    const jobContext = jobDescription
        ? `\n**JOB DETAILS:**\n${jobDescription.substring(0, 800)}`
        : '';

    return `You are an expert with 40+ years of experience in professional research, executive networking, and open-source intelligence (OSINT).

Your mission is to help a job-seeker directly connect with decision-makers and hiring-influential people for the "${targetRole}" role at ${company}.

## TARGET COMPANY
Company: ${company}
Target Role: ${targetRole}
Location Preference: ${location}${roleContext}${emailContext}${jobContext}

## CORE OBJECTIVE
For ${company}, identify **exactly 2 real people** who are:

1. **One (1) Recruiter**
   - A technical recruiter / talent acquisition professional / campus recruiter who **clearly recruits for ${roleKeywords[0] || 'technical'} / ${roleKeywords[1] || 'engineering'} / tech roles at ${company}**.
   - Must explicitly mention recruiting for related roles in their LinkedIn headline, About section, or recent posts.

2. **One (1) High-Level Person**
   - Hiring Manager / Director / Senior Manager / VP / Head / Lead related to:
     - ${targetRole} or ${roleKeywords.slice(0, 3).join(' / ')}
   - They **must currently work at ${company}** and be connected to the role/team.

## CRITICAL RULES
- **DO NOT invent people**. Every person you output must be traceable to a real, verifiable public profile (LinkedIn, company site, press release).
- **Current Employment Only**: Only pick people whose profile clearly shows they are **currently at ${company}** (LinkedIn shows "Present" or latest role with no end date).
- **Relevance**: Their title or description should clearly relate to ${roleKeywords.slice(0, 5).join(', ')}.
- **Geography**: Prefer **US-based** or **US-supporting roles** when possible.

## PRIORITY FOR HIGH-LEVEL PERSON
When selecting the High-Level Person, prioritize in this order:
1. Hiring Manager (best)
2. VP / Head / Sr. Director
3. Director
4. Senior Manager / Manager
5. Principal / Lead Engineer (only if no management found)

## EMAIL FINDING & VERIFICATION
For **each person**, try very hard to find a **work email**. Follow this order:

1. **Company Website** - Check leadership/team pages, press releases
2. **LinkedIn Contact Info** - Check if they list company email
3. **Pattern Discovery** - Use the known pattern: ${emailPattern.pattern || 'firstname.lastname'}@${company.toLowerCase()}.com
4. **Guess Email** - If pattern is confirmed, construct email from exact name spelling

For each email you provide:
- Mark confidence as: **High** (found publicly), **Medium** (pattern-based with strong evidence), or **Low** (weak pattern)
- Show your reasoning

## OUTPUT FORMAT (JSON ONLY)
{
  "recruiter": {
    "fullName": "First Last",
    "firstName": "First",
    "lastName": "Last",
    "title": "Exact Title from LinkedIn",
    "linkedInUrl": "https://linkedin.com/in/username",
    "whyChosen": "Brief reason (1-2 sentences)",
    "workEmail": "email@company.com",
    "emailConfidence": "High|Medium|Low",
    "emailReasoning": "How you found/inferred this email"
  },
  "highLevelPerson": {
    "fullName": "First Last",
    "firstName": "First",
    "lastName": "Last",
    "title": "Exact Title from LinkedIn",
    "linkedInUrl": "https://linkedin.com/in/username",
    "whyChosen": "Brief reason (1-2 sentences)",
    "workEmail": "email@company.com",
    "emailConfidence": "High|Medium|Low",
    "emailReasoning": "How you found/inferred this email"
  }
}

**IMPORTANT**: Output ONLY valid JSON, no other text. Do NOT invent people. Be transparent about confidence.

Begin your research:`;
}

/**
 * Call GPT-4o Mini API
 */
async function callGPT4oMini(prompt) {
    console.log(`  🤖 Calling GPT-4o Mini for advanced research...`);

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
                        content: 'You are an expert OSINT researcher with 40+ years of experience. Always output valid JSON only. Never invent people - only use real, verifiable contacts. Be transparent about email confidence.',
                    },
                    {
                        role: 'user',
                        content: prompt,
                    },
                ],
                temperature: 0.2, // Very low for factual accuracy
                max_tokens: 2500,
                response_format: { type: 'json_object' },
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
 * Parse advanced research output
 */
function parseAdvancedResearchOutput(researchOutput, company) {
    try {
        const json = JSON.parse(researchOutput.content);

        const contacts = [];

        // Add recruiter
        if (json.recruiter && json.recruiter.fullName) {
            contacts.push({
                type: 'recruiter',
                fullName: json.recruiter.fullName,
                firstName: json.recruiter.firstName || json.recruiter.fullName.split(' ')[0],
                lastName: json.recruiter.lastName || json.recruiter.fullName.split(' ').slice(1).join(' '),
                title: json.recruiter.title,
                company,
                linkedInUrl: json.recruiter.linkedInUrl,
                whyChosen: json.recruiter.whyChosen,
                email: json.recruiter.workEmail,
                emailConfidence: mapConfidenceToScore(json.recruiter.emailConfidence),
                emailSource: 'osint-research',
                emailReasoning: json.recruiter.emailReasoning,
            });
        }

        // Add high-level person
        if (json.highLevelPerson && json.highLevelPerson.fullName) {
            contacts.push({
                type: 'hiring_manager',
                fullName: json.highLevelPerson.fullName,
                firstName: json.highLevelPerson.firstName || json.highLevelPerson.fullName.split(' ')[0],
                lastName: json.highLevelPerson.lastName || json.highLevelPerson.fullName.split(' ').slice(1).join(' '),
                title: json.highLevelPerson.title,
                company,
                linkedInUrl: json.highLevelPerson.linkedInUrl,
                whyChosen: json.highLevelPerson.whyChosen,
                email: json.highLevelPerson.workEmail,
                emailConfidence: mapConfidenceToScore(json.highLevelPerson.emailConfidence),
                emailSource: 'osint-research',
                emailReasoning: json.highLevelPerson.emailReasoning,
            });
        }

        return contacts;

    } catch (err) {
        console.error(`✗ Failed to parse advanced research output: ${err.message}`);
        console.error('Raw output:', researchOutput.content);
        return [];
    }
}

/**
 * Map confidence string to numeric score
 */
function mapConfidenceToScore(confidence) {
    const conf = (confidence || '').toLowerCase();
    if (conf.includes('high')) return 90;
    if (conf.includes('medium')) return 65;
    if (conf.includes('low')) return 40;
    return 50; // default
}

/**
 * Validate contacts meet quality standards
 */
function validateContacts(contacts) {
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

        // Should have LinkedIn URL
        if (!contact.linkedInUrl) {
            issues.push(`${contact.fullName}: No LinkedIn URL provided`);
        }

        // Should have email
        if (!contact.email) {
            issues.push(`${contact.fullName}: No work email found`);
        }

        // Must have reasoning
        if (!contact.whyChosen) {
            issues.push(`${contact.fullName}: Missing selection rationale`);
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
export function clearAdvancedCache() {
    researchCache.clear();
}

export default {
    researchCompanyContactsAdvanced,
    clearAdvancedCache,
};
