import { google } from 'googleapis';
import { readFileSync, existsSync } from 'fs';
import { basename } from 'path';
import { config } from '../config/env.js';

// OAuth2 client for Gmail
const oauth2Client = new google.auth.OAuth2(
    config.gmail.clientId,
    config.gmail.clientSecret,
    config.gmail.redirectUri
);

/**
 * Send email via Gmail API (v1)
 * This method replaces SMTP to avoid OAuth2 authentication issues
 */
export async function sendEmail({ to, subject, body, bodyHtml, resumePath, resumeFileName, additionalAttachments = [] }) {
    if (!config.gmail.refreshToken) {
        throw new Error('Gmail not connected. Please connect your Gmail account first.');
    }

    // Set credentials
    oauth2Client.setCredentials({
        refresh_token: config.gmail.refreshToken,
    });

    try {
        // Initialize Gmail API
        const gmail = google.gmail({ version: 'v1', auth: oauth2Client });

        // Build attachments array
        const attachments = [];

        // Add resume if provided
        if (resumePath && existsSync(resumePath)) {
            attachments.push({
                path: resumePath,
                fileName: resumeFileName || basename(resumePath),
                mimeType: 'application/pdf',
            });
        }

        // Add additional attachments
        for (const att of additionalAttachments) {
            if (att.filePath && existsSync(att.filePath)) {
                attachments.push({
                    path: att.filePath,
                    fileName: att.fileName,
                    mimeType: att.fileType,
                });
            }
        }

        // Construct email message
        let message;

        if (attachments.length > 0) {
            // Email with attachments - use multipart/mixed
            message = createMessageWithAttachments({
                to,
                from: `${config.user.name} <${config.user.email}>`,
                subject,
                body: bodyHtml || body.replace(/\n/g, '<br>'),
                attachments,
            });
        } else {
            // Simple email without attachment
            message = createSimpleMessage({
                to,
                from: `${config.user.name} <${config.user.email}>`,
                subject,
                body: bodyHtml || body.replace(/\n/g, '<br>'),
            });
        }

        // Send email using Gmail API
        const result = await gmail.users.messages.send({
            userId: 'me',
            requestBody: {
                raw: message,
            },
        });

        return {
            success: true,
            messageId: result.data.id,
            threadId: result.data.threadId,
            accepted: [to],
            rejected: [],
        };
    } catch (err) {
        console.error('Send email via Gmail API error:', err);
        throw new Error(`Failed to send email: ${err.message}`);
    }
}

/**
 * Create simple email message (no attachments)
 */
function createSimpleMessage({ to, from, subject, body }) {
    const messageParts = [
        `From: ${from}`,
        `To: ${to}`,
        `Subject: ${subject}`,
        'MIME-Version: 1.0',
        'Content-Type: text/html; charset=utf-8',
        '',
        body,
    ];

    const message = messageParts.join('\n');
    return Buffer.from(message)
        .toString('base64')
        .replace(/\+/g, '-')
        .replace(/\//g, '_')
        .replace(/=+$/, '');
}

/**
 * Create email message with multiple attachments
 */
function createMessageWithAttachments({ to, from, subject, body, attachments }) {
    const boundary = '----=_Part_' + Date.now() + Math.random().toString(36);

    const messageParts = [
        `From: ${from}`,
        `To: ${to}`,
        `Subject: ${subject}`,
        'MIME-Version: 1.0',
        `Content-Type: multipart/mixed; boundary="${boundary}"`,
        '',
        `--${boundary}`,
        'Content-Type: text/html; charset=utf-8',
        'Content-Transfer-Encoding: 7bit',
        '',
        body,
        '',
    ];

    // Add each attachment
    for (const att of attachments) {
        const fileContent = readFileSync(att.path).toString('base64');
        messageParts.push(
            `--${boundary}`,
            `Content-Type: ${att.mimeType}`,
            'Content-Transfer-Encoding: base64',
            `Content-Disposition: attachment; filename="${att.fileName}"`,
            '',
            fileContent,
            ''
        );
    }

    // Close boundary
    messageParts.push(`--${boundary}--`);

    const message = messageParts.join('\n');
    return Buffer.from(message)
        .toString('base64')
        .replace(/\+/g, '-')
        .replace(/\//g, '_')
        .replace(/=+$/, '');
}

/**
 * Send a test email to yourself
 */
export async function sendTestEmail() {
    return sendEmail({
        to: config.user.email,
        subject: 'Email Manager Test',
        body: `This is a test email from your Email Manager application.

If you received this, your Gmail integration is working correctly!`,
        bodyHtml: `<p>This is a test email from your <strong>Email Manager</strong> application.</p>
<p>If you received this, your Gmail integration is working correctly! 🎉</p>`,
    });
}

export default { sendEmail, sendTestEmail };
