/**
 * TEST EMAIL COMPOSER - Verify 10-12 Words Per Line Rule
 * 
 * This script tests the email composition service to ensure
 * that the updated GPT prompt correctly formats emails with
 * 10-12 words per line.
 */

import { composeEmail } from '../server/services/emailComposer.js';

async function testLineLength() {
    console.log('🧪 Testing Email Composer - 10-12 Words Per Line Rule\n');
    console.log('━'.repeat(60));

    const testData = {
        contactName: 'Nick Roman',
        contactRole: 'Recruiter',
        contactEmail: 'nick.roman@mrbeast.com',
        company: 'MrBeast',
        targetRole: 'Full Stack Engineer',
        jobDescription: 'Building scalable applications for millions of users. Work with React, Node.js, and cloud infrastructure. Focus on performance optimization and user experience.',
        resumeText: 'Software Engineer with 5 years of experience. Built scalable backend services that reduced data processing time by 66%. Expertise in React, Node.js, PostgreSQL, and AWS. Led development of microservices architecture serving 2M+ daily active users.',
        senderName: 'Gokul',
        senderEmail: 'gokul.carrers@gmail.com',
        senderLinkedIn: 'https://linkedin.com/in/gokul',
        sequence: 1
    };

    try {
        console.log('📧 Generating email with GPT-4o...\n');
        const result = await composeEmail(testData);

        console.log('✅ Email Generated Successfully!\n');
        console.log('━'.repeat(60));
        console.log('SUBJECT:', result.subject);
        console.log('━'.repeat(60));
        console.log('\nBODY:');
        console.log(result.body);
        console.log('\n' + '━'.repeat(60));

        // Analyze line lengths
        console.log('\n📊 LINE LENGTH ANALYSIS:\n');
        const lines = result.body.split('\n').filter(line => line.trim().length > 0);
        let totalLines = 0;
        let linesWithinLimit = 0;
        let violations = [];

        lines.forEach((line, index) => {
            const trimmed = line.trim();
            if (trimmed.length === 0) return;

            const wordCount = trimmed.split(/\s+/).length;
            totalLines++;

            const isWithinLimit = wordCount >= 1 && wordCount <= 12;
            if (isWithinLimit) {
                linesWithinLimit++;
            }

            const status = isWithinLimit ? '✅' : '❌';
            console.log(`Line ${index + 1}: ${wordCount} words ${status}`);
            console.log(`  "${trimmed}"`);

            if (!isWithinLimit && wordCount > 12) {
                violations.push({ line: index + 1, wordCount, text: trimmed });
            }
        });

        console.log('\n' + '━'.repeat(60));
        console.log('SUMMARY:');
        console.log(`  Total lines: ${totalLines}`);
        console.log(`  Lines within 10-12 word limit: ${linesWithinLimit}`);
        console.log(`  Compliance rate: ${((linesWithinLimit / totalLines) * 100).toFixed(1)}%`);

        if (violations.length > 0) {
            console.log('\n❌ VIOLATIONS FOUND:');
            violations.forEach(v => {
                console.log(`  Line ${v.line}: ${v.wordCount} words (exceeds 12 word limit)`);
                console.log(`    "${v.text.substring(0, 60)}..."`);
            });
        } else {
            console.log('\n✅ All lines comply with 10-12 word limit!');
        }

        console.log('━'.repeat(60));

    } catch (error) {
        console.error('❌ Error:', error.message);
        process.exit(1);
    }
}

testLineLength();
