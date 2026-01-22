import { formatPlainMobileEmail } from '../server/utils/emailWrapping.js';

const testEmail = `Hi Sarah,

I saw the Full Stack Engineer position at Stripe and it caught my eye because you are building critical infrastructure that processes billions of dollars in transactions.

I am currently a Full Stack Engineer at TechCo, and I have experience building scalable backend systems that are closely aligned with Stripe's focus on payment processing systems.

If you're the right person to chat with, I would be grateful for a quick convo or happy to be directed elsewhere.

Thanks so much,
Gokul Nandakumar
linkedin.com/in/gokul-nandakumar/`;

console.log('========== TESTING SIGNATURE LINE BREAKS ==========\n');
const html = formatPlainMobileEmail(testEmail);
console.log(html);
console.log('\n========== VERIFICATION ==========\n');
console.log('✅ Check that the signature has <br> tags:');
console.log('   "Thanks so much,<br>Gokul Nandakumar<br>linkedin.com..."');
console.log('\n✅ This will render as:');
console.log('   Thanks so much,');
console.log('   Gokul Nandakumar');
console.log('   linkedin.com/in/gokul-nandakumar/');
