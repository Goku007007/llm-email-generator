/**
 * TEST: Manual Outreach with Specific Contact
 * 
 * Tests OSINT prompt with known contact details:
 * - Nick Roman, Recruiting at MrBeast
 * - Applying for: Full Stack Engineer
 * 
 * This shows what the system/user prompt looks like with real variables.
 */

import { findPeopleOSINT } from '../server/services/osintPeopleFinder.js';

console.log('🧪 Testing OSINT with Specific Contact: Nick Roman\n');
console.log('='.repeat(80));

// Manual Outreach Data
const MANUAL_DATA = {
    // Known contact
    contactName: 'Nick Roman',
    contactRole: 'Recruiting at MrBeast',
    company: 'MrBeast',

    // Role applying for
    targetRole: 'Full Stack Engineer',

    // Optional
    jobDescription: 'Building scalable applications for millions of users',
};

console.log('\n📋 Test Data (from Manual Outreach):');
console.log(JSON.stringify(MANUAL_DATA, null, 2));
console.log('\n' + '='.repeat(80));

// For Manual Outreach, we already KNOW who to contact
// We just need to verify their email
// But let's show what the OSINT prompt would look like if we used it

async function showPromptStructure() {
    console.log('\n📝 OSINT PROMPT STRUCTURE:\n');
    console.log('─'.repeat(80));

    // This is what gets sent to GPT
    const systemPrompt = `You are "Find People and Email", an expert OSINT researcher.

CORE MISSION:
- Find REAL people who currently work at the company
- Return recruiter + hiring manager for the target role
- NEVER use placeholder names like "John Doe" or "Jane Smith"

[...full system prompt continues...]`;

    const userMessage = `Find one recruiter and one hiring manager for ${MANUAL_DATA.targetRole} roles at ${MANUAL_DATA.company}.

Additional context about the role:
${MANUAL_DATA.jobDescription}`;

    console.log('1️⃣ SYSTEM PROMPT (defines behavior):');
    console.log(systemPrompt);
    console.log('\n' + '─'.repeat(80));

    console.log('\n2️⃣ USER MESSAGE (with variables filled in):');
    console.log(userMessage);
    console.log('\n' + '─'.repeat(80));

    console.log('\n3️⃣ COMBINED (what GPT receives):');
    console.log(`
[System Message]
${systemPrompt}

[User Message]  
${userMessage}
    `.trim());

    console.log('\n' + '='.repeat(80));
}

async function runActualOSINT() {
    console.log('\n🚀 Running ACTUAL OSINT Search...\n');

    const result = await findPeopleOSINT({
        companyName: MANUAL_DATA.company,
        targetRole: MANUAL_DATA.targetRole,
        location: null,
        jobDescription: MANUAL_DATA.jobDescription,
    });

    console.log('\n' + '='.repeat(80));
    console.log('\n📊 OSINT RESULTS:\n');
    console.log(JSON.stringify(result, null, 2));

    console.log('\n' + '='.repeat(80));

    if (result.success && result.people.length > 0) {
        console.log('\n✅ PEOPLE FOUND:\n');

        result.people.forEach((person, i) => {
            console.log(`${i + 1}. ${person.full_name}`);
            console.log(`   Title: ${person.job_title}`);
            console.log(`   Type: ${person.is_recruiter ? 'Recruiter' : 'Hiring Manager'}`);
            console.log(`   Email: ${person.work_email || 'N/A'}`);
            console.log(`   Confidence: ${person.email_confidence}`);

            // Check if this matches Nick Roman
            if (person.full_name.toLowerCase().includes('nick roman')) {
                console.log(`   🎯 MATCH: This is our known contact!`);
            }
            console.log('');
        });
    } else {
        console.log('\n❌ No people found or error occurred');
        if (result.error) {
            console.log(`   Error: ${result.error}`);
        }
    }

    console.log('='.repeat(80));

    // Save results
    const fs = await import('fs/promises');
    await fs.writeFile(
        'test-manual-osint-results.json',
        JSON.stringify(result, null, 2)
    );
    console.log('\n💾 Results saved to: test-manual-osint-results.json\n');
}

async function main() {
    try {
        // First show the prompt structure
        await showPromptStructure();

        // Then run the actual OSINT
        await runActualOSINT();

        console.log('\n✅ Test completed!\n');

    } catch (error) {
        console.error('\n💥 Test failed:', error);
        process.exit(1);
    }
}

main();
