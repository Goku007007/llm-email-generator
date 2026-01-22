/**
 * TEST: Auto Discovery Orchestrator
 * 
 * Tests the complete workflow:
 * OSINT → 7-Layer Verification → Email Composition
 * 
 * Usage: node test-orchestrator.js
 */

import { autoDiscoverAndCompose } from '../server/services/autoDiscoveryOrchestrator.js';

console.log('🧪 Testing Auto Discovery Orchestrator\n');
console.log('='.repeat(80));

// Test configuration - Well-documented company
const TEST_CONFIG = {
    companyName: 'Stripe',
    targetRole: 'Software Engineer',
    location: 'United States',
    jobDescription: 'Backend Software Engineer position at Stripe - building payment infrastructure',
    resumeText: `Software Engineer
Full Stack Development Experience
React, Node.js, PostgreSQL
Building scalable web applications`, // Minimal resume for testing
    senderName: 'Test Candidate',
};

console.log('\n📋 Test Configuration:');
console.log(JSON.stringify(TEST_CONFIG, null, 2));
console.log('\n' + '='.repeat(80));

async function runTest() {
    try {
        console.log('\n🚀 Starting Auto Discovery Orchestrator...\n');

        const result = await autoDiscoverAndCompose(TEST_CONFIG);

        console.log('\n' + '='.repeat(80));
        console.log('\n📊 ORCHESTRATOR RESULTS:\n');

        console.log(`Success: ${result.success ? '✅' : '❌'}`);
        console.log(`Contacts Found: ${result.contacts.length}`);
        console.log(`Processing Time: ${result.meta.processing_time_ms}ms`);

        if (result.errors.length > 0) {
            console.log(`\n⚠️  Errors (${result.errors.length}):`);
            result.errors.forEach((err, i) => {
                console.log(`  ${i + 1}. [${err.step}] ${err.error}`);
            });
        }

        console.log('\n' + '='.repeat(80));

        // Display each contact
        result.contacts.forEach((contact, index) => {
            console.log(`\n👤 CONTACT ${index + 1}: ${contact.full_name}`);
            console.log('─'.repeat(80));

            console.log(`\n  Role: ${contact.job_title}`);
            console.log(`  Type: ${contact.is_recruiter ? 'Recruiter' : 'Hiring Manager'}`);
            console.log(`  LinkedIn: ${contact.linkedin_url || 'N/A'}`);

            console.log(`\n  📧 Email Results:`);
            console.log(`    LLM Predicted: ${contact.llm_predicted_email || 'N/A'} (${contact.llm_confidence})`);
            console.log(`    7-Layer Verified: ${contact.verification_result?.email || 'N/A'} (${contact.verification_result?.confidence || 0}% confidence)`);
            console.log(`    Final Email: ${contact.final_email || 'N/A'}`);
            console.log(`    Final Confidence: ${contact.final_confidence}%`);
            console.log(`    Source: ${contact.final_source}`);

            if (contact.composed_email) {
                console.log(`\n  ✉️  Composed Email:`);
                console.log(`    Subject: "${contact.composed_email.subject}"`);
                console.log(`    Body Preview:`);
                const preview = contact.composed_email.body.substring(0, 200).replace(/\n/g, '\n      ');
                console.log(`      ${preview}...`);
            } else {
                console.log(`\n  ❌ No email composed`);
            }

            console.log('\n' + '─'.repeat(80));
        });

        console.log('\n' + '='.repeat(80));
        console.log('\n📝 SUMMARY:\n');

        const recruiter = result.contacts.find(c => c.is_recruiter);
        const hiringManager = result.contacts.find(c => !c.is_recruiter);

        console.log(`  Recruiter:`);
        if (recruiter) {
            console.log(`    ✅ ${recruiter.full_name}`);
            console.log(`    📧 ${recruiter.final_email || 'No email'}`);
            console.log(`    ✉️  ${recruiter.composed_email ? 'Email composed' : 'No email'}`);
        } else {
            console.log(`    ❌ Not found`);
        }

        console.log(`\n  Hiring Manager:`);
        if (hiringManager) {
            console.log(`    ✅ ${hiringManager.full_name}`);
            console.log(`    📧 ${hiringManager.final_email || 'No email'}`);
            console.log(`    ✉️  ${hiringManager.composed_email ? 'Email composed' : 'No email'}`);
        } else {
            console.log(`    ❌ Not found`);
        }

        console.log('\n' + '='.repeat(80));

        // Write full results to file for inspection
        const fs = await import('fs/promises');
        await fs.writeFile(
            'test-orchestrator-results.json',
            JSON.stringify(result, null, 2)
        );
        console.log('\n💾 Full results saved to: test-orchestrator-results.json');

    } catch (error) {
        console.error('\n💥 TEST FAILED:\n');
        console.error(error);
        console.log('\n' + '='.repeat(80));
        process.exit(1);
    }
}

runTest()
    .then(() => {
        console.log('\n✅ Test completed!\n');
        process.exit(0);
    })
    .catch((err) => {
        console.error('\n💥 Unexpected error:', err);
        process.exit(1);
    });
