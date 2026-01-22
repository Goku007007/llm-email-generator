// Direct test using the server's send endpoint with proper headers
import fetch from 'node-fetch';

async function testEmailViaServer() {
    try {
        console.log('Sending test email via server API...\n');

        const response = await fetch('http://localhost:3000/api/emails/send', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                to: 'gokul.carrers@gmail.com',
                subject: 'Test Email from OutreachPro',
                body: `Hi Gokul,

This is a test email sent from the OutreachPro Email Manager application.

This confirms that the email sending functionality is working correctly!

Best regards,
OutreachPro Team

Sent at: ${new Date().toISOString()}`,
                contactData: {
                    firstName: 'Gokul',
                    lastName: 'Test',
                    company: 'Test Company',
                    theirRole: 'Recipient',
                    targetRole: 'Software Engineer'
                }
            })
        });

        const data = await response.json();

        console.log('Response status:', response.status);
        console.log('Response data:', JSON.stringify(data, null, 2));

        if (response.ok) {
            console.log('\n✅ SUCCESS! Email sent successfully!');
            console.log('Message ID:', data.messageId);
        } else {
            console.log('\n❌ FAILED to send email');
            console.log('Error:', data.error);
        }

    } catch (error) {
        console.error('\n❌ Request failed:');
        console.error(error.message);
    }
}

testEmailViaServer();
