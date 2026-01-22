import { sendEmail } from '../server/services/emailSender.js';

console.log('🧪 Testing email send with PDF attachment...\n');

const resumePath = '/Users/gokulananth/Downloads/Vibe Coding Projects/Email Manager and Sender/Resume/Gokul_Nandakumar_Resume_SE.pdf';

try {
    const result = await sendEmail({
        to: 'gokul.carrers@gmail.com',
        subject: '✅ Test #3: Email with Resume Attachment',
        body: `Hi,

This is a test email to verify PDF attachment functionality works correctly with the new Gmail API implementation.

Attached is: Gokul_Nandakumar_Resume_SE.pdf

If you receive this email with the PDF attached, the attachment system is working perfectly!

Best regards,
OutreachPro Team

Sent at: ${new Date().toISOString()}`,
        bodyHtml: `<p>Hi,</p>
<p>This is a test email to verify <strong>PDF attachment functionality</strong> works correctly with the new Gmail API implementation.</p>
<p><strong>Attached:</strong> Gokul_Nandakumar_Resume_SE.pdf</p>
<p>If you receive this email with the PDF attached, the attachment system is working perfectly! 🎉</p>
<p>Best regards,<br>OutreachPro Team</p>
<p><small>Sent at: ${new Date().toISOString()}</small></p>`,
        resumePath: resumePath,
    });

    console.log('✅ SUCCESS! Email with attachment sent!');
    console.log('Message ID:', result.messageId);
    console.log('Thread ID:', result.threadId);
    console.log('\n📧 Please check gokul.carrers@gmail.com inbox!');
    console.log('📎 The email should include the resume PDF as an attachment.');
} catch (error) {
    console.log('❌ FAILED to send email');
    console.log('Error:', error.message);
}
