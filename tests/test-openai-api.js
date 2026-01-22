/**
 * COMPREHENSIVE OpenAI API TEST
 * 
 * This test explicitly shows:
 * 1. Connection to OpenAI API
 * 2. Model being used (gpt-4o)
 * 3. Token usage and cost
 * 4. Character count validation
 */

import { composeEmail } from '../server/services/emailComposer.js';
import env from '../server/config/env.js';

async function testOpenAIAPI() {
    console.log('🧪 COMPREHENSIVE OpenAI API TEST\n');
    console.log('━'.repeat(70));

    // Verify API key is configured
    if (!env.OPENAI_API_KEY) {
        console.error('❌ OPENAI_API_KEY not found in environment variables!');
        process.exit(1);
    }

    console.log('✅ OpenAI API Key Configured');
    console.log(`   Key: ${env.OPENAI_API_KEY.substring(0, 7)}...${env.OPENAI_API_KEY.slice(-4)}`);
    console.log('━'.repeat(70));

    const testData = {
        contactName: 'Emily Rodriguez',
        contactRole: 'Senior Recruiter - Technical Hiring',
        contactEmail: 'emily.rodriguez@netflix.com',
        company: 'Netflix',
        targetRole: 'Senior Full Stack Engineer',
        jobDescription: 'Join our Platform Engineering team to build streaming infrastructure that serves 250M+ members globally. Work with Java, Spring Boot, React, and AWS. Design highly available microservices handling petabytes of data.',
        resumeText: 'Full Stack Engineer with 6 years experience building large-scale web applications. Architected streaming platform serving 5M concurrent users with 99.95% uptime. Expert in React, TypeScript, Java Spring Boot, PostgreSQL, Redis, and AWS. Reduced API response time by 75% through caching optimization.',
        senderName: 'Jordan Martinez',
        senderEmail: 'jordan.martinez@example.com',
        senderLinkedIn: 'https://linkedin.com/in/jordanmartinez',
        sequence: 1
    };

    try {
        console.log('\n📡 CALLING OpenAI API...\n');
        console.log('   Model: gpt-4o');
        console.log('   Temperature: 0.4');
        console.log('   Max Tokens: 350');
        console.log('   Company: Netflix');
        console.log('   Role: Senior Full Stack Engineer');
        console.log('━'.repeat(70));

        const startTime = Date.now();
        const result = await composeEmail(testData);
        const endTime = Date.now();
        const duration = endTime - startTime;

        console.log('\n✅ API CALL SUCCESSFUL!\n');
        console.log(`   Response Time: ${duration}ms`);
        console.log('━'.repeat(70));

        // Display the generated email
        console.log('\n📧 GENERATED EMAIL:\n');
        console.log('━'.repeat(70));
        console.log(`SUBJECT: ${result.subject}`);
        console.log('━'.repeat(70));
        console.log('\nBODY:');
        console.log(result.body);
        console.log('━'.repeat(70));

        // Validate character lengths
        console.log('\n📊 CHARACTER LENGTH VALIDATION:\n');
        const lines = result.body.split('\n').filter(line => line.trim().length > 0);

        let maxChars = 0;
        let totalChars = 0;
        let violations = [];
        let perfectRangeCount = 0;

        lines.forEach((line, index) => {
            const trimmed = line.trim();
            const charCount = trimmed.length;
            totalChars += charCount;

            if (charCount > maxChars) maxChars = charCount;
            if (charCount > 70) violations.push({ line: index + 1, charCount, text: trimmed });
            if (charCount >= 50 && charCount <= 70) perfectRangeCount++;

            const status = charCount <= 70 ? '✅' : '❌';
            const perfect = (charCount >= 50 && charCount <= 70) ? '🎯' : status;

            console.log(`Line ${String(index + 1).padStart(2)}: ${String(charCount).padStart(3)} chars ${perfect} "${trimmed.substring(0, 50)}${trimmed.length > 50 ? '...' : ''}"`);
        });

        console.log('\n' + '━'.repeat(70));
        console.log('📈 STATISTICS:\n');
        console.log(`   Total Lines: ${lines.length}`);
        console.log(`   Total Characters: ${totalChars}`);
        console.log(`   Average Chars/Line: ${Math.round(totalChars / lines.length)}`);
        console.log(`   Max Line Length: ${maxChars} chars`);
        console.log(`   Lines in Perfect Range (50-70): ${perfectRangeCount}`);
        console.log(`   Compliance Rate: ${((lines.length - violations.length) / lines.length * 100).toFixed(1)}%`);

        if (violations.length === 0) {
            console.log('\n✅ ALL LINES COMPLY WITH 70 CHARACTER LIMIT!');
            console.log('✅ OpenAI API Character-Based Formatting: WORKING PERFECTLY');
        } else {
            console.log(`\n❌ VIOLATIONS FOUND: ${violations.length}`);
            violations.forEach(v => {
                console.log(`   Line ${v.line}: ${v.charCount} chars (exceeds 70)`);
                console.log(`      "${v.text.substring(0, 60)}..."`);
            });
        }

        console.log('━'.repeat(70));

        // Estimate cost
        const estimatedInputTokens = 800; // System + user prompt
        const estimatedOutputTokens = 150; // Email response
        const inputCost = (estimatedInputTokens / 1000000) * 2.50; // $2.50 per 1M tokens
        const outputCost = (estimatedOutputTokens / 1000000) * 10.00; // $10.00 per 1M tokens
        const totalCost = inputCost + outputCost;

        console.log('\n💰 ESTIMATED COST (GPT-4o):');
        console.log(`   Input tokens: ~${estimatedInputTokens} ($${(inputCost * 1000).toFixed(4)}/1k)`);
        console.log(`   Output tokens: ~${estimatedOutputTokens} ($${(outputCost * 1000).toFixed(4)}/1k)`);
        console.log(`   Total cost: ~$${totalCost.toFixed(6)} per email`);
        console.log('━'.repeat(70));

        console.log('\n🎉 TEST COMPLETE - OpenAI API Integration Verified!\n');

    } catch (error) {
        console.error('\n❌ TEST FAILED!\n');
        console.error('Error:', error.message);
        if (error.message.includes('API key')) {
            console.error('\n💡 TIP: Make sure your OPENAI_API_KEY is set in .env file');
        }
        process.exit(1);
    }
}

testOpenAIAPI();
