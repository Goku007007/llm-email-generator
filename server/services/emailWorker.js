/**
 * EMAIL WORKER SERVICE
 * 
 * Background worker that processes scheduled emails
 * Runs every minute to check for emails that need to be sent
 */

import { PrismaClient } from '@prisma/client';
import { getScheduledEmails, recordEmailSent, canSendMore } from './scheduler.js';
import { sendEmail } from './emailSender.js';

const prisma = new PrismaClient();

let isProcessing = false;
let workerInterval = null;

/**
 * Process one email
 */
async function processEmail(email) {
    console.log(`📤 Processing scheduled email ${email.id} to ${email.contact.email}`);

    try {
        // Update status to sending
        await prisma.email.update({
            where: { id: email.id },
            data: { status: 'sending' },
        });

        // Get resume path from the resume relation
        const resumePath = email.resume?.pdfPath || null;

        if (resumePath) {
            console.log(`📎 Attaching resume: ${resumePath}`);
        }

        if (email.attachments?.length > 0) {
            console.log(`📎 Attaching ${email.attachments.length} additional file(s)`);
        }

        // Send the email
        const result = await sendEmail({
            to: email.contact.email,
            subject: email.subject,
            body: email.body,
            bodyHtml: email.bodyHtml,
            resumePath: resumePath,
            resumeFileName: email.resume?.pdfFileName || null,  // Pass the filename from database
            additionalAttachments: email.attachments || [],  // Pass additional attachments
        });

        // Update email as sent
        await prisma.email.update({
            where: { id: email.id },
            data: {
                status: 'sent',
                sentAt: new Date(),
                gmailMessageId: result.messageId,
            },
        });

        // Update contact status
        await prisma.contact.update({
            where: { id: email.contactId },
            data: { status: 'sent' },
        });

        // Record email sent
        await recordEmailSent(true);

        console.log(`✅ Email ${email.id} sent successfully (Message ID: ${result.messageId})`);
        return { success: true };
    } catch (error) {
        console.error(`❌ Failed to send email ${email.id}:`, error.message);

        // Update email as failed
        await prisma.email.update({
            where: { id: email.id },
            data: {
                status: 'failed',
                errorMessage: error.message,
            },
        });

        await recordEmailSent(false);
        return { success: false, error: error.message };
    }
}

/**
 * Process all pending scheduled emails
 */
async function processScheduledEmails() {
    if (isProcessing) {
        console.log('⏭️  Skipping - worker already processing');
        return;
    }

    isProcessing = true;

    try {
        // Check if we can send more emails today
        const sendStatus = await canSendMore();
        if (!sendStatus.canSend) {
            console.log(`⏸️  Daily limit reached (${sendStatus.sent}/${sendStatus.limit}). Waiting for tomorrow.`);
            isProcessing = false;
            return;
        }

        // Get emails that are due to be sent
        const emails = await getScheduledEmails();

        if (emails.length === 0) {
            console.log('📭 No scheduled emails to process');
            isProcessing = false;
            return;
        }

        console.log(`📬 Found ${emails.length} scheduled email(s) ready to send`);

        // Process each email
        for (const email of emails) {
            // Check limit again before each send
            const status = await canSendMore();
            if (!status.canSend) {
                console.log(`⏸️  Daily limit reached. Stopping for today.`);
                break;
            }

            await processEmail(email);

            // Small delay between emails (1 second)
            await new Promise(resolve => setTimeout(resolve, 1000));
        }
    } catch (error) {
        console.error('❌ Email worker error:', error);
    } finally {
        isProcessing = false;
    }
}

/**
 * Start the email worker
 */
export function startEmailWorker() {
    if (workerInterval) {
        console.log('⚠️  Email worker already running');
        return;
    }

    console.log('🤖 Starting email worker (checking every 60 seconds)');

    // Process immediately on start
    processScheduledEmails();

    // Then check every minute
    workerInterval = setInterval(processScheduledEmails, 60000); // 60 seconds
}

/**
 * Stop the email worker
 */
export function stopEmailWorker() {
    if (workerInterval) {
        clearInterval(workerInterval);
        workerInterval = null;
        console.log('🛑 Email worker stopped');
    }
}

/**
 * Get worker status
 */
export function getWorkerStatus() {
    return {
        running: workerInterval !== null,
        processing: isProcessing,
    };
}

export default {
    startEmailWorker,
    stopEmailWorker,
    getWorkerStatus,
    processScheduledEmails, // For manual triggering
};
