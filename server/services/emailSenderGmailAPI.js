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
 * Send email via Gmail API (instead of SMTP)
 * This bypasses SMTP OAuth2 authentication issues
 */
export async function sendEmailViaAPI({ to, subject, body, bodyHtml, resumePath }) {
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

        // Create email message
        const messageParts = [
            `From: ${config.user.name} <${config.user.email}>`,
            `To: ${to}`,
            `Subject: ${subject}`,
            'MIME-Version: 1.0',
            'Content-Type: text/html; charset=utf-8',
            '',
            bodyHtml || body.replace(/\n/g, '<br>'),
        ];

        const message = messageParts.join('\n');
        const encodedMessage = Buffer.from(message)
            .toString('base64')
            .replace(/\+/g, '-')
            .replace(/\//g, '_')
            .replace(/=+$/, '');

        // Send email using Gmail API
        const result = await gmail.users.messages.send({
            userId: 'me',
            requestBody: {
                raw: encodedMessage,
            },
        });

        return {
            success: true,
            messageId: result.data.id,
            threadId: result.data.threadId,
        };
    } catch (err) {
        console.error('Send email via API error:', err);
        throw new Error(`Failed to send email via API: ${err.message}`);
    }
}

export default { sendEmailViaAPI };
