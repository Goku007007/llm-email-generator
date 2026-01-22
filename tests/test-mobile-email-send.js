import { composeEmail } from '../server/services/emailComposer.js';
import { sendEmail } from '../server/services/emailSender.js';
import { readFileSync } from 'fs';

console.log('========== MOBILE EMAIL FORMATTING TEST ==========\n');
console.log('🎯 Testing mobile-responsive email formatting');
console.log('📧 Sending to: gokul.carrers@gmail.com\n');

// Sample resume text
const resumeText = `
Gokul Nandakumar
Software Engineer

EXPERIENCE
Full Stack Engineer at TechCorp
- Built scalable microservices handling 10M+ requests/day
- Implemented real time analytics dashboard with React and Node.js
- Reduced API response time by 60% through optimization
- Led migration to containerized architecture with Docker and Kubernetes

SKILLS
JavaScript, TypeScript, React, Node.js, Python, PostgreSQL, MongoDB, AWS, Docker, Kubernetes

EDUCATION
Bachelor of Science in Computer Science
University of Technology
`;

// Sample job description
const jobDescription = `
Full Stack Engineer at Stripe

We're looking for a Full Stack Engineer to help us build the future of online payments. You'll work on critical infrastructure that processes billions of dollars in transactions.

Responsibilities:
- Build and maintain payment processing systems
- Design scalable APIs for global merchants
- Collaborate with product teams on new features
- Ensure 99.99% uptime for payment infrastructure

Requirements:
- Strong experience with JavaScript/TypeScript
- Experience building scalable backend systems
- Knowledge of payment systems and financial technology
- Ability to work in a fast paced environment
`;

async function runTest() {
    try {
        console.log('Step 1: Composing email with GPT-4o-mini...');
        const emailData = await composeEmail({
            contactName: 'Sarah Chen',
            contactRole: 'Engineering Manager',
            contactEmail: 'gokul.carrers@gmail.com',
            company: 'Stripe',
            targetRole: 'Full Stack Engineer',
            jobDescription: jobDescription,
            resumeText: resumeText,
            senderName: 'Gokul Nandakumar',
            senderEmail: 'gokul.carrers@gmail.com',
            senderLinkedIn: 'linkedin.com/in/gokul-nandakumar',
            sequence: 1,
        });

        console.log('✅ Email composed successfully!\n');
        console.log('Subject:', emailData.subject);
        console.log('\nPlain text body:');
        console.log('---');
        console.log(emailData.body);
        console.log('---\n');
        console.log('HTML body (first 200 chars):');
        console.log(emailData.bodyHtml.substring(0, 200) + '...\n');

        console.log('Step 2: Sending email via Gmail API...');
        const result = await sendEmail({
            to: 'gokul.carrers@gmail.com',
            subject: `[MOBILE TEST] ${emailData.subject}`,
            body: emailData.body,
            bodyHtml: emailData.bodyHtml,
        });

        console.log('✅ Email sent successfully!\n');
        console.log('📧 Message ID:', result.messageId);
        console.log('🧵 Thread ID:', result.threadId);
        console.log('\n========================================\n');
        console.log('🎉 SUCCESS! Check your email on:');
        console.log('   • Desktop (Gmail web)');
        console.log('   • Mobile (iPhone/Android)');
        console.log('\nThe email should look great on BOTH! ✨\n');

    } catch (error) {
        console.error('❌ Test failed:', error.message);
        if (error.stack) {
            console.error('\nStack trace:', error.stack);
        }
        process.exit(1);
    }
}

runTest();
