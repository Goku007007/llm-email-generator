/**
 * TEST EMAIL COMPOSER - Different Scenario
 * Testing with a different company and role
 */

import { composeEmail } from '../server/services/emailComposer.js';

async function testDifferentScenario() {
    console.log('🧪 Test #3 - Different Company & Role\n');
    console.log('━'.repeat(60));

    const testData = {
        contactName: 'Sarah Johnson',
        contactRole: 'Engineering Manager',
        contactEmail: 'sarah.johnson@stripe.com',
        company: 'Stripe',
        targetRole: 'Senior Backend Engineer',
        jobDescription: 'Build and scale payment infrastructure serving millions of businesses worldwide. Work with Python, Ruby, and distributed systems. Design fault-tolerant microservices handling billions of transactions.',
        resumeText: 'Senior Software Engineer with 7 years experience building distributed systems. Led migration to microservices architecture that improved system reliability to 99.99%. Expert in Python, Go, Kubernetes, and PostgreSQL. Processed $100M+ in transactions at previous fintech company.',
        senderName: 'Alex Chen',
        senderEmail: 'alex.chen@example.com',
        senderLinkedIn: 'https://linkedin.com/in/alexchen',
        sequence: 1
    };

    try {
        console.log('📧 Generating email for Stripe position...\n');
        const result = await composeEmail(testData);

        console.log('✅ Email Generated!\n');
        console.log('━'.repeat(60));
        console.log('SUBJECT:', result.subject);
        console.log('━'.repeat(60));
        console.log('\nBODY:');
        console.log(result.body);
        console.log('\n' + '━'.repeat(60));

        // Character analysis
        console.log('\n📊 CHARACTER LENGTH ANALYSIS:\n');
        const lines = result.body.split('\n').filter(line => line.trim().length > 0);
        let totalLines = 0;
        let linesWithinLimit = 0;
        let perfectRange = 0;
        let violations = [];

        lines.forEach((line, index) => {
            const trimmed = line.trim();
            if (trimmed.length === 0) return;

            const charCount = trimmed.length;
            totalLines++;

            const isWithinLimit = charCount <= 70;
            const isPerfectRange = charCount >= 50 && charCount <= 70;

            if (isWithinLimit) linesWithinLimit++;
            if (isPerfectRange) perfectRange++;

            const status = isWithinLimit ? '✅' : '❌';
            const range = isPerfectRange ? '🎯' : status;
            console.log(`Line ${index + 1}: ${charCount} chars ${range}`);

            if (!isWithinLimit) {
                violations.push({ line: index + 1, charCount });
            }
        });

        console.log('\n' + '━'.repeat(60));
        console.log('SUMMARY:');
        console.log(`  Total lines: ${totalLines}`);
        console.log(`  Lines ≤ 70 chars: ${linesWithinLimit}`);
        console.log(`  Lines in perfect range (50-70): ${perfectRange}`);
        console.log(`  Compliance rate: ${((linesWithinLimit / totalLines) * 100).toFixed(1)}%`);

        if (violations.length === 0) {
            console.log('\n✅ ALL LINES COMPLY WITH 70 CHARACTER LIMIT!');
        } else {
            console.log('\n❌ VIOLATIONS:', violations.length);
        }

        console.log('━'.repeat(60));

    } catch (error) {
        console.error('❌ Error:', error.message);
        process.exit(1);
    }
}

testDifferentScenario();
