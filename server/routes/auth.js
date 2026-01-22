import { Router } from 'express';
import { google } from 'googleapis';
import { config } from '../config/env.js';
import { writeFileSync, readFileSync, existsSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const router = Router();

// OAuth2 client
const oauth2Client = new google.auth.OAuth2(
    config.gmail.clientId,
    config.gmail.clientSecret,
    config.gmail.redirectUri
);

// Scopes required for sending emails
const SCOPES = [
    'https://www.googleapis.com/auth/gmail.send',
    'https://www.googleapis.com/auth/gmail.readonly',
    'https://www.googleapis.com/auth/userinfo.email',
];

// Get auth URL for user to authorize
router.get('/google', (req, res) => {
    const authUrl = oauth2Client.generateAuthUrl({
        access_type: 'offline',
        scope: SCOPES,
        prompt: 'consent', // Force to get refresh token
    });
    res.redirect(authUrl);
});

// OAuth callback
router.get('/google/callback', async (req, res) => {
    const { code, error } = req.query;

    if (error) {
        return res.redirect('/?error=' + encodeURIComponent(error));
    }

    if (!code) {
        return res.redirect('/?error=no_code');
    }

    try {
        const { tokens } = await oauth2Client.getToken(code);
        oauth2Client.setCredentials(tokens);

        // Get user info
        const oauth2 = google.oauth2({ version: 'v2', auth: oauth2Client });
        const { data } = await oauth2.userinfo.get();

        // Save refresh token to .env file (for persistence)
        if (tokens.refresh_token) {
            const envPath = join(__dirname, '..', '..', '.env');
            let envContent = '';

            if (existsSync(envPath)) {
                envContent = readFileSync(envPath, 'utf-8');
            } else {
                // Copy from example
                const examplePath = join(__dirname, '..', '..', '.env.example');
                if (existsSync(examplePath)) {
                    envContent = readFileSync(examplePath, 'utf-8');
                }
            }

            // Update or add refresh token
            if (envContent.includes('GMAIL_REFRESH_TOKEN=')) {
                envContent = envContent.replace(
                    /GMAIL_REFRESH_TOKEN=.*/,
                    `GMAIL_REFRESH_TOKEN=${tokens.refresh_token}`
                );
            } else {
                envContent += `\nGMAIL_REFRESH_TOKEN=${tokens.refresh_token}`;
            }

            // Update email
            if (data.email) {
                if (envContent.includes('YOUR_EMAIL=')) {
                    envContent = envContent.replace(
                        /YOUR_EMAIL=.*/,
                        `YOUR_EMAIL=${data.email}`
                    );
                }
            }

            writeFileSync(envPath, envContent);

            // Update runtime config
            config.gmail.refreshToken = tokens.refresh_token;
            if (data.email) config.user.email = data.email;
        }

        res.redirect('/?success=gmail_connected&email=' + encodeURIComponent(data.email || ''));
    } catch (err) {
        console.error('OAuth error:', err);
        res.redirect('/?error=' + encodeURIComponent(err.message));
    }
});

// Check connection status
router.get('/status', async (req, res) => {
    try {
        if (!config.gmail.refreshToken) {
            return res.json({ connected: false, email: null });
        }

        oauth2Client.setCredentials({
            refresh_token: config.gmail.refreshToken,
        });

        // Try to get user info to verify token works
        const oauth2 = google.oauth2({ version: 'v2', auth: oauth2Client });
        const { data } = await oauth2.userinfo.get();

        res.json({
            connected: true,
            email: data.email,
            name: data.name,
        });
    } catch (err) {
        res.json({ connected: false, error: err.message });
    }
});

// Disconnect (clear refresh token)
router.post('/disconnect', (req, res) => {
    const envPath = join(__dirname, '..', '..', '.env');

    if (existsSync(envPath)) {
        let envContent = readFileSync(envPath, 'utf-8');
        envContent = envContent.replace(/GMAIL_REFRESH_TOKEN=.*/, 'GMAIL_REFRESH_TOKEN=');
        writeFileSync(envPath, envContent);
    }

    config.gmail.refreshToken = '';
    res.json({ success: true });
});

export default router;
export { oauth2Client };
