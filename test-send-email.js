// Test script to send an email to gokul.carrers@gmail.com

const testEmail = async () => {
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

    if (response.ok) {
        console.log('✅ Email sent successfully!');
        console.log('Message ID:', data.messageId);
    } else {
        console.error('❌ Failed to send email:');
        console.error('Error:', data.error);
    }

    return data;
};

testEmail().catch(console.error);
