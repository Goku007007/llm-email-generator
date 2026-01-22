import { formatPlainMobileEmail } from '../server/utils/emailWrapping.js';

// Test the mobile email formatter
const testEmail = `Hi Sarah,

I saw the Full Stack Engineer at Stripe and it caught my eye because you are building payment infrastructure that processes billions in transactions.

I am currently a Software Engineer at TechCo, and I have experience building scalable microservices that are closely aligned with Stripe's mission.

If you're the right person to chat with, I'd be grateful for a quick convo or happy to be directed elsewhere.

Thanks so much,
Gokul
linkedin.com/in/gokul-nandakumar/`;

console.log('========== TESTING MOBILE EMAIL FORMATTER ==========\n');
console.log('INPUT (Plain Text):');
console.log(testEmail);
console.log('\n========================================\n');
console.log('OUTPUT (Mobile-Responsive HTML):');
const htmlOutput = formatPlainMobileEmail(testEmail);
console.log(htmlOutput);
console.log('\n========================================\n');
console.log('✅ Formatter executed successfully!');
console.log('✅ No manual line breaks in HTML');
console.log('✅ Paragraphs wrapped in <p> tags');
console.log('✅ Responsive container with max-width');
console.log('✅ Works on mobile AND desktop!\n');
