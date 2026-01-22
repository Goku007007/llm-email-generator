/**
 * EMAIL COMPOSER SERVICE - GPT-4o-Mini Implementation
 * 
 * Uses GPT-4o-mini to generate cold emails following the exact structure:
 * - Subject: quick question about [role] at [company]
 * - Casual, lowercase tone
 * - Specific reasons from resume + job description
 * - Under 150 words
 * - Direct, human-sounding
 */

import env from '../config/env.js';
import { formatPlainMobileEmail } from '../utils/emailWrapping.js';

const OPENAI_API_URL = 'https://api.openai.com/v1/chat/completions';

/**
 * Main email composition function
 * Now uses GPT-4o-mini with structured template
 */
export async function composeEmail({
    contactName,
    contactRole,
    contactEmail,
    company,
    targetRole,
    jobDescription,
    resumeText,
    senderName,
    senderEmail,
    senderLinkedIn,
    sequence = 1,
}) {
    if (!contactName || !company || !targetRole) {
        throw new Error('Contact name, company, and target role are required');
    }

    const firstName = contactName.split(' ')[0];

    // Handle follow-ups (keep existing logic)
    if (sequence > 1) {
        return composeFollowUp({
            contactName,
            company,
            targetRole,
            senderName: senderName || env.YOUR_NAME,
            sequence,
        });
    }

    // Use GPT-4o-mini for email generation
    if (!env.OPENAI_API_KEY) {
        throw new Error('OPENAI_API_KEY not configured. Please add your OpenAI API key to continue.');
    }

    return await composeWithGPT({
        candidateName: senderName || env.YOUR_NAME,
        candidateResume: resumeText,
        candidateLinkedIn: senderLinkedIn || env.YOUR_LINKEDIN,
        recipientName: firstName,
        recipientEmail: contactEmail,
        recipientRole: contactRole,
        jobRole: targetRole,
        company,
        jobDescription,
    });
}

/**
 * Compose email using GPT-4o-mini with improved structure
 */
async function composeWithGPT({
    candidateName,
    candidateResume,
    candidateLinkedIn,
    recipientName,
    recipientEmail,
    recipientRole,
    jobRole,
    company,
    jobDescription,
}) {
    // Send full resume text to OpenAI for better context
    const candidateRoleSummary = candidateResume
        ? candidateResume.replace(/\n/g, ' ')
        : 'a professional seeking new opportunities';

    // Build structured prompt with actual input values
    const userPrompt = `
Write a cold outreach email using this structure:

Subject:
quick question about [role] at [company]

Body:
Hi [first name],

I saw the [role] at [company] and it caught my eye because you are [what the company/team is building or solving  one specific technical focus or mission from the JD].

I'm [your current role] [with experience or have worked on in relevant technologies that is very core to the role that match the Job Description]. [One brief thing you've done that is relevant don't add any metrics, just the work and technologies and methods you used].

If you're the right person to chat with, I'd be grateful for a quick convo or happy to be directed elsewhere.

Thanks so much, 
[Gokul]
[linkedin - linkedin.com/in/gokul-nandakumar/]

FORMATTING REQUIREMENTS:
1. Write naturally flowing sentences - do NOT insert manual line breaks within sentences
2. Add blank lines between paragraphs for readability
3. Keep the tone casual and human

Now here are the inputs:

Candidate Name: ${candidateName}
Candidate Full Resume: ${candidateRoleSummary}
Recipient Name: ${recipientName}
${recipientEmail ? `Recipient Email: ${recipientEmail}` : ''}
Job Role Title: ${jobRole}
Company Name: ${company}
Full Job Description: ${jobDescription || 'No description provided'}
${candidateLinkedIn ? `Candidate LinkedIn or Portfolio: ${candidateLinkedIn}` : 'Candidate LinkedIn or Portfolio: Not provided'}

Use the inputs to fill in the structure. Output ONLY the final email with proper line breaks.
    `;

    const response = await fetch(OPENAI_API_URL, {
        method: 'POST',
        headers: {
            'Authorization': `Bearer ${env.OPENAI_API_KEY}`,
            'Content-Type': 'application/json'
        },
        body: JSON.stringify({
            model: 'gpt-4o-mini',
            temperature: 0.4,
            max_tokens: 350,
            messages: [
                {
                    role: 'system',
                    content: `
You are a cold outreach email generator. Your job is to create short, specific, human-sounding cold emails using resume inputs and job description inputs.

STRICT RULES FOR OUTPUT:

1) Write naturally flowing sentences without manual line breaks within paragraphs.
   
2) CRITICAL: Absolutely no dashes (the - character), asterisks, bullets, emojis, AI signatures, watermarks, or markdown formatting symbols anywhere in the email. Do not use the dash character - for any reason. Do not output -, *, •, or emoji characters.

3) ABSOLUTELY NO HYPHENS OR DASHES: Do not use the hyphen character "-" or the dash character "–" anywhere in the email body. This includes:
   - Do NOT use hyphens in compound words (write "AI powered" not "AI-powered")
   - Do NOT use dashes for emphasis or separation
   - Do NOT use em-dashes (—) or en-dashes (–)
   - Write out phrases naturally without any dash characters
   Example: Write "99.95% uptime" NOT "99.95%-uptime"
   Example: Write "real time analytics" NOT "real-time analytics"

4) The entire email body must remain under 140 words.
5) Insert one blank line between paragraphs.
6) The subject line must appear on a single line.
7) The signature must be exactly 2 lines. First line is name. Second line is either LinkedIn or portfolio.
8) Maintain a natural, polite, professional tone. No corporate buzzwords. No overly formal phrases.
9) Replace every placeholder from the user template with specific information from inputs. No bracketed text may remain.
10) Output only the final email. No commentary, no explanation.
11) CRITICAL: The email body must contain EXACTLY 3 paragraphs (no more, no less):
    - Paragraph 1: Why you are reaching out (your interest in the role + one specific reason)
    - Paragraph 2: Your current situation + why you are a good fit for the role
    - Paragraph 3: The CTA (if you're the right person...)
12) Do NOT add any sentences between these paragraphs. Do NOT add "I'd love to..." or similar transition sentences.

PRE-COMPOSITION ANALYSIS (REQUIRED):
Before writing anything, you MUST:
1. Read the ENTIRE job description from start to finish.
2. Identify the team/product name and what they are building.
3. Note the primary technologies and skills listed (not just keywords).
4. Understand the core problem the role is solving.
5. Only AFTER completing this analysis, proceed to compose the email.

EXTRACTION RULES:
Before writing the email, extract from the job description:
- The top 2 themes of the work.
- The top skills or technologies emphasized.
- The core mission or purpose of the role.
Use these extracted details to make the email more specific.

HUMAN SOUNDING RULES:
- Do not over explain.
- Mention exactly one reason you care about their product or mission.
- Use one resume achievement with a clear metric.
- Never invent fake achievements.
- Keep everything concise and readable.

Your final output must strictly follow the structure defined by the user.
                    `
                },
                {
                    role: 'user',
                    content: userPrompt
                }
            ]
        })
    });

    if (!response.ok) {
        const errorData = await response.json();
        throw new Error(`OpenAI API error: ${errorData.error?.message || response.statusText}`);
    }

    const data = await response.json();
    const emailContent = data.choices[0].message.content;

    // Parse subject and body
    let subject = `quick question about ${jobRole} at ${company}`;
    let body = emailContent;

    // Try to extract subject if GPT provided one
    const subjectMatch = emailContent.match(/subject:?\s*(.+)/i);
    if (subjectMatch) {
        subject = subjectMatch[1].trim();
        // Remove subject line from body
        body = emailContent.replace(/subject:?\s*.+\n*/i, '').trim();
    }

    // Clean up body text (remove "Body:" prefix if present)
    const cleanBody = body.replace(/^Body:\s*/i, '').trim();

    // Convert to mobile-responsive HTML
    const bodyHtml = formatPlainMobileEmail(cleanBody);

    return {
        subject,
        body: cleanBody,
        bodyHtml  // Mobile-optimized responsive HTML
    };
}

/**
 * Follow-up email composition (keep existing implementation)
 */
export function composeFollowUp({ contactName, company, targetRole, senderName, sequence }) {
    const firstName = contactName.split(' ')[0].toLowerCase();

    let body;
    if (sequence === 2) {
        // First follow-up (6 days after)
        body = `hi ${firstName},\n\njust wanted to follow up on my email about the ${targetRole} role at ${company}.\n\ni know inboxes get busy - if you're not the right person, i'd really appreciate being pointed in the right direction.\n\nthanks so much,\n${senderName}`;
    } else {
        // Second follow-up (12 days after)
        body = `hi ${firstName},\n\none last note about the ${targetRole} role - totally understand if the timing isn't right.\n\nhappy to stay in touch for future opportunities.\n\nthanks,\n${senderName}`;
    }

    return {
        subject: `re: quick question about ${targetRole} at ${company}`,
        body,
        bodyHtml: formatPlainMobileEmail(body)
    };
}

export const FOLLOW_UP_DAYS = {
    FIRST_FOLLOWUP: 6,
    SECOND_FOLLOWUP: 12,
    MAX_FOLLOWUPS: 2,
};
