import { google } from 'googleapis';
import dotenv from 'dotenv';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

dotenv.config({ path: join(__dirname, '.env') });

console.log('=== Gmail OAuth Diagnostics ===\n');

const oauth2Client = new google.auth.OAuth2(
    process.env.GMAIL_CLIENT_ID,
    process.env.GMAIL_CLIENT_SECRET,
    process.env.GMAIL_REDIRECT_URI || 'http://localhost:3000/auth/google/callback'
);

console.log('1. Checking environment variables:');
console.log('   CLIENT_ID:', process.env.GMAIL_CLIENT_ID ? '✓ Set' : '✗ Missing');
console.log('   CLIENT_SECRET:', process.env.GMAIL_CLIENT_SECRET ? '✓ Set' : '✗ Missing');
console.log('   REFRESH_TOKEN:', process.env.GMAIL_REFRESH_TOKEN ? `✓ Set (${process.env.GMAIL_REFRESH_TOKEN.length} chars)` : '✗ Missing');
console.log('   USER EMAIL:', process.env.YOUR_EMAIL || '(not set)');
console.log('');

if (!process.env.GMAIL_REFRESH_TOKEN) {
    console.log('❌ No refresh token found. Please reconnect Gmail.');
    process.exit(1);
}

oauth2Client.setCredentials({
    refresh_token: process.env.GMAIL_REFRESH_TOKEN,
});

console.log('2. Testing token refresh...');
try {
    const { credentials } = await oauth2Client.refreshAccessToken();
    console.log('   ✓ Successfully refreshed access token');
    console.log('   Access token expires:', new Date(credentials.expiry_date).toISOString());
    console.log('');
} catch (error) {
    console.log('   ✗ Failed to refresh token');
    console.log('   Error:', error.message);
    console.log('');
    console.log('❌ The refresh token is invalid or expired.');
    console.log('   Please disconnect and reconnect Gmail in the app settings.');
    process.exit(1);
}

console.log('3. Testing Gmail API access...');
try {
    const gmail = google.gmail({ version: 'v1', auth: oauth2Client });
    const profile = await gmail.users.getProfile({ userId: 'me' });
    console.log('   ✓ Gmail API accessible');
    console.log('   Email:', profile.data.emailAddress);
    console.log('   Total messages:', profile.data.messagesTotal);
    console.log('');
} catch (error) {
    console.log('   ✗ Gmail API access failed');
    console.log('   Error:', error.message);
    console.log('');
}

console.log('4. Testing user info...');
try {
    const oauth2 = google.oauth2({ version: 'v2', auth: oauth2Client });
    const { data } = await oauth2.userinfo.get();
    console.log('   ✓ User info accessible');
    console.log('   Email:', data.email);
    console.log('   Name:', data.name);
    console.log('');
} catch (error) {
    console.log('   ✗ User info failed');
    console.log('   Error:', error.message);
    console.log('');
}

console.log('=== Diagnostics Complete ===');
