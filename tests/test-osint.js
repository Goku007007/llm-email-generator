/**
 * OSINT PEOPLE FINDER - STANDALONE TEST
 * 
 * This script tests the OSINT service to see what GPT-4o returns
 * without touching any other parts of your application.
 * 
 * Usage:
 *   node test-osint.js
 */

import { findPeopleOSINT, validatePerson, extractContacts } from '../server/services/osintPeopleFinder.js';

console.log('🧪 Testing OSINT People Finder Service\n');
console.log('='.repeat(80));

// Test configuration - EDIT THESE VALUES
const TEST_CONFIG = {
    companyName: 'Salesforce',
    targetRole: 'Enterprise Sales',
    location: 'United States',
    jobDescription: 'Looking for experienced Account Executives who can sell to Fortune 500 companies'
};

console.log('\n📋 Test Configuration:');
console.log(JSON.stringify(TEST_CONFIG, null, 2));
console.log('\n' + '='.repeat(80));

async function runTest() {
    try {
        console.log('\n🔍 Calling OSINT Service...\n');

        const result = await findPeopleOSINT(TEST_CONFIG);

        console.log('✅ OSINT Service Response:\n');
        console.log(JSON.stringify(result, null, 2));

        console.log('\n' + '='.repeat(80));

        // Validate each person
        if (result.success && result.people && result.people.length > 0) {
            console.log('\n🔍 Validating People for Hallucinations:\n');

            result.people.forEach((person, index) => {
                const validation = validatePerson(person);
                console.log(`Person ${index + 1}: ${person.full_name}`);
                console.log(`  Valid: ${validation.valid ? '✅ YES' : '❌ NO'}`);
                if (!validation.valid) {
                    console.log(`  Issues: ${validation.issues.join(', ')}`);
                }
                console.log('');
            });

            console.log('='.repeat(80));

            // Extract recruiter and hiring manager
            const contacts = extractContacts(result);

            console.log('\n👥 Extracted Contacts:\n');

            if (contacts.recruiter) {
                console.log('📌 RECRUITER:');
                console.log(`  Name: ${contacts.recruiter.full_name}`);
                console.log(`  Title: ${contacts.recruiter.job_title}`);
                console.log(`  LinkedIn: ${contacts.recruiter.linkedin_url || 'N/A'}`);
                console.log(`  Email: ${contacts.recruiter.work_email || 'N/A'}`);
                console.log(`  Confidence: ${contacts.recruiter.email_confidence}`);
                console.log('');
            } else {
                console.log('❌ No recruiter found\n');
            }

            if (contacts.hiringManager) {
                console.log('📌 HIRING MANAGER:');
                console.log(`  Name: ${contacts.hiringManager.full_name}`);
                console.log(`  Title: ${contacts.hiringManager.job_title}`);
                console.log(`  LinkedIn: ${contacts.hiringManager.linkedin_url || 'N/A'}`);
                console.log(`  Email: ${contacts.hiringManager.work_email || 'N/A'}`);
                console.log(`  Confidence: ${contacts.hiringManager.email_confidence}`);
                console.log('');
            } else {
                console.log('❌ No hiring manager found\n');
            }

            console.log('='.repeat(80));

            // Summary
            console.log('\n📊 SUMMARY:\n');
            console.log(`  Company: ${result.company || TEST_CONFIG.companyName}`);
            console.log(`  Function: ${result.function || 'N/A'}`);
            console.log(`  People Found: ${result.people.length}`);
            console.log(`  Recruiter: ${contacts.recruiter ? '✅' : '❌'}`);
            console.log(`  Hiring Manager: ${contacts.hiringManager ? '✅' : '❌'}`);

            if (result.assumptions) {
                console.log(`\n  Assumptions: ${result.assumptions}`);
            }

            console.log('\n' + '='.repeat(80));

        } else if (result.error) {
            console.log('\n❌ ERROR:', result.error);
        } else {
            console.log('\n⚠️  No people found');
        }

    } catch (error) {
        console.error('\n💥 TEST FAILED:\n');
        console.error(error);
        console.log('\n' + '='.repeat(80));
        process.exit(1);
    }
}

// Run the test
runTest()
    .then(() => {
        console.log('\n✅ Test completed successfully!\n');
        process.exit(0);
    })
    .catch((err) => {
        console.error('\n💥 Unexpected error:', err);
        process.exit(1);
    });
