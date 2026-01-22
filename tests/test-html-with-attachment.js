import { sendEmail } from '../server/services/emailSender.js';
import { formatPlainMobileEmail } from '../server/utils/emailWrapping.js';
import { join } from 'path';
import { existsSync } from 'fs';

console.log('========== TESTING HTML EMAIL WITH ATTACHMENT ==========\n');

const plainBody = `Hi Sarah,

I saw the Full Stack Engineer position at Stripe and it caught my eye because you are building critical infrastructure that processes billions of dollars in transactions.

I am currently a Full Stack Engineer at TechCorp, and I have experience building scalable backend systems that are closely aligned with Stripe's focus on payment processing systems.

If you're the right person to chat with, I would be grateful for a quick convo or happy to be directed elsewhere.

Thanks so much,
Gokul Nandakumar
linkedin.com/in/gokul-nandakumar/`;

const bodyHtml = formatPlainMobileEmail(plainBody);

console.log('Plain body length:', plainBody.length);
console.log('HTML body length:', bodyHtml.length);
console.log('HTML preview (first 150 chars):', bodyHtml.substring(0, 150) + '...\n');

// Find a resume PDF
const resumeDir = './Resume';
const uploadsDir = './uploads';
let resumePath = null;

if (existsSync(resumeDir)) {
    const fs = await import('fs');
    const files = fs.readdirSync(resumeDir);
    const pdfFile = files.find(f => f.endsWith('.pdf'));
    if (pdfFile) {
        resumePath = join(resumeDir, pdfFile);
    }
}

if (!resumePath && existsSync(uploadsDir)) {
    const fs = await import('fs');
    const files = fs.readdirSync(uploadsDir);
    const pdfFile = files.find(f => f.endsWith('.pdf'));
    if (pdfFile) {
        resumePath = join(uploadsDir, pdfFile);
    }
}

async function test() {
    try {
        console.log('Sending email...');
        if (resumePath) {
            console.log('With attachment:', resumePath);
        } else {
            console.log('Without attachment (no PDF found)');
        }

        const result = await sendEmail({
            to: 'gokul.carrers@gmail.com',
            subject: '[HTML TEST] Testing Mobile-Responsive Formatting',
            body: plainBody,
            bodyHtml: bodyHtml,
            resumePath: resumePath,
            resumeFileName: 'Gokul_Nandakumar_Resume.pdf'
        });

        console.log('\n✅ EMAIL SENT SUCCESSFULLY!\n');
        console.log('Message ID:', result.messageId);
        console.log('Thread ID:', result.threadId);
        console.log('\n📧 Check gokul.carrers@gmail.com');
        console.log('The email should now display with proper HTML formatting!\n');

    } catch (error) {
        console.error('❌ Error:', error.message);
        process.exit(1);
    }
}

test();
