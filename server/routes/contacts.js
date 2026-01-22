import { Router } from 'express';
import { prisma } from '../index.js';
import { findEmail } from '../services/emailFinder.js';

const router = Router();

// Get all contacts with optional filters
router.get('/', async (req, res) => {
    try {
        const { status, search, limit = 50, offset = 0 } = req.query;

        const where = {};
        if (status) where.status = status;
        if (search) {
            where.OR = [
                { name: { contains: search } },
                { company: { contains: search } },
                { role: { contains: search } },
            ];
        }

        const [contacts, total] = await Promise.all([
            prisma.contact.findMany({
                where,
                orderBy: { createdAt: 'desc' },
                take: parseInt(limit),
                skip: parseInt(offset),
                include: {
                    emails: {
                        orderBy: { createdAt: 'desc' },
                        take: 1,
                    },
                },
            }),
            prisma.contact.count({ where }),
        ]);

        res.json({ contacts, total });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Get single contact
router.get('/:id', async (req, res) => {
    try {
        const contact = await prisma.contact.findUnique({
            where: { id: req.params.id },
            include: { emails: true },
        });

        if (!contact) {
            return res.status(404).json({ error: 'Contact not found' });
        }

        res.json(contact);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Create new contact
router.post('/', async (req, res) => {
    try {
        const { name, company, linkedIn, role, jobPostingUrl, jobDescription, notes } = req.body;

        if (!name || !company || !role) {
            return res.status(400).json({
                error: 'Name, company, and role are required'
            });
        }

        // Parse first and last name
        const nameParts = name.trim().split(/\s+/);
        const firstName = nameParts[0];
        const lastName = nameParts.length > 1 ? nameParts.slice(1).join(' ') : '';

        // Extract domain from company or LinkedIn
        let companyDomain = null;
        if (linkedIn) {
            // Try to extract company from LinkedIn URL
            const linkedInMatch = linkedIn.match(/linkedin\.com\/company\/([^\/]+)/);
            if (linkedInMatch) {
                companyDomain = linkedInMatch[1].replace(/-/g, '') + '.com';
            }
        }
        // If no LinkedIn company, try to guess domain from company name
        if (!companyDomain) {
            companyDomain = company.toLowerCase()
                .replace(/[^a-z0-9]/g, '')
                .slice(0, 20) + '.com';
        }

        const contact = await prisma.contact.create({
            data: {
                name,
                firstName,
                lastName,
                company,
                companyDomain,
                linkedIn,
                role,
                jobPostingUrl,
                jobDescription,
                notes,
                status: 'pending',
            },
        });

        res.status(201).json(contact);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Bulk create contacts (CSV import)
router.post('/bulk', async (req, res) => {
    try {
        const { contacts } = req.body;

        if (!Array.isArray(contacts) || contacts.length === 0) {
            return res.status(400).json({ error: 'Contacts array is required' });
        }

        const created = [];
        const errors = [];

        for (const c of contacts) {
            try {
                const nameParts = (c.name || '').trim().split(/\s+/);
                const firstName = nameParts[0] || '';
                const lastName = nameParts.length > 1 ? nameParts.slice(1).join(' ') : '';

                let companyDomain = (c.company || '').toLowerCase()
                    .replace(/[^a-z0-9]/g, '')
                    .slice(0, 20) + '.com';

                const contact = await prisma.contact.create({
                    data: {
                        name: c.name,
                        firstName,
                        lastName,
                        company: c.company,
                        companyDomain,
                        linkedIn: c.linkedIn || null,
                        role: c.role,
                        jobPostingUrl: c.jobPostingUrl || null,
                        jobDescription: c.jobDescription || null,
                        notes: c.notes || null,
                        status: 'pending',
                    },
                });
                created.push(contact);
            } catch (err) {
                errors.push({ contact: c, error: err.message });
            }
        }

        res.json({
            created: created.length,
            errors: errors.length,
            errorDetails: errors,
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Update contact
router.patch('/:id', async (req, res) => {
    try {
        const contact = await prisma.contact.update({
            where: { id: req.params.id },
            data: req.body,
        });
        res.json(contact);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Delete contact
router.delete('/:id', async (req, res) => {
    try {
        await prisma.contact.delete({
            where: { id: req.params.id },
        });
        res.json({ success: true });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Find email for a contact
router.post('/:id/find-email', async (req, res) => {
    try {
        const contact = await prisma.contact.findUnique({
            where: { id: req.params.id },
        });

        if (!contact) {
            return res.status(404).json({ error: 'Contact not found' });
        }

        if (!contact.firstName || !contact.companyDomain) {
            return res.status(400).json({
                error: 'Contact needs first name and company domain to find email'
            });
        }

        const result = await findEmail(
            contact.firstName,
            contact.lastName || '',
            contact.companyDomain
        );

        if (result.email) {
            await prisma.contact.update({
                where: { id: req.params.id },
                data: {
                    email: result.email,
                    emailConfidence: result.confidence,
                    status: 'email_found',
                },
            });
        }

        res.json(result);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Discover contacts at a company (Auto-Find mode)
router.post('/discover', async (req, res) => {
    try {
        const { company, targetRole, jobDescription, maxContacts = 3 } = req.body;

        if (!company || !targetRole) {
            return res.status(400).json({ error: 'Company and target role are required' });
        }

        // Import auto-discovery service
        const { discoverContacts } = await import('../services/autoDiscovery.js');

        const contacts = await discoverContacts({
            company,
            targetRole,
            jobDescription,
            maxContacts: parseInt(maxContacts),
        });

        // Get resume text from the Resume table (new system)  
        let resumeText = null;
        const activeResume = await prisma.resume.findFirst({
            where: { isActive: true },
            orderBy: { updatedAt: 'desc' },
        });

        if (activeResume) {
            resumeText = activeResume.textContent;
        } else {
            // Fallback to settings (old system)
            const settings = await prisma.settings.findUnique({
                where: { id: 'settings' },
            });
            resumeText = settings?.resumeText;
        }

        // Get settings for customPrompt
        const settings = await prisma.settings.findUnique({
            where: { id: 'settings' },
        });

        // Create contacts in database AND generate emails
        const createdContacts = [];
        const createdEmails = [];

        for (const contact of contacts) {
            try {
                // Create contact
                const created = await prisma.contact.create({
                    data: {
                        name: contact.name,
                        firstName: contact.firstName || contact.name.split(' ')[0],
                        lastName: contact.lastName || contact.name.split(' ').slice(1).join(' ') || null,
                        company,
                        linkedIn: contact.linkedInUrl,
                        email: contact.email,
                        emailConfidence: contact.emailConfidence,
                        role: contact.role,
                        targetRole,
                        jobDescription,
                        source: 'auto-discovery',
                        status: contact.email ? 'email_found' : 'pending',
                    },
                });
                createdContacts.push(created);

                // Generate email draft if contact has email and resume is available
                if (contact.email && resumeText) {
                    console.log(`  📝 Generating email for ${contact.name}...`);

                    const { composeEmail } = await import('../services/emailComposer.js');

                    const emailResult = await composeEmail({
                        contactName: contact.name,
                        contactRole: contact.role,
                        contactEmail: contact.email,
                        company,
                        targetRole,
                        jobDescription: jobDescription || '',
                        resumeText,
                        senderName: settings?.yourName,
                        senderLinkedIn: settings?.yourLinkedIn,
                    });

                    // Create email draft
                    const email = await prisma.email.create({
                        data: {
                            contactId: created.id,
                            subject: emailResult.subject,
                            body: emailResult.body,
                            bodyHtml: emailResult.bodyHtml,
                            status: 'draft',
                        },
                    });

                    createdEmails.push(email);

                    // Update contact status
                    await prisma.contact.update({
                        where: { id: created.id },
                        data: { status: 'draft_ready' },
                    });

                    console.log(`  ✓ Email draft created for ${contact.name}`);
                } else if (!resumeText) {
                    console.warn(`  ⚠️  Skipping email generation - no resume uploaded`);
                }

            } catch (err) {
                console.error('Failed to create contact or email:', err.message);
            }
        }

        res.json({
            contacts: createdContacts,
            emails: createdEmails,
            found: contacts.length,
            created: createdContacts.length,
            emailsGenerated: createdEmails.length,
        });
    } catch (err) {
        console.error('Discovery error:', err);
        res.status(500).json({ error: err.message });
    }
});

// Find email for a person (Manual mode - doesn't require existing contact)
router.post('/find-email', async (req, res) => {
    try {
        const { firstName, lastName, company, linkedIn } = req.body;

        if (!firstName || !company) {
            return res.status(400).json({ error: 'First name and company are required' });
        }

        const result = await findEmail({
            firstName,
            lastName: lastName || '',
            company,
            linkedInUrl: linkedIn,
        });

        res.json(result);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// ============================================
// DUPLICATE CHECKING
// ============================================

// Check if email already exists in database
router.post('/check-duplicate', async (req, res) => {
    try {
        const { email, name, company } = req.body;

        // Check by exact email match
        if (email) {
            const byEmail = await prisma.contact.findFirst({
                where: { email: email.toLowerCase() },
            });

            if (byEmail) {
                return res.json({
                    isDuplicate: true,
                    reason: 'email_exists',
                    existingContact: {
                        id: byEmail.id,
                        name: byEmail.name,
                        company: byEmail.company,
                        status: byEmail.status,
                        email: byEmail.email,
                    },
                    message: `Already reached out to ${byEmail.name} at ${byEmail.company} (${byEmail.status})`,
                });
            }
        }

        // Check by name + company combination
        if (name && company) {
            const byNameCompany = await prisma.contact.findFirst({
                where: {
                    name: { contains: name, mode: 'insensitive' },
                    company: { contains: company, mode: 'insensitive' },
                },
            });

            if (byNameCompany) {
                return res.json({
                    isDuplicate: true,
                    reason: 'name_company_match',
                    existingContact: {
                        id: byNameCompany.id,
                        name: byNameCompany.name,
                        company: byNameCompany.company,
                        status: byNameCompany.status,
                        email: byNameCompany.email,
                    },
                    message: `Already have ${byNameCompany.name} from ${byNameCompany.company} in database`,
                });
            }
        }

        res.json({ isDuplicate: false });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Batch check for duplicates
router.post('/check-duplicates-batch', async (req, res) => {
    try {
        const { emails } = req.body;

        if (!Array.isArray(emails)) {
            return res.status(400).json({ error: 'emails array required' });
        }

        const normalizedEmails = emails.map(e => e.toLowerCase());

        const existingContacts = await prisma.contact.findMany({
            where: { email: { in: normalizedEmails } },
            select: { email: true, name: true, company: true, status: true },
        });

        const duplicates = existingContacts.map(c => c.email);

        res.json({
            total: emails.length,
            duplicates: duplicates.length,
            duplicateEmails: duplicates,
            existingContacts,
            safeToContact: emails.filter(e => !duplicates.includes(e.toLowerCase())),
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

export default router;
