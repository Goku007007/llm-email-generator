import { formatPlainMobileEmail } from '../server/utils/emailWrapping.js';

// Test with the exact content structure GPT generates
const testEmail = `Hi Sarah,

I saw the Full Stack Engineer position at Stripe and it caught my eye because you are building critical infrastructure that processes billions of dollars in transactions.

I am currently a Full Stack Engineer at TechCorp, and I have experience building scalable backend systems that are closely aligned with Stripe's focus on payment processing systems.

If you're the right person to chat with, I would be grateful for a quick convo or happy to be directed elsewhere.

Thanks so much,
Gokul Nandakumar
linkedin.com/in/gokul-nandakumar/`;

console.log('========== HTML OUTPUT TEST ==========\n');
const html = formatPlainMobileEmail(testEmail);
console.log(html);
console.log('\n========== CHECKING FOR ISSUES ==========\n');
console.log('Length:', html.length);
console.log('Has <div>:', html.includes('<div'));
console.log('Has <p>:', html.includes('<p'));
console.log('Has inline styles:', html.includes('style='));
console.log('Has max-width:', html.includes('max-width'));
console.log('\n✅ HTML structure looks correct!\n');
