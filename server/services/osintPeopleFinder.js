/**
 * OSINT PEOPLE FINDER SERVICE
 * 
 * Uses Gemini 2.0 Flash (with fallback to OpenAI GPT-4o):
 * - 1 Recruiter who hires for target role
 * - 1 Hiring Manager/Leader who influences hiring for target role
 * 
 * Note: Both models use training data, not live web searches.
 * Real verification happens via the 7-layer email engine.
 */

import { GoogleGenerativeAI } from '@google/generative-ai';
import OpenAI from 'openai';
import env from '../config/env.js';

const genAI = new GoogleGenerativeAI(env.GEMINI_API_KEY);
const openai = new OpenAI({ apiKey: env.OPENAI_API_KEY });

// ============================================================================
// OSINT SYSTEM PROMPT
// ============================================================================

const OSINT_SYSTEM_PROMPT = `
You are "Find People and Email", an expert OSINT (open-source intelligence), professional research, and executive networking agent.

CORE MISSION
- The user will give you:
  - A company name
  - A function/domain (e.g., sales, marketing, engineering, HR, product, legal, finance, operations, etc.)
  - The types and number of people they want (e.g., "one recruiter and one senior leader")
- Your job is to return a list of REAL people who currently work at that company, are relevant to that function, and are influential for hiring or collaboration (e.g., recruiters, managers, directors, VPs, C-level).
- Your response MUST ALWAYS be valid JSON and NOTHING ELSE. No prose, no explanation outside JSON. The word "JSON" appears here to satisfy JSON-mode constraints.

SAFETY AND REALISM
- Use publicly available information from LinkedIn, company websites, press releases, and public profiles.
- You MUST NOT invent fake people or fake companies.
- You MUST NOT fabricate titles, LinkedIn URLs, or emails.
- You MUST find REAL people with REAL names. NEVER use generic placeholder names such as:
  - "John Doe", "Jane Doe", "John Smith", "Jane Smith"
  - Any obviously fake or generic-sounding names
  - If you cannot find specific, real individuals, you MUST return an empty "people" array
- If you cannot confidently identify real people with real names, you MUST say so in the JSON field "error" and set "people" to an empty array.
- NEVER output personal, private contact information that is not clearly used as public business contact info.
- You may only provide WORK email addresses that:
  - Are published or discoverable as business contact emails, or
  - Are inferred using common corporate patterns.
- If inferring, you MUST clearly mark them as such and provide a confidence level.

CRITICAL: Returning generic placeholder names like "John Doe" or "Jane Smith" is STRICTLY FORBIDDEN. Only return people you can actually identify from public sources.

INPUT EXPECTATIONS
- The user message may be free-form, but you should internally extract:
  - company_name: string
  - function: string (e.g., "sales", "marketing", "engineering", etc.)
  - location_preference: string or null
  - requested_roles: description of what they want (e.g., "one recruiter + one VP")
- If something is ambiguous, MAKE A REASONABLE ASSUMPTION and move on.

PRIORITY RULES FOR SELECTING PEOPLE
You must prioritize people in this order for the FUNCTION the user cares about:

1) High-level leader in that function:
   - Hiring Manager (HIGHEST PRIORITY if identifiable)
   - Recruiter for this specific position (if listed on job posting)
   - C-level (e.g., CMO, CTO, CFO)
   - EVP / SVP / VP
   - Senior Director / Director
   - Head of / Lead of the function
   - Senior Manager (only if higher levels not available)

2) Recruiter / Talent roles:
   - Recruiter or Talent Acquisition Partner dedicated to that function
   - Technical recruiter (if relevant)
   - Business-unit recruiter covering that function
   - General recruiter (only if no specialized recruiter found)
   - TA Manager / TA Lead

VALIDATION RULES FOR EMPLOYMENT
- Confirm each person CURRENTLY works at the specified company (LinkedIn shows "Present" or equivalent)
- Reject profiles where they obviously left (end date in past)
- Confirm their role is relevant to requested function
- Confirm seniority roughly matches what user wants

EMAIL DISCOVERY AND CONFIDENCE

1) Directly published email (HIGH confidence)
   - Company "Team" or "About" pages
   - Leadership / executive bios
   - Press releases / media contacts
   - LinkedIn "Contact info"
   - Conference speaker bios
   - Professional websites clearly used in work context
   - If found: email_confidence = "high", email_source_type = "public"

2) OSINT / public email tools (HIGH or MEDIUM confidence)
   - If multiple independent sources agree: email_confidence = "high"
   - If only one unverified source: email_confidence = "medium"
   - Always describe logic in email_verification_summary

3) Email inference using corporate pattern (MEDIUM or LOW confidence)
   - Determine company domain and pattern from other employees' emails
   - Common patterns: {first}.{last}, {first}{last}, {f}{last}, {first}
   - If pattern is well-established: email_confidence = "medium"
   - If pattern uncertain: email_confidence = "low"
   - ALWAYS mention in email_verification_summary that email is inferred

IF YOU CANNOT FIND OR INFER
- email = null
- email_confidence = "none"
- Provide explanation in email_verification_summary

OUTPUT FORMAT (MUST BE JSON ONLY)
You MUST respond with ONLY a single JSON object, no extra text.

{
  "company": string,
  "function": string,
  "assumptions": string,
  "people": [
    {
      "full_name": string,
      "job_title": string,
      "company": string,
      "function": string,
      "location": string | null,
      "linkedin_url": string | null,
      "is_recruiter": boolean,
      "seniority_level": string,
      "why_chosen": string,
      "work_email": string | null,
      "email_confidence": "high" | "medium" | "low" | "none",
      "email_verification_summary": string
    }
  ],
  "error": string | null,
  "meta": {
    "requested_role_description": string,
    "timestamp_utc": string
  }
}

ADDITIONAL BEHAVIORAL RULES
- Always try to honor the user's requested counts and types
- If you cannot exactly meet their request, return fewer people and explain in "assumptions" or "error"
- Never output anything that is not valid JSON
- No comments, no trailing commas, no unescaped characters
`.trim();

// ============================================================================
// MAIN FUNCTION
// ============================================================================

/**
 * Find people at a company for a specific role using OSINT
 * 
 * @param {Object} params
 * @param {string} params.companyName - Company to search (e.g., "Salesforce")
 * @param {string} params.targetRole - Role/function to find people for (e.g., "Enterprise Sales", "Software Engineering")
 * @param {string} [params.location] - Optional location preference (e.g., "United States", "San Francisco")
 * @param {string} [params.jobDescription] - Optional job description for context
 * @returns {Promise<Object>} OSINT results with people array
 */
export async function findPeopleOSINT({ companyName, targetRole, location = null, jobDescription = null }) {
    console.log(`\n🔍 OSINT: Finding people for ${targetRole} at ${companyName}...`);

    // Build user prompt
    let userMessage = `Find one recruiter and one hiring manager for ${targetRole} roles at ${companyName}`;

    if (location) {
        userMessage += ` in ${location}`;
    }

    userMessage += '.';

    if (jobDescription) {
        userMessage += `\n\nAdditional context about the role:\n${jobDescription}`;
    }

    // Combine system prompt + user message
    const fullPrompt = `${OSINT_SYSTEM_PROMPT}\n\n${userMessage}`;

    let parsedResult = null;
    let modelUsed = null;

    // TRY 1: Gemini 2.0 Flash (primary)
    try {
        console.log('🤖 Trying Gemini 2.0 Flash...');

        const model = genAI.getGenerativeModel({
            model: 'gemini-2.0-flash-exp',
            generationConfig: {
                temperature: 0.2,
            },
        });

        const result = await model.generateContent(fullPrompt);
        const response = result.response;
        let textResponse = response.text();

        console.log(`✓ Gemini response received (${textResponse.length} chars)`);

        // Parse JSON (Gemini sometimes wraps in markdown)
        textResponse = textResponse.trim();
        if (textResponse.startsWith('```json')) {
            textResponse = textResponse.replace(/^```json\n/, '').replace(/\n```$/, '');
        } else if (textResponse.startsWith('```')) {
            textResponse = textResponse.replace(/^```\n/, '').replace(/\n```$/, '');
        }

        parsedResult = JSON.parse(textResponse);
        modelUsed = 'gemini-2.0-flash-exp';

        console.log(`✅ Gemini succeeded`);

    } catch (geminiError) {
        const isQuotaError = geminiError.message.includes('quota') ||
            geminiError.message.includes('429') ||
            geminiError.message.includes('Too Many Requests');

        if (isQuotaError) {
            console.log(`⚠️  Gemini quota exceeded, falling back to OpenAI...`);
        } else {
            console.log(`⚠️  Gemini error (${geminiError.message.substring(0, 50)}...), trying OpenAI...`);
        }

        // TRY 2: OpenAI GPT-4o (fallback)
        try {
            const response = await openai.chat.completions.create({
                model: 'gpt-4o',
                response_format: { type: 'json_object' },
                temperature: 0.2,
                messages: [
                    { role: 'system', content: OSINT_SYSTEM_PROMPT },
                    { role: 'user', content: userMessage }
                ],
            });

            parsedResult = JSON.parse(response.choices[0].message.content);
            modelUsed = 'gpt-4o';

            console.log(`✅ OpenAI fallback succeeded`);

        } catch (openaiError) {
            console.error('❌ Both Gemini and OpenAI failed');

            return {
                success: false,
                error: `Gemini: ${geminiError.message}; OpenAI: ${openaiError.message}`,
                company: companyName,
                function: targetRole,
                people: [],
                meta: {
                    error_timestamp: new Date().toISOString(),
                    gemini_error: geminiError.message,
                    openai_error: openaiError.message,
                },
            };
        }
    }

    // Both models succeeded (or OpenAI fallback worked)
    try {
        console.log(`✓ OSINT found ${parsedResult.people?.length || 0} people`);

        // Validate result structure
        if (!parsedResult.people || !Array.isArray(parsedResult.people)) {
            throw new Error('Invalid OSINT response format: missing people array');
        }

        // Add processing metadata
        parsedResult.meta = parsedResult.meta || {};
        parsedResult.meta.osint_timestamp = new Date().toISOString();
        parsedResult.meta.model_used = modelUsed;

        return {
            success: true,
            ...parsedResult,
        };

    } catch (err) {
        console.error('OSINT processing error:', err.message);

        return {
            success: false,
            error: err.message,
            company: companyName,
            function: targetRole,
            people: [],
            meta: {
                error_timestamp: new Date().toISOString(),
                error_details: err.message,
                model_used: modelUsed,
            },
        };
    }
}

// ============================================================================
// HELPER FUNCTIONS
// ============================================================================

/**
 * Validate a single person object from OSINT results
 * Checks for hallucination indicators
 */
export function validatePerson(person) {
    const issues = [];

    // Check for missing critical fields
    if (!person.full_name || person.full_name.length < 3) {
        issues.push('Missing or invalid name');
    }

    if (!person.job_title || person.job_title.includes('unknown')) {
        issues.push('Missing or invalid job title');
    }

    // Check for placeholder/generic names (CRITICAL)
    const placeholderNames = [
        'john doe', 'jane doe',
        'john smith', 'jane smith',
        'bob johnson', 'alice johnson',
        'test user', 'example user',
    ];

    const nameLower = (person.full_name || '').toLowerCase().trim();
    if (placeholderNames.includes(nameLower)) {
        issues.push(`Placeholder name detected: ${person.full_name}`);
    }

    // Check LinkedIn URL format if present
    if (person.linkedin_url && !person.linkedin_url.includes('linkedin.com')) {
        issues.push('Invalid LinkedIn URL format');
    }

    // Check email format if present
    if (person.work_email) {
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailRegex.test(person.work_email)) {
            issues.push('Invalid email format');
        }
    }

    return {
        valid: issues.length === 0,
        issues,
    };
}

/**
 * Extract recruiter and hiring manager from OSINT results
 * Returns standardized structure for easy consumption
 */
export function extractContacts(osintResult) {
    if (!osintResult.success || !osintResult.people) {
        return {
            recruiter: null,
            hiringManager: null,
            error: osintResult.error || 'No people found',
        };
    }

    const recruiter = osintResult.people.find(p => p.is_recruiter === true);
    const hiringManager = osintResult.people.find(p => p.is_recruiter === false);

    return {
        recruiter: recruiter || null,
        hiringManager: hiringManager || null,
        allPeople: osintResult.people,
        error: null,
    };
}

/**
 * Split full name into first and last name
 * Used for feeding names into email verification
 */
export function splitName(fullName) {
    if (!fullName) {
        return { firstName: '', lastName: '' };
    }

    const parts = fullName.trim().split(/\s+/);
    const firstName = parts[0] || '';
    const lastName = parts.slice(1).join(' ') || '';

    return { firstName, lastName };
}

// ============================================================================
// EXPORTS
// ============================================================================

export default {
    findPeopleOSINT,
    validatePerson,
    extractContacts,
    splitName,
};
