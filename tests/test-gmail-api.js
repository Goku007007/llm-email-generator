import { sendEmailViaAPI } from '../server/services/emailSenderGmailAPI.js';

console.log('🧪 Testing email send via Gmail API...\n');

try {
    const result = await sendEmailViaAPI({
        to: 'gokul.carrers@gmail.com',
        subject: 'Test Email from OutreachPro (Gmail API)',
        body: `Hi Gokul,

This is a test email sent from OutreachPro using Gmail API directly (not SMTP).

If you receive this, it confirms the email sending is working!

Best regards,
OutreachPro Team

Sent at: ${new Date().toISOString()}`,
        bodyHtml: `<p>Hi Gokul,</p>
<p>This is a test email sent from <strong>OutreachPro</strong> using <em>Gmail API</em> directly (not SMTP).</p>
<p>If you receive this, it confirms the email sending is working! 🎉</p>
<p>Best regards,<br>OutreachPro Team</p>
<p><small>Sent at: ${new Date().toISOString()}</small></p>`,
    });

    console.log('✅ SUCCESS! Email sent via Gmail API');
    console.log('Message ID:', result.messageId);
    console.log('Thread ID:', result.threadId);
    console.log('\n📧 Please check gokul.carrers@gmail.com inbox!');
} catch (error) {
    console.log('❌ FAILED to send email');
    console.log('Error:', error.message);
}
