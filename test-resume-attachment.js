// Test script to verify resume attachments work
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function testResumeAttachment() {
    try {
        // Find an email with a resumeId
        const emailsWithResume = await prisma.email.findMany({
            where: {
                resumeId: { not: null },
            },
            include: {
                contact: true,
                resume: true,
            },
            take: 5,
        });

        console.log('\n📧 Emails with resume attached:');
        console.log('━'.repeat(60));

        for (const email of emailsWithResume) {
            console.log(`\nEmail ID: ${email.id}`);
            console.log(`To: ${email.contact.email}`);
            console.log(`Subject: ${email.subject}`);
            console.log(`Status: ${email.status}`);
            console.log(`Resume ID: ${email.resumeId}`);
            console.log(`Resume Name: ${email.resume?.name || 'N/A'}`);
            console.log(`Resume PDF Path: ${email.resume?.pdfPath || 'N/A'}`);
            console.log(`Resume File Name: ${email.resume?.pdfFileName || 'N/A'}`);
        }

        console.log('\n' + '━'.repeat(60));
        console.log(`\n✅ Found ${emailsWithResume.length} email(s) with resume attached`);

    } catch (error) {
        console.error('❌ Error:', error.message);
    } finally {
        await prisma.$disconnect();
    }
}

testResumeAttachment();
