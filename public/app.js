/**
 * EMAIL OUTREACH MANAGER - Frontend Application
 * Handles all UI interactions and API communication
 */

// ============================================
// CONFIGURATION
// ============================================
const API_BASE = '/api';
let currentPage = 'dashboard';
let selectedResume = null;
let contacts = [];
let emails = [];
let resumes = [];
// Email Generator mode: 'ai' or 'manual'
let emailGeneratorMode = 'ai';
// Remember last scheduled time for convenience (persisted in localStorage)
let lastScheduledDate = localStorage.getItem('lastScheduledDate') || null;
let lastScheduledTime = localStorage.getItem('lastScheduledTime') || '09:00';

// Helper function to get human-readable status labels
function getStatusLabel(status) {
    const labels = {
        'draft': 'Draft',
        'scheduled': 'Scheduled',
        'sending': 'Sending...',
        'sent': 'Sent',
        'failed': 'Failed'
    };
    return labels[status] || status.charAt(0).toUpperCase() + status.slice(1);
}

// Helper function to format scheduled time for display on buttons
function formatScheduledTime(isoString) {
    const date = new Date(isoString);
    const options = { month: 'short', day: 'numeric' };
    const dateStr = date.toLocaleDateString('en-US', options);
    const timeStr = date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true });
    return `${dateStr}, ${timeStr}`;
}

/**
 * Get smart schedule defaults based on current time
 * - If it's after 5 PM (17:00), suggest tomorrow at 9 AM
 * - Otherwise, use the last scheduled date/time or default to tomorrow
 */
function getSmartScheduleDefaults() {
    const now = new Date();
    const currentHour = now.getHours();
    const isAfter5PM = currentHour >= 17;

    // Calculate tomorrow's date
    const tomorrow = new Date(now);
    tomorrow.setDate(tomorrow.getDate() + 1);
    const tomorrowStr = tomorrow.toISOString().split('T')[0];

    // Calculate today's date
    const todayStr = now.toISOString().split('T')[0];

    let defaultDate;
    let defaultTime;
    let suggestion = null;

    if (isAfter5PM) {
        // After 5 PM: always suggest tomorrow at 9 AM
        defaultDate = tomorrowStr;
        defaultTime = '09:00';
        suggestion = "It's after 5 PM - suggesting tomorrow at 9 AM for better engagement.";
    } else {
        // Before 5 PM: use last scheduled date/time or default to tomorrow
        defaultDate = lastScheduledDate || tomorrowStr;
        defaultTime = lastScheduledTime || '09:00';

        // If saved date is in the past, reset to tomorrow
        if (lastScheduledDate && lastScheduledDate < todayStr) {
            defaultDate = tomorrowStr;
        }
    }

    return { defaultDate, defaultTime, suggestion, minDate: todayStr };
}

/**
 * Validate that the selected date/time is not in the past
 * Returns an error message if invalid, null if valid
 */
function validateScheduleDateTime(date, time) {
    const scheduledAt = new Date(`${date}T${time}`);
    const now = new Date();

    if (scheduledAt <= now) {
        return 'Cannot schedule email for a past date/time. Please select a future date and time.';
    }

    return null;
}

// ============================================
// INITIALIZATION
// ============================================
document.addEventListener('DOMContentLoaded', () => {
    initNavigation();
    initForms();
    loadDashboard();
    loadResumes();
    checkGmailStatus();
});

// ============================================
// NAVIGATION
// ============================================
function initNavigation() {
    document.querySelectorAll('.nav-item').forEach(item => {
        item.addEventListener('click', () => {
            const page = item.dataset.page;
            navigateTo(page);
        });
    });
}

function navigateTo(page) {
    // Update nav
    document.querySelectorAll('.nav-item').forEach(item => {
        item.classList.toggle('active', item.dataset.page === page);
    });

    // Update pages
    document.querySelectorAll('.page').forEach(p => {
        p.classList.toggle('active', p.id === `page-${page}`);
    });

    // Update title
    const titles = {
        'dashboard': 'Dashboard',
        'auto-find': 'Auto Find & Reach',
        'manual': 'Manual Outreach',
        'email-generator': 'Email Generator',
        'queue': 'Email Queue',
        'followups': 'Follow-up Review',
        'contacts': 'Contacts',
        'data': 'Email Analytics',
        'reminders': 'Reminders',
        'resumes': 'Resumes',
        'settings': 'Settings',
    };
    document.getElementById('page-title').textContent = titles[page] || 'Dashboard';

    currentPage = page;

    // Load page-specific data
    if (page === 'contacts') loadContacts();
    if (page === 'queue') loadQueue();
    if (page === 'settings') loadSettings();
    if (page === 'followups') loadFollowUps();
    if (page === 'reminders') loadReminders();
    if (page === 'data') loadAnalytics();
}

// ============================================
// FORMS
// ============================================
function initForms() {
    // Auto Find Form
    document.getElementById('auto-find-form')?.addEventListener('submit', handleAutoFind);

    // Manual Form
    document.getElementById('manual-form')?.addEventListener('submit', handleManualOutreach);

    // Resume selectors
    document.querySelectorAll('.resume-option').forEach(option => {
        option.addEventListener('click', () => selectResume(option));
    });

    // Queue filters
    document.querySelectorAll('.filter-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            filterQueue(btn.dataset.filter);
        });
    });
}

function selectResume(option) {
    const container = option.closest('.resume-selector');
    container.querySelectorAll('.resume-option').forEach(o => o.classList.remove('selected'));
    option.classList.add('selected');
    selectedResume = option.dataset.id;
}

// ============================================
// DASHBOARD
// ============================================
async function loadDashboard() {
    try {
        // Load stats
        const statsResponse = await fetch(`${API_BASE}/stats`);
        if (statsResponse.ok) {
            const stats = await statsResponse.json();
            updateStats(stats);
        }

        // Load scheduler status
        const schedulerResponse = await fetch(`${API_BASE}/stats/scheduler`);
        if (schedulerResponse.ok) {
            const scheduler = await schedulerResponse.json();
            updateSchedulerStatus(scheduler);
        }
    } catch (error) {
        console.error('Failed to load dashboard:', error);
    }
}

function updateStats(stats) {
    document.getElementById('stat-sent').textContent = stats.emailsSentToday || 0;
    document.getElementById('stat-queued').textContent = stats.scheduledEmails || 0;
    document.getElementById('stat-replies').textContent = stats.replies || 0;
    document.getElementById('stat-interviews').textContent = stats.interviews || 0;

    // Update progress bar
    const limit = stats.currentLimit || 40;
    const sent = stats.emailsSentToday || 0;
    const percentage = Math.min((sent / limit) * 100, 100);

    document.getElementById('progress-fill').style.width = `${percentage}%`;
    document.getElementById('progress-text').textContent = `${sent}/${limit}`;
}

function updateSchedulerStatus(scheduler) {
    document.getElementById('warmup-day').textContent = scheduler.warmupDay || 1;
    document.getElementById('current-limit').textContent = scheduler.currentLimit || 40;

    const warmupPercentage = ((scheduler.warmupDay || 1) / 35) * 100;
    document.getElementById('warmup-fill').style.width = `${warmupPercentage}%`;
}

// ============================================
// AUTO FIND
// ============================================
async function handleAutoFind(e) {
    e.preventDefault();

    const company = document.getElementById('af-company').value.trim();
    const role = document.getElementById('af-role').value.trim();
    const jobDesc = document.getElementById('af-job-desc').value.trim();

    if (!company || !role) {
        showToast('Please fill in company and role', 'error');
        return;
    }

    const submitBtn = e.target.querySelector('button[type="submit"]');
    submitBtn.disabled = true;
    submitBtn.textContent = '🔍 Searching...';

    try {
        const response = await fetch(`${API_BASE}/contacts/discover`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ company, targetRole: role, jobDescription: jobDesc }),
        });

        if (!response.ok) throw new Error('Discovery failed');

        const result = await response.json();
        displayAutoFindResults(result.contacts || []);
        showToast(`Found ${result.contacts?.length || 0} contacts`, 'success');

    } catch (error) {
        console.error('Auto find error:', error);
        showToast('Failed to find contacts. Try again.', 'error');
    } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = '🔍 Find Contacts & Generate Emails';
    }
}

function displayAutoFindResults(foundContacts) {
    const resultsDiv = document.getElementById('auto-find-results');
    const contactsDiv = document.getElementById('contacts-found');

    if (foundContacts.length === 0) {
        contactsDiv.innerHTML = '<p class="no-results">No contacts found. Try a different search.</p>';
    } else {
        contactsDiv.innerHTML = foundContacts.map((contact, i) => `
      <div class="contact-found-card">
        <input type="checkbox" id="contact-${i}" checked>
        <label for="contact-${i}">
          <strong>${contact.name || 'Unknown'}</strong>
          <span class="contact-role">${contact.role || ''}</span>
          <span class="contact-email">${contact.email || 'Email not found'}</span>
          ${contact.emailConfidence ? `<span class="confidence">${contact.emailConfidence}% confidence</span>` : ''}
        </label>
      </div>
    `).join('');
    }

    resultsDiv.style.display = 'block';
}

// ============================================
// MANUAL OUTREACH
// ============================================
async function handleManualOutreach(e) {
    e.preventDefault();

    const firstName = document.getElementById('m-first-name').value.trim();
    const lastName = document.getElementById('m-last-name').value.trim();
    const company = document.getElementById('m-company').value.trim();
    const theirRole = document.getElementById('m-their-role').value.trim();
    const linkedIn = document.getElementById('m-linkedin').value.trim();
    const targetRole = document.getElementById('m-target-role').value.trim();
    const jobDesc = document.getElementById('m-job-desc').value.trim();

    if (!firstName || !lastName || !company || !targetRole) {
        showToast('Please fill in required fields', 'error');
        return;
    }

    const submitBtn = e.target.querySelector('button[type="submit"]');
    submitBtn.disabled = true;
    submitBtn.textContent = '📧 Finding email...';

    try {
        // Step 1: Find email
        const findResponse = await fetch(`${API_BASE}/contacts/find-email`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ firstName, lastName, company, linkedIn }),
        });

        if (!findResponse.ok) throw new Error('Email discovery failed');

        const emailResult = await findResponse.json();

        if (!emailResult.email) {
            showToast('Could not find email. Please enter manually.', 'warning');
            return;
        }

        submitBtn.textContent = '✍️ Generating email...';

        // Step 2: Generate email
        const composeResponse = await fetch(`${API_BASE}/emails/compose`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                contactName: `${firstName} ${lastName}`,
                contactRole: theirRole,
                company,
                targetRole,
                jobDescription: jobDesc,
                resumeId: selectedResume,
            }),
        });

        if (!composeResponse.ok) throw new Error('Email composition failed');

        const emailContent = await composeResponse.json();

        // Display preview
        displayEmailPreview({
            to: emailResult.email,
            confidence: emailResult.confidence,
            subject: emailContent.subject,
            body: emailContent.body,
            bodyHtml: emailContent.bodyHtml,  // Include mobile-responsive HTML
            contactData: { firstName, lastName, company, theirRole, targetRole },
        });

        showToast('Email generated! Review and schedule.', 'success');

    } catch (error) {
        console.error('Manual outreach error:', error);
        showToast('Something went wrong. Please try again.', 'error');
    } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = '📧 Find Email & Generate Message';
    }
}

function displayEmailPreview(data) {
    const previewDiv = document.getElementById('manual-preview');

    document.getElementById('preview-to').textContent = `To: ${data.to}`;
    document.getElementById('preview-confidence').textContent = `${data.confidence}% confidence`;
    document.getElementById('preview-subject').textContent = data.subject;
    document.getElementById('preview-body').textContent = data.body;

    // Store data for scheduling
    previewDiv.dataset.email = JSON.stringify(data);
    previewDiv.dataset.reviewed = 'false'; // Email needs review
    previewDiv.style.display = 'block';

    // Update UI to show review required state
    updatePreviewReviewState(false);

    // Scroll to preview
    previewDiv.scrollIntoView({ behavior: 'smooth' });

    // Show review reminder
    showToast('📖 Please review the email below and click "Looks Good" to proceed', 'info');
}

function updatePreviewReviewState(isReviewed) {
    const previewDiv = document.getElementById('manual-preview');
    const actionsDiv = document.querySelector('.preview-actions');

    if (!actionsDiv) return;

    if (isReviewed) {
        // Email has been reviewed - show full action buttons
        actionsDiv.innerHTML = `
            <button class="btn btn-secondary" onclick="regenerateEmail()">🔄 Regenerate</button>
            <button class="btn btn-secondary" onclick="editEmail()">✏️ Edit</button>
            <button class="btn btn-secondary" onclick="reviewEmail()">🔍 AI Review</button>
            <button class="btn btn-primary" onclick="scheduleEmail()">📅 Schedule</button>
            <button class="btn btn-success" onclick="sendNow()">📤 Send Now</button>
        `;
        previewDiv.dataset.reviewed = 'true';
    } else {
        // Email needs review - show prominent review button
        actionsDiv.innerHTML = `
            <div style="display:flex;flex-direction:column;gap:12px;width:100%;">
                <div style="background:rgba(245,158,11,0.15);border:1px solid rgba(245,158,11,0.3);border-radius:8px;padding:16px;text-align:center;">
                    <span style="color:#f59e0b;font-weight:600;">⚠️ Please review the email above carefully</span>
                    <p style="color:var(--text-secondary);font-size:13px;margin:8px 0 0;">Check the subject, body, and recipient before proceeding</p>
                </div>
                <div style="display:flex;gap:12px;justify-content:center;">
                    <button class="btn btn-secondary" onclick="regenerateEmail()">🔄 Regenerate</button>
                    <button class="btn btn-secondary" onclick="editEmail()">✏️ Edit</button>
                    <button class="btn btn-success btn-lg" onclick="confirmEmailReviewed()" style="padding:12px 32px;font-size:16px;">
                        ✓ Looks Good - Proceed
                    </button>
                </div>
            </div>
        `;
    }
}

function confirmEmailReviewed() {
    const previewDiv = document.getElementById('manual-preview');
    previewDiv.dataset.reviewed = 'true';
    updatePreviewReviewState(true);
    showToast('✅ Email confirmed! You can now schedule or send.', 'success');
}

// ============================================
// EMAIL ACTIONS
// ============================================
async function scheduleEmail() {
    const previewDiv = document.getElementById('manual-preview');
    const data = JSON.parse(previewDiv.dataset.email || '{}');

    if (!data.to) {
        showToast('No email to schedule', 'error');
        return;
    }

    // Get smart schedule defaults (handles after 5 PM logic)
    const { defaultDate, defaultTime, suggestion, minDate } = getSmartScheduleDefaults();

    openModal('📅 Schedule Email', `
    <form id="schedule-form">
      ${suggestion ? `<div style="background:rgba(59,130,246,0.15);border:1px solid rgba(59,130,246,0.3);border-radius:8px;padding:12px;margin-bottom:16px;"><span style="color:#60a5fa;font-size:13px;">💡 ${suggestion}</span></div>` : ''}
      <div class="form-group">
        <label for="schedule-date">Date</label>
        <input type="date" id="schedule-date" value="${defaultDate}" min="${minDate}" required style="width:100%;padding:12px;border-radius:8px;border:1px solid var(--border);background:var(--bg-tertiary);color:var(--text-primary);">
      </div>
      <div class="form-group">
        <label for="schedule-time">Time</label>
        <input type="time" id="schedule-time" value="${defaultTime}" required style="width:100%;padding:12px;border-radius:8px;border:1px solid var(--border);background:var(--bg-tertiary);color:var(--text-primary);">
      </div>
      <p style="color:var(--text-muted);font-size:13px;margin:12px 0;">Email will be sent at this time during business hours.</p>
      <div id="schedule-error" style="display:none;background:rgba(239,68,68,0.15);border:1px solid rgba(239,68,68,0.3);border-radius:8px;padding:12px;margin-bottom:12px;"><span style="color:#f87171;font-size:13px;"></span></div>
      <div style="display:flex;gap:12px;margin-top:20px;">
        <button type="button" class="btn btn-secondary" onclick="closeModal()" style="flex:1;">Cancel</button>
        <button type="submit" class="btn btn-primary" style="flex:1;">📅 Schedule</button>
      </div>
    </form>
  `);

    document.getElementById('schedule-form').addEventListener('submit', async (e) => {
        e.preventDefault();

        const date = document.getElementById('schedule-date').value;
        const time = document.getElementById('schedule-time').value;

        // Validate the selected date/time is not in the past
        const validationError = validateScheduleDateTime(date, time);
        if (validationError) {
            const errorDiv = document.getElementById('schedule-error');
            errorDiv.style.display = 'block';
            errorDiv.querySelector('span').textContent = '⚠️ ' + validationError;
            return;
        }

        const scheduledAt = new Date(`${date}T${time}`);

        // Remember this time for next scheduling (persist to localStorage)
        lastScheduledDate = date;
        lastScheduledTime = time;
        localStorage.setItem('lastScheduledDate', date);
        localStorage.setItem('lastScheduledTime', time);

        try {
            const response = await fetch(`${API_BASE}/emails/schedule`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    to: data.to,
                    subject: data.subject,
                    body: data.body,
                    bodyHtml: data.bodyHtml,  // Include mobile-responsive HTML
                    contactData: data.contactData,
                    scheduledAt: scheduledAt.toISOString(),
                }),
            });

            if (!response.ok) throw new Error('Scheduling failed');

            showToast(`Email scheduled for ${date} at ${time}!`, 'success');
            closeModal();
            previewDiv.style.display = 'none';
            document.getElementById('manual-form').reset();
            loadDashboard();
        } catch (error) {
            console.error('Schedule error:', error);
            showToast('Failed to schedule email', 'error');
        }
    });
}

async function sendNow() {
    const previewDiv = document.getElementById('manual-preview');
    const data = JSON.parse(previewDiv.dataset.email || '{}');

    if (!data.to) {
        showToast('No email to send', 'error');
        return;
    }

    if (!confirm('Send this email right now?')) return;

    try {
        const response = await fetch(`${API_BASE}/emails/send`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                to: data.to,
                subject: data.subject,
                body: data.body,
                bodyHtml: data.bodyHtml,  // Include mobile-responsive HTML
                contactData: data.contactData,
            }),
        });

        if (!response.ok) throw new Error('Sending failed');

        showToast('Email sent!', 'success');
        previewDiv.style.display = 'none';
        document.getElementById('manual-form').reset();

        loadDashboard();

    } catch (error) {
        console.error('Send error:', error);
        showToast('Failed to send email', 'error');
    }
}

function regenerateEmail() {
    showToast('Regenerating email...', 'info');
    // Re-submit the form
    document.getElementById('manual-form').dispatchEvent(new Event('submit'));
}

function editEmail() {
    const bodyEl = document.getElementById('preview-body');
    const currentText = bodyEl.textContent;

    // Replace with textarea
    bodyEl.innerHTML = `<textarea id="edit-body" style="width:100%;height:200px;background:var(--bg-tertiary);color:var(--text-primary);border:1px solid var(--border);border-radius:8px;padding:12px;font-family:inherit;font-size:14px;">${currentText}</textarea>`;

    // Update the stored data when done
    document.getElementById('edit-body').addEventListener('blur', () => {
        const newText = document.getElementById('edit-body').value;
        bodyEl.textContent = newText;

        const previewDiv = document.getElementById('manual-preview');
        const data = JSON.parse(previewDiv.dataset.email || '{}');
        data.body = newText;
        previewDiv.dataset.email = JSON.stringify(data);
    });
}

// ============================================
// EMAIL GENERATOR (Manual Input)
// ============================================
async function handleEmailGenerator() {
    const recipientEmail = document.getElementById('eg-email').value.trim();
    const recipientName = document.getElementById('eg-name').value.trim();
    const company = document.getElementById('eg-company').value.trim();
    const theirRole = document.getElementById('eg-their-role').value.trim();
    const targetRole = document.getElementById('eg-target-role').value.trim();
    const jobDesc = document.getElementById('eg-job-desc').value.trim();

    // DEBUG: Log the selectedResume value
    console.log('🔍 DEBUG - selectedResume value:', selectedResume);
    console.log('🔍 DEBUG - selectedResume type:', typeof selectedResume);

    if (!recipientEmail || !recipientName || !company || !targetRole) {
        showToast('Please fill in all required fields', 'error');
        return;
    }

    const submitBtn = document.querySelector('#email-generator-form button[type="button"]');
    submitBtn.disabled = true;
    submitBtn.textContent = '✍️ Generating email...';

    try {
        // Step 1: Generate email using compose API (calls OpenAI)
        const composeResponse = await fetch(`${API_BASE}/emails/compose`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                contactName: recipientName,
                contactRole: theirRole,
                company,
                targetRole,
                jobDescription: jobDesc,
                resumeId: selectedResume,
            }),
        });

        if (!composeResponse.ok) throw new Error('Email composition failed');

        const emailContent = await composeResponse.json();

        submitBtn.textContent = '📋 Adding to queue...';

        // Step 2: Add to Email Queue as DRAFT using add-to-queue API
        const addToQueueResponse = await fetch(`${API_BASE}/emails/add-to-queue`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                to: recipientEmail,
                subject: emailContent.subject,
                body: emailContent.body,
                bodyHtml: emailContent.bodyHtml,  // Include mobile-responsive HTML
                resumeId: selectedResume,  // Include resume ID
                contactData: {
                    firstName: recipientName.split(' ')[0],
                    lastName: recipientName.split(' ').slice(1).join(' ') || '',
                    company: company,
                    theirRole: theirRole,
                    targetRole: targetRole,
                },
            }),
        });

        if (!addToQueueResponse.ok) throw new Error('Failed to add to queue');

        const queueResult = await addToQueueResponse.json();

        showToast('✅ Email added to queue as draft!', 'success');

        // Clear the form
        document.getElementById('email-generator-form').reset();

        // Navigate to Email Queue
        navigateTo('queue');

        // Reload dashboard stats
        loadDashboard();

    } catch (error) {
        console.error('Email generator error:', error);
        showToast('Something went wrong. Please try again.', 'error');
    } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = '✉️ Generate Email & Add to Queue';
    }
}

// Set the email generator mode (AI or Manual)
function setEmailGeneratorMode(mode) {
    emailGeneratorMode = mode;

    const aiModeFields = document.getElementById('ai-mode-fields');
    const manualEntryFields = document.getElementById('manual-entry-fields');
    const recipientNameField = document.querySelector('.ai-mode-field');
    const submitBtn = document.getElementById('eg-submit-btn');
    const pageDescription = document.getElementById('eg-page-description');

    // Update toggle button states
    document.querySelectorAll('#email-mode-toggle .mode-btn').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.mode === mode);
    });

    if (mode === 'manual') {
        // Manual mode: hide AI fields, show manual entry fields
        aiModeFields.style.display = 'none';
        manualEntryFields.style.display = 'block';
        if (recipientNameField) recipientNameField.style.display = 'none';
        submitBtn.textContent = '➕ Add to Email Queue';
        pageDescription.textContent = 'Enter the email details directly and add to your queue.';

        // Populate resume selector for manual entry
        populateResumeSelector('resume-selector-manual-entry');

        // Update required fields
        document.getElementById('eg-name').removeAttribute('required');
        document.getElementById('eg-subject').setAttribute('required', '');
        document.getElementById('eg-body').setAttribute('required', '');
    } else {
        // AI mode: show AI fields, hide manual entry fields
        aiModeFields.style.display = 'block';
        manualEntryFields.style.display = 'none';
        if (recipientNameField) recipientNameField.style.display = 'block';
        submitBtn.textContent = '✉️ Generate Email & Add to Queue';
        pageDescription.textContent = 'Manually enter all details to generate a personalized email. No auto-discovery.';

        // Update required fields
        document.getElementById('eg-name').setAttribute('required', '');
        document.getElementById('eg-subject').removeAttribute('required');
        document.getElementById('eg-body').removeAttribute('required');
    }
}

// Main submit handler that routes to the appropriate function based on mode
function handleEmailGeneratorSubmit() {
    if (emailGeneratorMode === 'manual') {
        handleManualEmailEntry();
    } else {
        handleEmailGenerator();
    }
}

// Handle manual email entry (no AI generation)
async function handleManualEmailEntry() {
    const recipientEmail = document.getElementById('eg-email').value.trim();
    const subject = document.getElementById('eg-subject').value.trim();
    const body = document.getElementById('eg-body').value.trim();

    if (!recipientEmail || !subject || !body) {
        showToast('Please fill in all required fields (Email, Subject, Content)', 'error');
        return;
    }

    // Basic email validation
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(recipientEmail)) {
        showToast('Please enter a valid email address', 'error');
        return;
    }

    const submitBtn = document.getElementById('eg-submit-btn');
    submitBtn.disabled = true;
    submitBtn.textContent = '📋 Adding to queue...';

    try {
        // Extract potential name from email (before @)
        const emailPrefix = recipientEmail.split('@')[0];
        const guessedName = emailPrefix
            .replace(/[._]/g, ' ')
            .split(' ')
            .map(word => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
            .join(' ');

        // Get selected resume from manual entry selector
        const manualEntryResumeSelector = document.getElementById('resume-selector-manual-entry');
        const selectedManualResume = manualEntryResumeSelector?.querySelector('.resume-option.selected')?.dataset.id || null;

        // Add directly to Email Queue as DRAFT
        // Note: bodyHtml is generated server-side using formatPlainMobileEmail for proper mobile formatting
        const response = await fetch(`${API_BASE}/emails/add-to-queue`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                to: recipientEmail,
                subject: subject,
                body: body,
                // bodyHtml omitted - server will format using formatPlainMobileEmail
                resumeId: selectedManualResume,  // Include selected resume
                contactData: {
                    firstName: guessedName.split(' ')[0] || 'Contact',
                    lastName: guessedName.split(' ').slice(1).join(' ') || '',
                    company: recipientEmail.split('@')[1]?.split('.')[0] || 'Unknown',
                    theirRole: '',
                    targetRole: '',
                },
            }),
        });

        if (!response.ok) throw new Error('Failed to add to queue');

        const result = await response.json();

        showToast('✅ Email added to queue!', 'success');

        // Clear the form
        document.getElementById('email-generator-form').reset();

        // Navigate to Email Queue
        navigateTo('queue');

        // Reload dashboard stats
        loadDashboard();

    } catch (error) {
        console.error('Manual email entry error:', error);
        showToast('Something went wrong. Please try again.', 'error');
    } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = '➕ Add to Email Queue';
    }
}

function displayGeneratorEmailPreview(data) {
    const previewDiv = document.getElementById('generator-preview');

    document.getElementById('generator-preview-to').textContent = `To: ${data.to}`;
    document.getElementById('generator-preview-subject').textContent = data.subject;
    document.getElementById('generator-preview-body').textContent = data.body;

    // Store data for scheduling/sending
    previewDiv.dataset.email = JSON.stringify(data);
    previewDiv.style.display = 'block';

    // Scroll to preview
    previewDiv.scrollIntoView({ behavior: 'smooth' });
}

function regenerateGeneratorEmail() {
    showToast('Regenerating email...', 'info');
    handleEmailGenerator();
}

function editGeneratorEmail() {
    const bodyEl = document.getElementById('generator-preview-body');
    const currentText = bodyEl.textContent;

    // Replace with textarea
    bodyEl.innerHTML = `<textarea id="edit-generator-body" style="width:100%;height:200px;background:var(--bg-tertiary);color:var(--text-primary);border:1px solid var(--border);border-radius:8px;padding:12px;font-family:inherit;font-size:14px;">${currentText}</textarea>`;

    // Update the stored data when done
    document.getElementById('edit-generator-body').addEventListener('blur', () => {
        const newText = document.getElementById('edit-generator-body').value;
        bodyEl.textContent = newText;

        const previewDiv = document.getElementById('generator-preview');
        const data = JSON.parse(previewDiv.dataset.email || '{}');
        data.body = newText;
        previewDiv.dataset.email = JSON.stringify(data);
    });
}

async function scheduleGeneratorEmail() {
    const previewDiv = document.getElementById('generator-preview');
    const data = JSON.parse(previewDiv.dataset.email || '{}');

    if (!data.to) {
        showToast('No email to schedule', 'error');
        return;
    }

    // Get smart schedule defaults (handles after 5 PM logic)
    const { defaultDate, defaultTime, suggestion, minDate } = getSmartScheduleDefaults();

    openModal('📅 Schedule Email', `
    <form id="schedule-generator-form">
      ${suggestion ? `<div style="background:rgba(59,130,246,0.15);border:1px solid rgba(59,130,246,0.3);border-radius:8px;padding:12px;margin-bottom:16px;"><span style="color:#60a5fa;font-size:13px;">💡 ${suggestion}</span></div>` : ''}
      <div class="form-group">
        <label for="schedule-generator-date">Date</label>
        <input type="date" id="schedule-generator-date" value="${defaultDate}" min="${minDate}" required style="width:100%;padding:12px;border-radius:8px;border:1px solid var(--border);background:var(--bg-tertiary);color:var(--text-primary);">
      </div>
      <div class="form-group">
        <label for="schedule-generator-time">Time</label>
        <input type="time" id="schedule-generator-time" value="${defaultTime}" required style="width:100%;padding:12px;border-radius:8px;border:1px solid var(--border);background:var(--bg-tertiary);color:var(--text-primary);">
      </div>
      <p style="color:var(--text-muted);font-size:13px;margin:12px 0;">Email will be sent at this time during business hours.</p>
      <div id="schedule-generator-error" style="display:none;background:rgba(239,68,68,0.15);border:1px solid rgba(239,68,68,0.3);border-radius:8px;padding:12px;margin-bottom:12px;"><span style="color:#f87171;font-size:13px;"></span></div>
      <div style="display:flex;gap:12px;margin-top:20px;">
        <button type="button" class="btn btn-secondary" onclick="closeModal()" style="flex:1;">Cancel</button>
        <button type="submit" class="btn btn-primary" style="flex:1;">📅 Schedule</button>
      </div>
    </form>
  `);

    document.getElementById('schedule-generator-form').addEventListener('submit', async (e) => {
        e.preventDefault();

        const date = document.getElementById('schedule-generator-date').value;
        const time = document.getElementById('schedule-generator-time').value;

        // Validate the selected date/time is not in the past
        const validationError = validateScheduleDateTime(date, time);
        if (validationError) {
            const errorDiv = document.getElementById('schedule-generator-error');
            errorDiv.style.display = 'block';
            errorDiv.querySelector('span').textContent = '⚠️ ' + validationError;
            return;
        }

        const scheduledAt = new Date(`${date}T${time}`);

        // Remember this time for next scheduling (persist to localStorage)
        lastScheduledDate = date;
        lastScheduledTime = time;
        localStorage.setItem('lastScheduledDate', date);
        localStorage.setItem('lastScheduledTime', time);

        try {
            const response = await fetch(`${API_BASE}/emails/schedule`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    to: data.to,
                    subject: data.subject,
                    body: data.body,
                    contactData: data.contactData,
                    scheduledAt: scheduledAt.toISOString(),
                }),
            });

            if (!response.ok) throw new Error('Scheduling failed');

            showToast(`Email scheduled for ${date} at ${time}!`, 'success');
            closeModal();
            previewDiv.style.display = 'none';
            document.getElementById('email-generator-form').reset();
            loadDashboard();
        } catch (error) {
            console.error('Schedule error:', error);
            showToast('Failed to schedule email', 'error');
        }
    });
}

async function sendGeneratorEmailNow() {
    const previewDiv = document.getElementById('generator-preview');
    const data = JSON.parse(previewDiv.dataset.email || '{}');

    if (!data.to) {
        showToast('No email to send', 'error');
        return;
    }

    if (!confirm('Send this email right now?')) return;

    try {
        const response = await fetch(`${API_BASE}/emails/send`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                to: data.to,
                subject: data.subject,
                body: data.body,
                contactData: data.contactData,
            }),
        });

        if (!response.ok) throw new Error('Sending failed');

        showToast('Email sent!', 'success');
        previewDiv.style.display = 'none';
        document.getElementById('email-generator-form').reset();

        loadDashboard();

    } catch (error) {
        console.error('Send error:', error);
        showToast('Failed to send email', 'error');
    }
}


// ============================================
// CONTACTS
// ============================================
async function loadContacts() {
    try {
        const response = await fetch(`${API_BASE}/contacts`);
        if (!response.ok) throw new Error('Failed to load contacts');

        contacts = await response.json();
        displayContacts(contacts);

    } catch (error) {
        console.error('Load contacts error:', error);
    }
}

function displayContacts(contactsList) {
    const tbody = document.getElementById('contacts-tbody');

    if (contactsList.length === 0) {
        tbody.innerHTML = '<tr><td colspan="5" style="text-align:center;color:var(--text-muted);padding:40px;">No contacts yet. Start by adding some!</td></tr>';
        return;
    }

    tbody.innerHTML = contactsList.map(contact => `
    <tr>
      <td>${contact.name}</td>
      <td>${contact.company}</td>
      <td>${contact.email || '<span style="color:var(--text-muted)">Not found</span>'}</td>
      <td><span class="status-badge status-${contact.status}">${contact.status}</span></td>
      <td>
        <button class="btn btn-secondary" onclick="viewContact('${contact.id}')" style="padding:6px 12px;font-size:12px;">View</button>
      </td>
    </tr>
  `).join('');
}

// ============================================
// QUEUE
// ============================================
let activeFilter = 'all'; // Track active filter

async function loadQueue() {
    try {
        const response = await fetch(`${API_BASE}/emails?status=scheduled,draft,sent,failed`);
        if (!response.ok) throw new Error('Failed to load queue');

        const data = await response.json();

        // DEBUG: Log what we received
        console.log('🔍 loadQueue - API response:', data);
        console.log('🔍 loadQueue - Number of emails:', data.emails?.length || data.length);

        // API returns { emails, total } - extract the emails array
        emails = data.emails || data;
        displayQueue(emails);

        // Re-apply the active filter after rendering
        filterQueue(activeFilter);

    } catch (error) {
        console.error('Load queue error:', error);
    }
}

function displayQueue(emailsList) {
    const queueList = document.getElementById('queue-list');

    if (emailsList.length === 0) {
        queueList.innerHTML = '<div class="queue-empty"><p>No emails in queue. Start by adding some contacts!</p></div>';
        return;
    }

    queueList.innerHTML = emailsList.map(email => `
    <div class="queue-email-card" data-status="${email.status}" data-email-id="${email.id}">
      <!-- Left Column: Metadata -->
      <div class="card-metadata">
        <!-- Recipient Header -->
        <div class="recipient-header">
          <div class="recipient-name">${email.contact?.name || 'Unknown'}</div>
          <div class="recipient-company">${email.contact?.company || ''}</div>
          ${email.contact?.targetRole ? `<div class="recipient-role">${email.contact.targetRole}</div>` : ''}
        </div>

        <!-- Status Indicator -->
        <div class="status-indicator">
          <div class="status-dot ${email.status}"></div>
          <span>${getStatusLabel(email.status)}</span>
        </div>

        <!-- Contact Email -->
        <div style="display:flex;flex-direction:column;gap:8px;">
          <strong style="color:#64748b;font-size:13px;font-weight:600;text-transform:uppercase;letter-spacing:0.5px;">To</strong>
          <input type="email" 
                 class="contact-email-input" 
                 value="${email.contact?.email || 'No email'}" 
                 data-contact-id="${email.contact?.id}"
                 onblur="updateContactEmail('${email.contact?.id}', this.value)"
                 placeholder="contact@company.com">
        </div>

        <!-- Resume Attachment -->
        ${email.resumeId ? `
        <div class="email-attachment">
          <span>📎 Resume PDF attached</span>
          <div style="display:flex;gap:8px;">
            <button class="btn btn-secondary btn-sm" onclick="viewResumePDF('${email.resumeId}')">View</button>
            <button class="btn btn-secondary btn-sm" onclick="removeResumeFromEmail('${email.id}')">Remove</button>
          </div>
        </div>
        ` : '<div class="email-attachment" style="color:#94a3b8;">No resume attached</div>'}

        <!-- Additional Files -->
        <div class="additional-files-section" style="margin-top:12px;">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
            <span style="color:#64748b;font-size:13px;font-weight:600;text-transform:uppercase;letter-spacing:0.5px;">Additional Files</span>
            <button class="btn btn-secondary btn-sm" onclick="addAttachmentToEmail('${email.id}')" style="padding:4px 10px;font-size:11px;">
              + Add File
            </button>
          </div>
          ${email.attachments && email.attachments.length > 0 ? `
          <div class="attachments-list" style="display:flex;flex-direction:column;gap:6px;">
            ${email.attachments.map(att => `
              <div class="attachment-item" style="display:flex;align-items:center;justify-content:space-between;padding:8px 12px;background:var(--bg-tertiary);border-radius:6px;font-size:13px;">
                <span style="display:flex;align-items:center;gap:8px;">
                  ${att.fileType.includes('image') ? '🖼️' : '📄'} ${att.fileName}
                  <span style="color:#64748b;font-size:11px;">(${formatFileSize(att.fileSize)})</span>
                </span>
                <div style="display:flex;gap:6px;">
                  <button class="btn btn-secondary btn-sm" onclick="viewAttachment('${email.id}', '${att.id}')" style="padding:3px 8px;font-size:11px;">View</button>
                  <button class="btn btn-secondary btn-sm" onclick="removeAttachment('${email.id}', '${att.id}')" style="padding:3px 8px;font-size:11px;color:#ef4444;">✕</button>
                </div>
              </div>
            `).join('')}
          </div>
          ` : '<div style="color:#64748b;font-size:12px;font-style:italic;">No additional files attached</div>'}
        </div>

        <!-- Action Buttons -->
        <div class="card-actions">
          ${email.status === 'failed' ? `
          <button class="btn-resend" data-action="resend" data-email-id="${email.id}">
            🔄 Resend Email
          </button>
          ` : `
          <button class="btn-approve" data-action="approve" data-email-id="${email.id}">
            ✓ Approve Email
          </button>
          `}
          <button class="btn-datetime" data-action="schedule" data-email-id="${email.id}">
            ${email.scheduledAt ? `📅 ${formatScheduledTime(email.scheduledAt)}` : '📅 Date and Time'}
          </button>
          <button class="btn-reject" data-action="reject" data-email-id="${email.id}">
            ✕ Reject
          </button>
        </div>
      </div>

      <!-- Right Column: Content Preview -->
      <div class="card-preview">
        <!-- Subject -->
        <div class="preview-section">
          <div class="preview-label">Subject</div>
          <input type="text" 
                 class="subject-input" 
                 value="${email.subject || 'No subject'}" 
                 data-email-id="${email.id}"
                 onblur="updateEmailSubject('${email.id}', this.value)">
        </div>

        <!-- Email Body Preview -->
        <div class="preview-section">
          <div class="preview-label">Preview</div>
          <textarea class="email-body-display" readonly>${email.body || 'No content'}</textarea>
          <button class="btn btn-secondary btn-sm" onclick="editQueueEmail('${email.id}')" style="align-self:flex-end;margin-top:8px;">✏️ Edit Email</button>
        </div>
      </div>
    </div>
  `).join('');

    // Attach event listeners programmatically to action buttons
    queueList.querySelectorAll('[data-action]').forEach(button => {
        button.addEventListener('click', function () {
            const action = this.dataset.action;
            const emailId = this.dataset.emailId;

            if (action === 'approve') {
                approveQueueEmail(emailId);
            } else if (action === 'schedule') {
                scheduleQueueEmail(emailId);
            } else if (action === 'reject') {
                rejectQueueEmail(emailId);
            } else if (action === 'resend') {
                resendFailedEmail(emailId);
            }
        });
    });
}

function filterQueue(filter) {
    activeFilter = filter; // Store the active filter
    const items = document.querySelectorAll('.queue-email-card'); // Fixed selector
    items.forEach(item => {
        if (filter === 'all' || item.dataset.status === filter) {
            item.style.display = 'grid'; // Changed to 'grid' for 2-column layout
        } else {
            item.style.display = 'none';
        }
    });

    // Update filter button active states
    document.querySelectorAll('.filter-btn').forEach(btn => {
        btn.classList.remove('active');
        if (btn.dataset.filter === filter) {
            btn.classList.add('active');
        }
    });
}

async function editQueueEmail(emailId) {
    try {
        // Fetch the email details
        const response = await fetch(`${API_BASE}/emails/${emailId}`);
        if (!response.ok) throw new Error('Failed to load email');

        const email = await response.json();

        // Open modal with editable form
        openModal('✏️ Edit Email', `
            <form id="edit-email-form">
                <div class="form-group">
                    <label for="edit-subject">Subject</label>
                    <input type="text" id="edit-subject" value="${email.subject || ''}" required style="width:100%;padding:12px;border-radius:8px;border:1px solid var(--border);background:var(--bg-tertiary);color:var(--text-primary);">
                </div>
                <div class="form-group">
                    <label for="edit-body">Email Body</label>
                    <textarea id="edit-body" rows="12" required style="width:100%;padding:12px;border-radius:8px;border:1px solid var(--border);background:var(--bg-tertiary);color:var(--text-primary);font-family:inherit;font-size:14px;">${email.body || ''}</textarea>
                </div>
                <div style="display:flex;gap:12px;margin-top:20px;">
                    <button type="button" class="btn btn-secondary" onclick="closeModal()" style="flex:1;">Cancel</button>
                    <button type="submit" class="btn btn-primary" style="flex:1;">💾 Save Changes</button>
                </div>
            </form>
        `);

        // Handle form submission
        document.getElementById('edit-email-form').addEventListener('submit', async (e) => {
            e.preventDefault();

            const subject = document.getElementById('edit-subject').value.trim();
            const body = document.getElementById('edit-body').value.trim();

            if (!subject || !body) {
                showToast('Subject and body are required', 'error');
                return;
            }

            try {
                const updateResponse = await fetch(`${API_BASE}/emails/${emailId}`, {
                    method: 'PATCH',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ subject, body }),
                });

                if (!updateResponse.ok) throw new Error('Failed to update email');

                showToast('Email updated!', 'success');
                closeModal();
                loadQueue(); // Refresh the queue

            } catch (err) {
                console.error('Update email error:', err);
                showToast('Failed to update email', 'error');
            }
        });

    } catch (error) {
        console.error('Edit queue email error:', error);
        showToast('Failed to load email', 'error');
    }
}

async function scheduleQueueEmail(emailId) {
    // Open schedule modal (reuse existing schedule logic)
    const email = emails.find(e => e.id === emailId);
    if (!email) return;

    // Get smart schedule defaults (handles after 5 PM logic)
    const { defaultDate, defaultTime, suggestion, minDate } = getSmartScheduleDefaults();

    openModal('📅 Schedule Email', `
        <form id="schedule-queue-form">
            ${suggestion ? `<div style="background:rgba(59,130,246,0.15);border:1px solid rgba(59,130,246,0.3);border-radius:8px;padding:12px;margin-bottom:16px;"><span style="color:#60a5fa;font-size:13px;">💡 ${suggestion}</span></div>` : ''}
            <div class="form-group">
                <label for="queue-schedule-date">Date</label>
                <input type="date" id="queue-schedule-date" value="${defaultDate}" min="${minDate}" required style="width:100%;padding:12px;border-radius:8px;border:1px solid var(--border);background:var(--bg-tertiary);color:var(--text-primary);">
            </div>
            <div class="form-group">
                <label for="queue-schedule-time">Time</label>
                <input type="time" id="queue-schedule-time" value="${defaultTime}" required style="width:100%;padding:12px;border-radius:8px;border:1px solid var(--border);background:var(--bg-tertiary);color:var(--text-primary);">
            </div>
            <p style="color:var(--text-muted);font-size:13px;margin:12px 0;">Email will be sent at this time during business hours.</p>
            <div id="queue-schedule-error" style="display:none;background:rgba(239,68,68,0.15);border:1px solid rgba(239,68,68,0.3);border-radius:8px;padding:12px;margin-bottom:12px;"><span style="color:#f87171;font-size:13px;"></span></div>
            <div style="display:flex;gap:12px;margin-top:20px;">
                <button type="button" class="btn btn-secondary" onclick="closeModal()" style="flex:1;">Cancel</button>
                <button type="submit" class="btn btn-primary" style="flex:1;">📅 Schedule</button>
                <button type="button" class="btn btn-success" onclick="sendQueueEmailNow('${emailId}')" style="flex:1;">📤 Send Now</button>
            </div>
        </form>
    `);

    document.getElementById('schedule-queue-form').addEventListener('submit', async (e) => {
        e.preventDefault();

        const date = document.getElementById('queue-schedule-date').value;
        const time = document.getElementById('queue-schedule-time').value;

        // Validate the selected date/time is not in the past
        const validationError = validateScheduleDateTime(date, time);
        if (validationError) {
            const errorDiv = document.getElementById('queue-schedule-error');
            errorDiv.style.display = 'block';
            errorDiv.querySelector('span').textContent = '⚠️ ' + validationError;
            return;
        }

        const scheduledAt = new Date(`${date}T${time}`);

        // Remember this time for next scheduling (persist to localStorage)
        lastScheduledDate = date;
        lastScheduledTime = time;
        localStorage.setItem('lastScheduledDate', date);
        localStorage.setItem('lastScheduledTime', time);

        try {
            const response = await fetch(`${API_BASE}/emails/${emailId}/schedule`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ scheduledAt: scheduledAt.toISOString() }),
            });

            if (!response.ok) throw new Error('Scheduling failed');

            showToast(`Email scheduled for ${date} at ${time}!`, 'success');
            closeModal();
            loadQueue();
        } catch (error) {
            console.error('Schedule error:', error);
            showToast('Failed to schedule email', 'error');
        }
    });
}

async function sendQueueEmailNow(emailId) {
    if (!confirm('Send this email right now?')) return;

    closeModal(); // Close the schedule modal

    try {
        const response = await fetch(`${API_BASE}/emails/${emailId}/send`, {
            method: 'POST',
        });

        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.error || 'Failed to send email');
        }

        const result = await response.json();
        showToast('✅ Email sent successfully!', 'success');
        loadQueue(); // Refresh the queue
        loadDashboard(); // Update stats
    } catch (error) {
        console.error('Send now error:', error);
        showToast(`Failed to send: ${error.message}`, 'error');
    }
}

async function approveQueueEmail(emailId) {
    // Auto-schedule for tomorrow at 9am
    try {
        const tomorrow = new Date();
        tomorrow.setDate(tomorrow.getDate() + 1);
        tomorrow.setHours(9, 0, 0, 0);

        const response = await fetch(`${API_BASE}/emails/${emailId}/schedule`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ scheduledAt: tomorrow.toISOString() }),
        });

        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.error || 'Approval failed');
        }

        showToast('Email approved and scheduled for tomorrow at 9am!', 'success');
        loadQueue();
    } catch (error) {
        console.error('Approve error:', error);
        showToast(`Failed to approve email: ${error.message}`, 'error');
    }
}

async function rejectQueueEmail(emailId) {
    if (!confirm('Delete this email draft? This cannot be undone.')) return;

    try {
        const response = await fetch(`${API_BASE}/emails/${emailId}`, {
            method: 'DELETE'
        });

        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.error || 'Failed to delete');
        }

        showToast('Email rejected and deleted', 'success');
        loadQueue(); // Refresh queue
    } catch (error) {
        console.error('Reject error:', error);
        showToast(`Failed to reject email: ${error.message}`, 'error');
    }
}

async function resendFailedEmail(emailId) {
    // Find the email in the queue
    const email = emails.find(e => e.id === emailId);
    if (!email) {
        showToast('Email not found', 'error');
        return;
    }

    const currentEmail = email.contact?.email || '';
    const errorMessage = email.errorMessage || 'Unknown error';

    // Open modal to allow editing email and resending
    openModal('🔄 Resend Failed Email', `
        <div style="margin-bottom:16px;">
            <div style="background:rgba(239,68,68,0.15);border:1px solid rgba(239,68,68,0.3);border-radius:8px;padding:12px;margin-bottom:16px;">
                <span style="color:#f87171;font-size:13px;">❌ Previous error: ${errorMessage}</span>
            </div>
            <p style="color:var(--text-secondary);margin-bottom:16px;">
                You can update the recipient's email address before resending.
            </p>
        </div>
        <form id="resend-email-form">
            <div class="form-group">
                <label for="resend-email-address">Recipient Email</label>
                <input type="email" id="resend-email-address" value="${currentEmail}" required 
                       style="width:100%;padding:12px;border-radius:8px;border:1px solid var(--border);background:var(--bg-tertiary);color:var(--text-primary);"
                       placeholder="Enter email address">
            </div>
            <div style="display:flex;gap:12px;margin-top:20px;">
                <button type="button" class="btn btn-secondary" onclick="closeModal()" style="flex:1;">Cancel</button>
                <button type="submit" class="btn btn-success" style="flex:1;">📤 Resend Now</button>
            </div>
        </form>
    `);

    document.getElementById('resend-email-form').addEventListener('submit', async (e) => {
        e.preventDefault();

        const newEmail = document.getElementById('resend-email-address').value.trim();

        if (!newEmail) {
            showToast('Please enter an email address', 'error');
            return;
        }

        const submitBtn = e.target.querySelector('button[type="submit"]');
        submitBtn.disabled = true;
        submitBtn.textContent = '⏳ Sending...';

        try {
            const response = await fetch(`${API_BASE}/emails/${emailId}/resend`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ newEmail }),
            });

            if (!response.ok) {
                const error = await response.json();
                throw new Error(error.error || 'Failed to resend email');
            }

            showToast('✅ Email resent successfully!', 'success');
            closeModal();
            loadQueue(); // Refresh the queue
            loadDashboard(); // Update stats
        } catch (error) {
            console.error('Resend error:', error);
            showToast(`Failed to resend: ${error.message}`, 'error');
            submitBtn.disabled = false;
            submitBtn.textContent = '📤 Resend Now';
        }
    });
}

function expandEmail(emailId) {
    const email = emails.find(e => e.id === emailId);
    if (!email) return;

    openModal('📧 Full Email', `
        <div style="max-height:60vh;overflow-y:auto;">
            <h3>${email.subject}</h3>
            <div style="white-space:pre-wrap;margin-top:20px;line-height:1.6;color:var(--text-primary);">
                ${email.body}
            </div>
        </div>
        <div style="margin-top:20px;">
            <button class="btn btn-primary" onclick="closeModal()">Close</button>
        </div>
    `);
}

// ============================================
// ADDITIONAL FILE ATTACHMENTS
// ============================================

/**
 * Format file size in human-readable format
 */
function formatFileSize(bytes) {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
}

/**
 * Add attachment to an email - opens file picker modal
 */
async function addAttachmentToEmail(emailId) {
    openModal('📎 Add File Attachment', `
        <div style="text-align:center;">
            <p style="color:var(--text-secondary);margin-bottom:20px;">
                Select an image (JPEG, PNG, GIF, WebP) or PDF file to attach to this email.
            </p>
            <input type="file" 
                   id="attachment-file-input" 
                   accept="image/jpeg,image/png,image/gif,image/webp,application/pdf"
                   style="display:none;">
            <button class="btn btn-primary" onclick="document.getElementById('attachment-file-input').click()" style="padding:16px 32px;">
                📁 Choose File
            </button>
            <p id="selected-file-name" style="color:var(--text-muted);margin-top:16px;font-size:13px;"></p>
            <div style="display:flex;gap:12px;margin-top:20px;justify-content:center;">
                <button class="btn btn-secondary" onclick="closeModal()">Cancel</button>
                <button class="btn btn-success" id="upload-attachment-btn" onclick="uploadAttachment('${emailId}')" disabled>
                    📤 Upload
                </button>
            </div>
        </div>
    `);

    // Handle file selection
    document.getElementById('attachment-file-input').addEventListener('change', (e) => {
        const file = e.target.files[0];
        if (file) {
            const maxSize = 10 * 1024 * 1024; // 10MB max
            if (file.size > maxSize) {
                showToast('File is too large. Maximum size is 10MB.', 'error');
                return;
            }
            document.getElementById('selected-file-name').textContent = `Selected: ${file.name} (${formatFileSize(file.size)})`;
            document.getElementById('upload-attachment-btn').disabled = false;
        }
    });
}

/**
 * Upload the selected file as an attachment
 */
async function uploadAttachment(emailId) {
    const fileInput = document.getElementById('attachment-file-input');
    const file = fileInput.files[0];

    if (!file) {
        showToast('Please select a file first', 'error');
        return;
    }

    const uploadBtn = document.getElementById('upload-attachment-btn');
    uploadBtn.disabled = true;
    uploadBtn.textContent = '⏳ Uploading...';

    try {
        // Read file as base64
        const reader = new FileReader();
        reader.onload = async () => {
            const base64Data = reader.result.split(',')[1]; // Remove data URL prefix

            const response = await fetch(`${API_BASE}/emails/${emailId}/attachments`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    fileName: file.name,
                    fileData: base64Data,
                    fileType: file.type,
                }),
            });

            if (!response.ok) {
                const error = await response.json();
                throw new Error(error.error || 'Upload failed');
            }

            showToast(`✅ ${file.name} attached successfully!`, 'success');
            closeModal();
            loadQueue(); // Refresh to show new attachment
        };
        reader.onerror = () => {
            throw new Error('Failed to read file');
        };
        reader.readAsDataURL(file);
    } catch (error) {
        console.error('Upload attachment error:', error);
        showToast(`Failed to upload: ${error.message}`, 'error');
        uploadBtn.disabled = false;
        uploadBtn.textContent = '📤 Upload';
    }
}

/**
 * View/download an attachment
 */
function viewAttachment(emailId, attachmentId) {
    // Open the download URL in a new tab
    window.open(`${API_BASE}/emails/${emailId}/attachments/${attachmentId}/download`, '_blank');
}

/**
 * Remove an attachment from an email
 */
async function removeAttachment(emailId, attachmentId) {
    if (!confirm('Remove this attachment?')) return;

    try {
        const response = await fetch(`${API_BASE}/emails/${emailId}/attachments/${attachmentId}`, {
            method: 'DELETE',
        });

        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.error || 'Failed to remove');
        }

        showToast('Attachment removed', 'success');
        loadQueue(); // Refresh to update UI
    } catch (error) {
        console.error('Remove attachment error:', error);
        showToast(`Failed to remove: ${error.message}`, 'error');
    }
}


// ============================================
// RESUMES
// ============================================
async function loadResumes() {
    try {
        const response = await fetch(`${API_BASE}/settings/resumes`);
        if (response.ok) {
            resumes = await response.json();
            displayResumes(resumes);
            updateResumeSelectors(resumes);
        }
    } catch (error) {
        console.error('Load resumes error:', error);
    }
}

function displayResumes(resumesList) {
    const grid = document.getElementById('resumes-grid');
    if (!grid) return;

    const resumeCards = resumesList.map(resume => `
    <div class="resume-card" data-id="${resume.id}">
      <h4>${resume.name}</h4>
      <p style="color:var(--text-secondary);font-size:13px;">${resume.description || 'No description'}</p>
      <div style="margin-top:16px;display:flex;gap:8px;">
        <button class="btn btn-secondary" style="padding:8px 12px;font-size:12px;" onclick="editResume('${resume.id}')">Edit</button>
        <button class="btn btn-secondary" style="padding:8px 12px;font-size:12px;" onclick="deleteResume('${resume.id}')">Delete</button>
      </div>
    </div>
  `).join('');

    grid.innerHTML = resumeCards + `
    <div class="resume-card add-resume" onclick="addResume()">
      <span class="add-icon">+</span>
      <span>Add Resume</span>
    </div>
  `;
}

function updateResumeSelectors(resumesList) {
    const selectors = document.querySelectorAll('.resume-selector');

    selectors.forEach(selector => {
        if (resumesList.length === 0) {
            selector.innerHTML = '<p style="color:var(--text-muted)">No resumes uploaded. Add one in Settings.</p>';
            return;
        }

        selector.innerHTML = resumesList.map((resume, i) => `
      <div class="resume-option ${i === 0 ? 'selected' : ''}" data-id="${resume.id}">
        <span class="resume-badge">${i + 1}</span>
        <span class="resume-name">${resume.name}</span>
      </div>
    `).join('');

        // Re-attach click handlers
        selector.querySelectorAll('.resume-option').forEach(option => {
            option.addEventListener('click', () => selectResume(option));
        });
    });

    // Select first by default
    if (resumesList.length > 0) {
        selectedResume = resumesList[0].id;
    }
}

// Populate a specific resume selector by ID
function populateResumeSelector(selectorId) {
    const selector = document.getElementById(selectorId);
    if (!selector) return;

    if (resumes.length === 0) {
        selector.innerHTML = '<p style="color:var(--text-muted)">No resumes uploaded. Add one in Resumes page.</p>';
        return;
    }

    selector.innerHTML = resumes.map((resume, i) => `
      <div class="resume-option ${i === 0 ? 'selected' : ''}" data-id="${resume.id}">
        <span class="resume-badge">${i + 1}</span>
        <span class="resume-name">${resume.name}</span>
      </div>
    `).join('');

    // Attach click handlers
    selector.querySelectorAll('.resume-option').forEach(option => {
        option.addEventListener('click', () => selectResume(option));
    });
}

function addResume() {
    openModal('Add Resume', `
    <form id="add-resume-form">
      <div class="form-group">
        <label for="resume-name">Resume Name *</label>
        <input type="text" id="resume-name" placeholder="e.g., Software Engineer" required>
      </div>
      <div class="form-group">
        <label for="resume-desc">Description</label>
        <input type="text" id="resume-desc" placeholder="What is this resume for?">
      </div>
      <div class="form-group">
        <label for="resume-file">Upload PDF</label>
        <input type="file" id="resume-file" accept=".pdf,.txt">
      </div>
      <div class="form-group">
        <label for="resume-text">Or paste resume text</label>
        <textarea id="resume-text" rows="6" placeholder="Paste your resume content here..."></textarea>
      </div>
      <button type="submit" class="btn btn-primary btn-lg" style="width:100%;">Add Resume</button>
    </form>
  `);

    // Auto-populate resume name from filename when file is selected
    document.getElementById('resume-file').addEventListener('change', (e) => {
        const file = e.target.files[0];
        if (file) {
            const nameInput = document.getElementById('resume-name');
            // Only auto-fill if the name field is empty
            if (!nameInput.value.trim()) {
                // Use filename as-is (including extension)
                nameInput.value = file.name;
            }
        }
    });

    document.getElementById('add-resume-form').addEventListener('submit', async (e) => {
        e.preventDefault();

        const name = document.getElementById('resume-name').value.trim();
        const description = document.getElementById('resume-desc').value.trim();
        const textContent = document.getElementById('resume-text').value.trim();
        const fileInput = document.getElementById('resume-file');

        if (!name) {
            showToast('Please enter a resume name', 'error');
            return;
        }

        const submitBtn = e.target.querySelector('button[type="submit"]');
        submitBtn.disabled = true;
        submitBtn.textContent = 'Uploading...';

        try {
            let fileContent = null;
            let fileName = null;

            // Read file if provided
            if (fileInput.files.length > 0) {
                const file = fileInput.files[0];
                fileName = file.name;
                const buffer = await file.arrayBuffer();
                fileContent = btoa(String.fromCharCode(...new Uint8Array(buffer)));
            }

            const response = await fetch(`${API_BASE}/settings/resumes`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    name,
                    description,
                    textContent: textContent || undefined,
                    fileContent,
                    fileName,
                }),
            });

            if (!response.ok) throw new Error('Failed to add resume');

            showToast('Resume added!', 'success');
            closeModal();
            loadResumes();
        } catch (error) {
            console.error('Add resume error:', error);
            showToast('Failed to add resume', 'error');
        } finally {
            submitBtn.disabled = false;
            submitBtn.textContent = 'Add Resume';
        }
    });
}

async function deleteResume(resumeId) {
    if (!confirm('Delete this resume?')) return;

    try {
        const response = await fetch(`${API_BASE}/settings/resumes/${resumeId}`, {
            method: 'DELETE',
        });
        if (!response.ok) throw new Error('Failed to delete');
        showToast('Resume deleted', 'success');
        loadResumes();
    } catch (error) {
        console.error('Delete resume error:', error);
        showToast('Failed to delete resume', 'error');
    }
}

async function editResume(resumeId) {
    try {
        const response = await fetch(`${API_BASE}/settings/resumes/${resumeId}`);
        if (!response.ok) throw new Error('Failed to load resume');
        const resume = await response.json();

        openModal('Edit Resume', `
        <form id="edit-resume-form">
          <div class="form-group">
            <label for="edit-resume-name">Resume Name *</label>
            <input type="text" id="edit-resume-name" value="${resume.name}" required>
          </div>
          <div class="form-group">
            <label for="edit-resume-desc">Description</label>
            <input type="text" id="edit-resume-desc" value="${resume.description || ''}">
          </div>
          <div class="form-group">
            <label for="edit-resume-text">Resume Text (for AI personalization)</label>
            <textarea id="edit-resume-text" rows="10">${resume.textContent || ''}</textarea>
          </div>
          <button type="submit" class="btn btn-primary btn-lg" style="width:100%;">Save Changes</button>
        </form>
      `);

        document.getElementById('edit-resume-form').addEventListener('submit', async (e) => {
            e.preventDefault();
            try {
                const updateResponse = await fetch(`${API_BASE}/settings/resumes/${resumeId}`, {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        name: document.getElementById('edit-resume-name').value,
                        description: document.getElementById('edit-resume-desc').value,
                        textContent: document.getElementById('edit-resume-text').value,
                    }),
                });
                if (!updateResponse.ok) throw new Error('Failed to update');
                showToast('Resume updated!', 'success');
                closeModal();
                loadResumes();
            } catch (err) {
                showToast('Failed to update resume', 'error');
            }
        });
    } catch (error) {
        showToast('Failed to load resume', 'error');
    }
}

// ============================================
// EMAIL REVIEWER (AI-Powered)
// ============================================
async function reviewEmail() {
    const previewDiv = document.getElementById('manual-preview');
    const data = JSON.parse(previewDiv.dataset.email || '{}');

    if (!data.body) {
        showToast('No email to review', 'error');
        return;
    }

    showToast('AI reviewing your email...', 'info');

    try {
        const response = await fetch(`${API_BASE}/emails/review`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                subject: data.subject,
                body: data.body,
                recipientName: data.contactData?.firstName,
                recipientRole: data.contactData?.theirRole,
                company: data.contactData?.company,
            }),
        });

        if (!response.ok) throw new Error('Review failed');

        const review = await response.json();

        openModal('📝 Email Review', `
        <div class="email-review-result">
          <div class="review-score">
            <div class="score-circle ${review.score >= 8 ? 'excellent' : review.score >= 6 ? 'good' : 'needs-work'}">
              <span class="score-number">${review.score}</span>
              <span class="score-label">/10</span>
            </div>
            <span class="score-text">${review.score >= 8 ? '🎉 Excellent!' : review.score >= 6 ? '👍 Good' : '⚠️ Needs Work'}</span>
          </div>
          
          <div class="review-section">
            <h4>✅ What's Working</h4>
            <ul>${review.strengths.map(s => `<li>${s}</li>`).join('')}</ul>
          </div>
          
          <div class="review-section">
            <h4>🔧 Suggestions</h4>
            <ul>${review.improvements.map(s => `<li>${s}</li>`).join('')}</ul>
          </div>
          
          ${review.rewrittenSubject ? `
          <div class="review-section">
            <h4>📝 Suggested Subject</h4>
            <p class="suggested-text">${review.rewrittenSubject}</p>
            <button class="btn btn-secondary btn-sm" onclick="useSubject('${review.rewrittenSubject.replace(/'/g, "\\'")}')">Use This</button>
          </div>` : ''}
          
          ${review.rewrittenBody ? `
          <div class="review-section">
            <h4>📝 Suggested Rewrite</h4>
            <p class="suggested-text">${review.rewrittenBody.replace(/\n/g, '<br>')}</p>
            <button class="btn btn-secondary btn-sm" onclick="useBody()">Use This</button>
          </div>` : ''}
        </div>
      `);

        // Store rewritten body for use
        window.suggestedBody = review.rewrittenBody;

    } catch (error) {
        console.error('Review error:', error);
        showToast('Failed to review email. Check Gemini API key.', 'error');
    }
}

function useSubject(newSubject) {
    document.getElementById('preview-subject').textContent = newSubject;
    const previewDiv = document.getElementById('manual-preview');
    const data = JSON.parse(previewDiv.dataset.email || '{}');
    data.subject = newSubject;
    previewDiv.dataset.email = JSON.stringify(data);
    showToast('Subject updated!', 'success');
}

function useBody() {
    if (window.suggestedBody) {
        document.getElementById('preview-body').textContent = window.suggestedBody;
        const previewDiv = document.getElementById('manual-preview');
        const data = JSON.parse(previewDiv.dataset.email || '{}');
        data.body = window.suggestedBody;
        previewDiv.dataset.email = JSON.stringify(data);
        showToast('Email body updated!', 'success');
        closeModal();
    }
}

// ============================================
// SETTINGS
// ============================================
async function loadSettings() {
    try {
        const response = await fetch(`${API_BASE}/settings`);
        if (!response.ok) return;

        const settings = await response.json();

        document.getElementById('s-daily-limit').value = settings.dailyLimit || 40;
        document.getElementById('s-warmup-mode').checked = settings.warmupMode !== false;
        document.getElementById('s-start-hour').value = settings.sendStartHour || 9;
        document.getElementById('s-end-hour').value = settings.sendEndHour || 18;
        document.getElementById('s-auto-followup').checked = settings.autoFollowUp !== false;
        document.getElementById('s-followup-days').value = settings.followUpDays || 4;
        document.getElementById('s-max-followups').value = settings.maxFollowUps || 3;
        document.getElementById('s-your-name').value = settings.userName || '';
        document.getElementById('s-signature').value = settings.userSignature || '';

    } catch (error) {
        console.error('Load settings error:', error);
    }
}

async function saveSettings() {
    try {
        const settings = {
            dailyLimit: parseInt(document.getElementById('s-daily-limit').value),
            warmupMode: document.getElementById('s-warmup-mode').checked,
            sendStartHour: parseInt(document.getElementById('s-start-hour').value),
            sendEndHour: parseInt(document.getElementById('s-end-hour').value),
            autoFollowUp: document.getElementById('s-auto-followup').checked,
            followUpDays: parseInt(document.getElementById('s-followup-days').value),
            maxFollowUps: parseInt(document.getElementById('s-max-followups').value),
            userName: document.getElementById('s-your-name').value,
            userSignature: document.getElementById('s-signature').value,
        };

        const response = await fetch(`${API_BASE}/settings`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(settings),
        });

        if (!response.ok) throw new Error('Failed to save');

        showToast('Settings saved!', 'success');

    } catch (error) {
        console.error('Save settings error:', error);
        showToast('Failed to save settings', 'error');
    }
}

// ============================================
// GMAIL
// ============================================
async function checkGmailStatus() {
    try {
        const response = await fetch('/auth/status');
        if (!response.ok) return;

        const status = await response.json();
        updateGmailStatus(status.connected, status.email);

    } catch (error) {
        console.error('Gmail status error:', error);
    }
}

function updateGmailStatus(connected, email) {
    const statusEl = document.getElementById('gmail-status');
    const dot = statusEl.querySelector('.status-dot');

    if (connected) {
        dot.classList.add('connected');
        statusEl.innerHTML = `<span class="status-dot connected"></span><span>Gmail: ${email || 'Connected'}</span>`;
    }

    // Update settings page
    const settingsStatus = document.getElementById('gmail-connection-settings');
    if (settingsStatus) {
        if (connected) {
            settingsStatus.innerHTML = `
        <p class="connection-status" style="color:var(--success);">✓ Connected as ${email || 'your account'}</p>
        <button class="btn btn-secondary" onclick="disconnectGmail()">Disconnect</button>
      `;
        }
    }
}

async function connectGmail() {
    window.location.href = `/auth/google`;
}

async function disconnectGmail() {
    try {
        await fetch('/auth/disconnect', { method: 'POST' });
        showToast('Gmail disconnected', 'info');
        checkGmailStatus();
    } catch (error) {
        console.error('Disconnect error:', error);
    }
}

// ============================================
// MODAL
// ============================================
function openModal(title, content) {
    document.getElementById('modal-title').textContent = title;
    document.getElementById('modal-body').innerHTML = content;
    document.getElementById('modal-overlay').classList.add('active');
}

function closeModal() {
    document.getElementById('modal-overlay').classList.remove('active');
}

// Close modal on overlay click
document.getElementById('modal-overlay')?.addEventListener('click', (e) => {
    if (e.target.id === 'modal-overlay') closeModal();
});

// ============================================
// TOAST NOTIFICATIONS
// ============================================
function showToast(message, type = 'info') {
    const container = document.getElementById('toast-container');

    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.innerHTML = `
    <span class="toast-icon">${type === 'success' ? '✓' : type === 'error' ? '✕' : type === 'warning' ? '⚠' : 'ℹ'}</span>
    <span class="toast-message">${message}</span>
  `;

    container.appendChild(toast);

    // Auto remove after 4 seconds
    setTimeout(() => {
        toast.style.animation = 'toastOut 0.3s ease forwards';
        setTimeout(() => toast.remove(), 300);
    }, 4000);
}

// ============================================
// UTILITIES
// ============================================
function formatDate(dateStr) {
    const date = new Date(dateStr);
    return date.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
    });
}

// Add CSS for toast out animation and email review
const style = document.createElement('style');
style.textContent = `
  @keyframes toastOut {
    to { opacity: 0; transform: translateX(100%); }
  }
  .queue-item {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 16px 20px;
    border-bottom: 1px solid var(--border);
  }
  .queue-item:last-child { border-bottom: none; }
  .queue-item-info { flex: 1; }
  .queue-contact { font-weight: 600; margin-right: 16px; }
  .queue-company { color: var(--text-secondary); font-size: 14px; }
  .queue-item-meta { display: flex; gap: 16px; color: var(--text-muted); font-size: 13px; }
  .status-badge {
    padding: 4px 10px;
    border-radius: 12px;
    font-size: 12px;
    font-weight: 500;
  }
  .status-pending { background: rgba(245, 158, 11, 0.2); color: #f59e0b; }
  .status-sent { background: rgba(16, 185, 129, 0.2); color: #10b981; }
  .status-scheduled { background: rgba(99, 102, 241, 0.2); color: #6366f1; }
  .status-replied { background: rgba(59, 130, 246, 0.2); color: #3b82f6; }
  .contact-found-card {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 16px;
    background: var(--bg-tertiary);
    border-radius: var(--radius-md);
    margin-bottom: 12px;
  }
  .contact-found-card label { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; cursor: pointer; }
  .contact-role { color: var(--text-secondary); font-size: 13px; }
  .contact-email { color: var(--accent-primary); font-size: 13px; }
  .confidence { color: var(--success); font-size: 12px; font-weight: 600; }
  .no-results { padding: 40px; text-align: center; color: var(--text-muted); }
  
  /* Email Review Styles */
  .email-review-result { padding: 8px 0; }
  .review-score { display: flex; align-items: center; gap: 16px; margin-bottom: 24px; }
  .score-circle {
    width: 80px; height: 80px;
    border-radius: 50%;
    display: flex; flex-direction: column;
    align-items: center; justify-content: center;
    background: var(--bg-tertiary);
    border: 3px solid;
  }
  .score-circle.excellent { border-color: #10b981; }
  .score-circle.good { border-color: #f59e0b; }
  .score-circle.needs-work { border-color: #ef4444; }
  .score-number { font-size: 28px; font-weight: 700; line-height: 1; }
  .score-label { font-size: 12px; color: var(--text-muted); }
  .score-text { font-size: 20px; font-weight: 600; }
  .review-section { margin-bottom: 20px; }
  .review-section h4 { font-size: 14px; margin-bottom: 8px; color: var(--text-secondary); }
  .review-section ul { padding-left: 20px; }
  .review-section li { margin-bottom: 6px; font-size: 14px; line-height: 1.5; }
  .suggested-text { 
    background: var(--bg-tertiary); 
    padding: 12px; 
    border-radius: 8px; 
    font-size: 14px;
    margin-bottom: 12px;
    line-height: 1.6;
  }
  .btn-sm { padding: 8px 16px; font-size: 13px; }
`;
document.head.appendChild(style);

// ============================================
// FOLLOW-UPS
// ============================================
async function loadFollowUps() {
    try {
        const response = await fetch(`${API_BASE}/followups`);
        if (!response.ok) throw new Error('Failed to load follow-ups');

        const followUps = await response.json();
        displayFollowUps(followUps);
    } catch (error) {
        console.error('Load follow-ups error:', error);
    }
}

function displayFollowUps(followUps) {
    const list = document.getElementById('followup-list');

    if (followUps.length === 0) {
        list.innerHTML = '<div class="followup-empty" style="text-align:center;padding:60px;color:var(--text-muted);"><p>No pending follow-ups. All caught up! ✅</p></div>';
        return;
    }

    list.innerHTML = followUps.map(fu => `
    <div class="followup-card" data-id="${fu.id}" style="background:var(--bg-secondary);border-radius:12px;padding:20px;margin-bottom:16px;border:1px solid var(--border);">
      <div class="followup-header" style="display:flex;justify-content:space-between;margin-bottom:12px;">
        <div>
          <strong>${fu.contactName}</strong> at <span style="color:var(--accent-primary);">${fu.company}</span>
          <span style="background:rgba(99,102,241,0.2);color:#6366f1;padding:2px 8px;border-radius:12px;font-size:11px;margin-left:8px;">Follow-up #${fu.sequence}</span>
        </div>
        <span style="color:var(--text-muted);font-size:13px;">${fu.email}</span>
      </div>
      <div class="followup-subject" style="font-weight:500;margin-bottom:8px;">Subject: ${fu.subject}</div>
      <div class="followup-body" style="background:var(--bg-tertiary);padding:12px;border-radius:8px;font-size:14px;line-height:1.6;margin-bottom:16px;white-space:pre-wrap;">${fu.body}</div>
      <div class="followup-actions" style="display:flex;gap:12px;">
        <button class="btn btn-success" onclick="approveFollowUp('${fu.id}')" style="padding:8px 16px;font-size:13px;">✅ Approve & Schedule</button>
        <button class="btn btn-secondary" onclick="editFollowUp('${fu.id}')" style="padding:8px 16px;font-size:13px;">✏️ Edit</button>
        <button class="btn btn-secondary" style="padding:8px 16px;font-size:13px;background:rgba(239,68,68,0.2);color:#ef4444;" onclick="rejectFollowUp('${fu.id}')">❌ Skip</button>
      </div>
    </div>
  `).join('');
}

async function generateFollowUps() {
    showToast('Checking for contacts needing follow-up...', 'info');

    try {
        const response = await fetch(`${API_BASE}/followups/generate`, { method: 'POST' });
        if (!response.ok) throw new Error('Failed to generate follow-ups');

        const result = await response.json();
        showToast(`Found ${result.generated} follow-ups needing review`, result.generated > 0 ? 'success' : 'info');
        loadFollowUps();
    } catch (error) {
        console.error('Generate follow-ups error:', error);
        showToast('Failed to check for follow-ups', 'error');
    }
}

async function approveFollowUp(id) {
    try {
        const response = await fetch(`${API_BASE}/followups/${id}/approve`, { method: 'POST' });
        if (!response.ok) throw new Error('Failed to approve');

        showToast('Follow-up approved and scheduled!', 'success');
        loadFollowUps();
    } catch (error) {
        showToast('Failed to approve follow-up', 'error');
    }
}

async function rejectFollowUp(id) {
    if (!confirm('Skip this follow-up?')) return;

    try {
        const response = await fetch(`${API_BASE}/followups/${id}/reject`, { method: 'POST' });
        if (!response.ok) throw new Error('Failed to reject');

        showToast('Follow-up skipped', 'info');
        loadFollowUps();
    } catch (error) {
        showToast('Failed to skip follow-up', 'error');
    }
}

function editFollowUp(id) {
    // TODO: Open modal to edit follow-up
    showToast('Edit modal coming soon', 'info');
}

// ============================================
// REMINDERS & BOUNCE TRACKING
// ============================================
async function loadReminders() {
    try {
        const response = await fetch(`${API_BASE}/reminders`);
        if (!response.ok) throw new Error('Failed to load reminders');

        const reminders = await response.json();
        displayReminders(reminders);
    } catch (error) {
        console.error('Load reminders error:', error);
    }
}

function displayReminders(reminders) {
    const list = document.getElementById('reminder-list');

    if (reminders.length === 0) {
        list.innerHTML = '<div class="reminder-empty" style="text-align:center;padding:60px;color:var(--text-muted);"><p>No pending reminders. System is tracking your emails. ✅</p></div>';
        return;
    }

    list.innerHTML = reminders.map(r => `
    <div class="reminder-card" data-id="${r.id}" style="background:var(--bg-secondary);border-radius:12px;padding:20px;margin-bottom:16px;border:1px solid var(--border);">
      <div class="reminder-header" style="display:flex;justify-content:space-between;margin-bottom:12px;">
        <div>
          <span style="background:rgba(245,158,11,0.2);color:#f59e0b;padding:4px 10px;border-radius:8px;font-size:12px;">⏰ ${r.type.replace(/_/g, ' ').toUpperCase()}</span>
        </div>
        <span style="color:var(--text-muted);font-size:13px;">${formatDate(r.dueDate)}</span>
      </div>
      <div class="reminder-title" style="font-weight:600;margin-bottom:8px;">${r.title}</div>
      <div class="reminder-message" style="color:var(--text-secondary);font-size:14px;margin-bottom:16px;">${r.message}</div>
      <div class="reminder-actions" style="display:flex;gap:12px;">
        <button class="btn btn-secondary" onclick="completeReminder('${r.id}', 'no_reply')" style="padding:8px 16px;font-size:13px;">📭 No Reply Yet</button>
        <button class="btn btn-success" onclick="completeReminder('${r.id}', 'replied')" style="padding:8px 16px;font-size:13px;">💬 Got Reply!</button>
        <button class="btn btn-secondary" style="padding:8px 16px;font-size:13px;background:rgba(239,68,68,0.2);color:#ef4444;" onclick="completeReminder('${r.id}', 'bounced')">📍 Bounced</button>
        <button class="btn btn-secondary" onclick="dismissReminder('${r.id}')" style="padding:8px 16px;font-size:13px;">✕ Dismiss</button>
      </div>
    </div>
  `).join('');
}

async function createBounceChecks() {
    showToast('Checking for emails sent 6+ days ago...', 'info');

    try {
        const response = await fetch(`${API_BASE}/reminders/create-bounce-check`, { method: 'POST' });
        if (!response.ok) throw new Error('Failed to create bounce checks');

        const result = await response.json();
        showToast(`Created ${result.created} bounce check reminders`, result.created > 0 ? 'success' : 'info');
        loadReminders();
    } catch (error) {
        console.error('Create bounce checks error:', error);
        showToast('Failed to create bounce checks', 'error');
    }
}

async function completeReminder(id, action) {
    try {
        const response = await fetch(`${API_BASE}/reminders/${id}/complete`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action }),
        });
        if (!response.ok) throw new Error('Failed to complete reminder');

        const messages = {
            'bounced': 'Marked as bounced - contact updated',
            'replied': 'Great! Marked as replied',
            'no_reply': 'Noted - consider a follow-up',
        };
        showToast(messages[action] || 'Reminder completed', 'success');
        loadReminders();
    } catch (error) {
        showToast('Failed to update reminder', 'error');
    }
}

async function dismissReminder(id) {
    try {
        await fetch(`${API_BASE}/reminders/${id}/dismiss`, { method: 'POST' });
        showToast('Reminder dismissed', 'info');
        loadReminders();
    } catch (error) {
        showToast('Failed to dismiss', 'error');
    }
}

// ============================================
// EMAIL QUEUE HELPER FUNCTIONS
// ============================================

// Update contact email address
async function updateContactEmail(contactId, newEmail) {
    if (!newEmail || newEmail === 'No email') return;

    try {
        const response = await fetch(`${API_BASE}/contacts/${contactId}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email: newEmail }),
        });

        if (!response.ok) {
            throw new Error('Failed to update email');
        }

        showToast('Contact email updated', 'success');
    } catch (error) {
        console.error('Update contact email error:', error);
        showToast('Failed to update email address', 'error');
    }
}

// View resume PDF in new tab
async function viewResumePDF(resumeId) {
    try {
        // Open PDF in new window
        window.open(`${API_BASE}/settings/resumes/${resumeId}/pdf`, '_blank');
    } catch (error) {
        console.error('View PDF error:', error);
        showToast('Failed to open PDF', 'error');
    }
}

// Remove resume attachment from email
async function removeResumeFromEmail(emailId) {
    if (!confirm('Remove resume attachment from this email?')) return;

    try {
        const response = await fetch(`${API_BASE}/emails/${emailId}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ resumeId: null }),
        });

        if (!response.ok) {
            throw new Error('Failed to remove resume');
        }

        showToast('Resume removed from email', 'success');
        loadQueue(); // Refresh the queue
    } catch (error) {
        console.error('Remove resume error:', error);
        showToast('Failed to remove resume', 'error');
    }
}

// Make functions available globally
window.navigateTo = navigateTo;
window.scheduleEmail = scheduleEmail;
window.sendNow = sendNow;
window.regenerateEmail = regenerateEmail;
window.editEmail = editEmail;
window.reviewEmail = reviewEmail;
window.useSubject = useSubject;
window.useBody = useBody;
window.addResume = addResume;
window.editResume = editResume;
window.deleteResume = deleteResume;
window.saveSettings = saveSettings;
window.connectGmail = connectGmail;
window.closeModal = closeModal;
window.generateFollowUps = generateFollowUps;
window.approveFollowUp = approveFollowUp;
window.rejectFollowUp = rejectFollowUp;
window.editFollowUp = editFollowUp;
window.createBounceChecks = createBounceChecks;
window.completeReminder = completeReminder;
window.dismissReminder = dismissReminder;
window.confirmEmailReviewed = confirmEmailReviewed;
window.loadAnalytics = loadAnalytics;
window.loadRecords = loadRecords;
window.updateOutcome = updateOutcome;
window.exportAllData = exportAllData;
window.findAndScheduleAuto = findAndScheduleAuto;
window.findAndScheduleManual = findAndScheduleManual;
window.updateContactEmail = updateContactEmail;
window.viewResumePDF = viewResumePDF;
window.removeResumeFromEmail = removeResumeFromEmail;
window.sendQueueEmailNow = sendQueueEmailNow;

// ============================================
// SUCCESS POPUP & QUEUE PLACEHOLDER HELPERS
// ============================================

// Show a success popup that auto-dismisses
function showSuccessPopup(title, subtitle) {
    // Remove any existing popup
    const existing = document.querySelector('.success-popup-overlay');
    if (existing) existing.remove();

    const overlay = document.createElement('div');
    overlay.className = 'success-popup-overlay';
    overlay.innerHTML = `
        <div class="success-popup">
            <div class="success-popup-icon">✓</div>
            <h3 class="success-popup-title">${title}</h3>
            <p class="success-popup-subtitle">${subtitle}</p>
            <button class="btn btn-primary" onclick="this.closest('.success-popup-overlay').remove(); navigateTo('queue');">
                View Email Queue
            </button>
        </div>
    `;
    document.body.appendChild(overlay);

    // Auto-dismiss after 4 seconds
    setTimeout(() => {
        overlay.classList.add('fade-out');
        setTimeout(() => overlay.remove(), 300);
    }, 4000);
}

// Queue placeholder management for live status updates
const queuePlaceholders = new Map();

function addQueuePlaceholder(id, company, name, status) {
    queuePlaceholders.set(id, { company, name, status });
    renderQueuePlaceholders();
}

function updateQueuePlaceholder(id, status, message) {
    if (queuePlaceholders.has(id)) {
        const placeholder = queuePlaceholders.get(id);
        placeholder.status = status;
        placeholder.message = message;
        renderQueuePlaceholders();
    }
}

function removeQueuePlaceholder(id) {
    queuePlaceholders.delete(id);
    renderQueuePlaceholders();
}

function renderQueuePlaceholders() {
    let container = document.getElementById('queue-placeholders');
    const queueList = document.getElementById('queue-list');

    if (!container && queueList) {
        // Create container and insert it at the top of queue-list
        container = document.createElement('div');
        container.id = 'queue-placeholders';
        queueList.insertBefore(container, queueList.firstChild);
    }

    if (!container) {
        return; // Queue page not loaded
    }

    if (queuePlaceholders.size === 0) {
        container.innerHTML = '';
        return;
    }

    container.innerHTML = Array.from(queuePlaceholders.entries()).map(([id, data]) => {
        const statusLabels = {
            'searching': { icon: '🔍', text: 'Searching...', color: '#f59e0b' },
            'writing': { icon: '✍️', text: 'Writing Email...', color: '#6366f1' },
            'ready': { icon: '✓', text: 'Waiting for Review', color: '#10b981' },
        };
        const s = statusLabels[data.status] || statusLabels['searching'];

        return `
            <div class="queue-placeholder-card" data-id="${id}">
                <div class="placeholder-spinner" style="border-top-color: ${s.color}"></div>
                <div class="placeholder-info">
                    <div class="placeholder-company">${data.company}</div>
                    <div class="placeholder-name">${data.name}</div>
                </div>
                <div class="placeholder-status" style="color: ${s.color}">
                    <span>${s.icon}</span>
                    <span>${data.message || s.text}</span>
                </div>
            </div>
        `;
    }).join('');
}

// ============================================
// FIND & SCHEDULE FUNCTIONS
// ============================================

// Find contacts and add emails to queue for approval (Auto Find)
async function findAndScheduleAuto() {
    const company = document.getElementById('af-company')?.value?.trim();
    const targetRole = document.getElementById('af-role')?.value?.trim();
    const jobDescription = document.getElementById('af-job-desc')?.value?.trim();

    if (!company || !targetRole) {
        showToast('Please enter company and target role', 'error');
        return;
    }

    const resumeSelector = document.getElementById('resume-selector-auto');
    const selectedResume = resumeSelector?.querySelector('.resume-option.selected');
    const resumeId = selectedResume?.dataset?.id;

    // Clear form immediately
    document.getElementById('af-company').value = '';
    document.getElementById('af-role').value = '';
    document.getElementById('af-job-desc').value = '';

    // Navigate to Email Queue to show processing
    navigateTo('queue');

    // Wait for page to render
    await new Promise(resolve => setTimeout(resolve, 100));

    // Create a placeholder in the queue with "Searching" status
    const placeholderId = `placeholder-${Date.now()}`;
    addQueuePlaceholder(placeholderId, company, targetRole, 'searching');

    try {
        // Step 1: Searching
        updateQueuePlaceholder(placeholderId, 'searching', 'Looking for contacts...');

        const findResponse = await fetch(`${API_BASE}/contacts/discover`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ company, targetRole, jobDescription }),
        });

        const findData = await findResponse.json();

        if (!findData.contacts || findData.contacts.length === 0) {
            removeQueuePlaceholder(placeholderId);
            showToast('No contacts found for this company', 'warning');
            return;
        }

        // Step 2: Writing emails
        updateQueuePlaceholder(placeholderId, 'writing', `Writing emails for ${findData.contacts.length} contacts...`);

        let addedCount = 0;
        for (const contact of findData.contacts) {
            try {
                // Generate email
                const emailResponse = await fetch(`${API_BASE}/emails/compose`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        contactId: contact.id,
                        resumeId,
                        targetRole,
                        jobDescription,
                    }),
                });

                const emailData = await emailResponse.json();

                // Create email in draft status (queue)
                await fetch(`${API_BASE}/emails`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        contactId: contact.id,
                        subject: emailData.subject,
                        body: emailData.body,
                        bodyHtml: emailData.bodyHtml,
                        status: 'draft',
                        resumeId,
                    }),
                });

                addedCount++;
            } catch (err) {
                console.error('Failed to add email for contact:', contact.name, err);
            }
        }

        // Remove placeholder and show success
        removeQueuePlaceholder(placeholderId);

        // Show success toast
        showToast(`✓ Added ${addedCount} emails to queue!`, 'success');

        // Refresh queue to show the new emails
        loadQueue();

    } catch (error) {
        console.error('Find and schedule error:', error);
        removeQueuePlaceholder(placeholderId);
        showToast('Failed to find contacts', 'error');
    }
}

// Find email and add to queue for approval (Manual)
async function findAndScheduleManual() {
    const firstName = document.getElementById('m-first-name')?.value?.trim();
    const lastName = document.getElementById('m-last-name')?.value?.trim() || '';
    const company = document.getElementById('m-company')?.value?.trim();
    const role = document.getElementById('m-their-role')?.value?.trim();
    const linkedIn = document.getElementById('m-linkedin')?.value?.trim();
    const targetRole = document.getElementById('m-target-role')?.value?.trim();
    const jobDescription = document.getElementById('m-job-desc')?.value?.trim();

    if (!firstName || !company || !targetRole) {
        showToast('Please fill in required fields (First Name, Company, Target Role)', 'error');
        return;
    }

    const resumeSelector = document.getElementById('resume-selector-manual');
    const selectedResume = resumeSelector?.querySelector('.resume-option.selected');
    const resumeId = selectedResume?.dataset?.id;

    // Clear form immediately
    document.getElementById('m-first-name').value = '';
    document.getElementById('m-last-name').value = '';
    document.getElementById('m-company').value = '';
    document.getElementById('m-their-role').value = '';
    document.getElementById('m-linkedin').value = '';
    document.getElementById('m-target-role').value = '';
    document.getElementById('m-job-desc').value = '';

    // Navigate to Email Queue to show processing
    navigateTo('queue');

    // Wait for page to render
    await new Promise(resolve => setTimeout(resolve, 100));

    // Create a placeholder in the queue with "Searching" status
    const placeholderId = `placeholder-${Date.now()}`;
    const fullName = lastName ? `${firstName} ${lastName}` : firstName;
    addQueuePlaceholder(placeholderId, company, fullName, 'searching');

    try {
        // Step 1: Searching for email
        updateQueuePlaceholder(placeholderId, 'searching', 'Finding email address...');

        // Create or find contact
        const contactResponse = await fetch(`${API_BASE}/contacts`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                firstName,
                lastName: lastName || undefined,
                name: fullName,
                company,
                role: role || 'Unknown',
                linkedIn,
                targetRole,
                jobDescription,
            }),
        });

        const contact = await contactResponse.json();

        // Find email if not already present
        if (!contact.email) {
            const findEmailResponse = await fetch(`${API_BASE}/contacts/find-email`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    firstName,
                    lastName,
                    company,
                }),
            });

            const emailResult = await findEmailResponse.json();
            if (emailResult.email) {
                await fetch(`${API_BASE}/contacts/${contact.id}`, {
                    method: 'PATCH',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        email: emailResult.email,
                        emailConfidence: emailResult.confidence,
                        emailSource: emailResult.source,
                    }),
                });
                contact.email = emailResult.email;
            }
        }

        // Step 2: Writing email
        updateQueuePlaceholder(placeholderId, 'writing', 'Generating personalized email...');

        // Generate email
        const emailResponse = await fetch(`${API_BASE}/emails/compose`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                contactId: contact.id,
                resumeId,
                targetRole,
                jobDescription,
            }),
        });

        const emailData = await emailResponse.json();

        // Create email in draft status (queue)
        await fetch(`${API_BASE}/emails`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                contactId: contact.id,
                subject: emailData.subject,
                body: emailData.body,
                bodyHtml: emailData.bodyHtml,
                status: 'draft',
                resumeId,
            }),
        });

        // Remove placeholder and show success
        removeQueuePlaceholder(placeholderId);

        // Show success toast
        const emailStatus = contact.email ? `Email: ${contact.email}` : 'Email not found';
        showToast(`✓ Added to queue! ${emailStatus}`, 'success');

        // Refresh queue to show the new email
        loadQueue();

    } catch (error) {
        console.error('Find and schedule error:', error);
        removeQueuePlaceholder(placeholderId);
        showToast('Failed to create email', 'error');
    }
}

// ============================================
// ANALYTICS / DATA PAGE
// ============================================

// Export all data as CSV
async function exportAllData() {
    try {
        showToast('Preparing export...', 'info');

        // Fetch all records (no pagination)
        const response = await fetch(`${API_BASE}/analytics/records?limit=10000`);
        const data = await response.json();

        if (!data.records || data.records.length === 0) {
            showToast('No data to export yet', 'warning');
            return;
        }

        // Create CSV content
        const headers = [
            'Date Sent',
            'Company',
            'Contact',
            'Email',
            'Template Used',
            'Outcome',
            'Reply Time (hours)',
            'Day of Week',
            'Hour Sent',
            'Subject Length',
            'Body Length',
            'Sequence',
            'Specific Reasons',
            'Recent Win'
        ];

        const rows = data.records.map(r => [
            r.sentAt ? new Date(r.sentAt).toLocaleString() : '',
            r.email?.company || '',
            r.email?.contactName || '',
            r.email?.to || '',
            r.templateUsed || '',
            r.outcome || '',
            r.replyTimeHours || '',
            r.sentDayOfWeek !== null ? ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][r.sentDayOfWeek] : '',
            r.sentHour !== null ? `${r.sentHour}:00` : '',
            r.subjectLength || '',
            r.bodyLength || '',
            r.sequence || 1,
            (r.specificReasons || '').replace(/"/g, '""'),
            (r.recentWin || '').replace(/"/g, '""')
        ]);

        // Build CSV string
        let csv = headers.join(',') + '\n';
        rows.forEach(row => {
            csv += row.map(cell => `"${cell}"`).join(',') + '\n';
        });

        // Download
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `outreach-data-${new Date().toISOString().split('T')[0]}.csv`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);

        showToast(`Exported ${data.records.length} records!`, 'success');

    } catch (error) {
        console.error('Export failed:', error);
        showToast('Export failed', 'error');
    }
}
async function loadAnalytics() {
    try {
        // Load all analytics data in parallel
        const [summary, templateData, timeData] = await Promise.all([
            fetch(`${API_BASE}/analytics/summary`).then(r => r.json()),
            fetch(`${API_BASE}/analytics/by-template`).then(r => r.json()),
            fetch(`${API_BASE}/analytics/by-time`).then(r => r.json()),
        ]);

        // Update summary stats
        document.getElementById('analytics-total').textContent = summary.total || 0;
        document.getElementById('analytics-reply-rate').textContent = `${summary.rates?.reply || 0}%`;
        document.getElementById('analytics-interviews').textContent = summary.outcomes?.interviews || 0;
        document.getElementById('analytics-avg-time').textContent = summary.avgReplyTimeHours
            ? `${summary.avgReplyTimeHours}h`
            : '-';

        // Update best template insight
        if (templateData.bestTemplate) {
            const t = templateData.bestTemplate;
            document.getElementById('best-template-name').textContent = formatTemplateName(t.template);
            document.getElementById('best-template-rate').textContent = `${t.replyRate}% reply rate (${t.sent} sent)`;
        }

        // Update best day insight
        if (timeData.bestDay) {
            document.getElementById('best-day-name').textContent = timeData.bestDay.dayName;
            document.getElementById('best-day-rate').textContent = `${timeData.bestDay.replyRate}% reply rate`;
        }

        // Update best hour insight
        if (timeData.bestHour) {
            document.getElementById('best-hour-name').textContent = `${timeData.bestHour.hour}:00`;
            document.getElementById('best-hour-rate').textContent = `${timeData.bestHour.replyRate}% reply rate`;
        }

        // Update template performance cards
        const templateStats = document.getElementById('template-stats');
        if (templateData.byTemplate && templateData.byTemplate.length > 0) {
            templateStats.innerHTML = templateData.byTemplate.map((t, i) => `
                <div class="template-stat-card ${i === 0 ? 'best' : ''}">
                    <div class="template-name">${formatTemplateName(t.template)} ${i === 0 ? '🏆' : ''}</div>
                    <div class="template-metrics">
                        <div class="template-metric">
                            <div class="template-metric-value">${t.sent}</div>
                            <div class="template-metric-label">Sent</div>
                        </div>
                        <div class="template-metric">
                            <div class="template-metric-value">${t.replyRate}%</div>
                            <div class="template-metric-label">Reply Rate</div>
                        </div>
                        <div class="template-metric">
                            <div class="template-metric-value">${t.interviews}</div>
                            <div class="template-metric-label">Interviews</div>
                        </div>
                    </div>
                </div>
            `).join('');
        } else {
            templateStats.innerHTML = '<div class="empty-state"><p>Send some emails to see template performance data</p></div>';
        }

        // Load records table
        loadRecords();

    } catch (error) {
        console.error('Failed to load analytics:', error);
        showToast('Failed to load analytics', 'error');
    }
}

async function loadRecords(page = 1) {
    try {
        const outcome = document.getElementById('records-outcome-filter')?.value || '';
        const template = document.getElementById('records-template-filter')?.value || '';

        const params = new URLSearchParams({ page, limit: 20 });
        if (outcome) params.append('outcome', outcome);
        if (template) params.append('template', template);

        const response = await fetch(`${API_BASE}/analytics/records?${params}`);
        const data = await response.json();

        const tbody = document.getElementById('records-table-body');

        if (data.records && data.records.length > 0) {
            tbody.innerHTML = data.records.map(r => `
                <tr>
                    <td>${r.sentAt ? formatDateTime(r.sentAt) : '-'}</td>
                    <td>${r.email?.company || '-'}</td>
                    <td>${formatTemplateName(r.templateUsed)}</td>
                    <td><span class="outcome-badge ${r.outcome}">${formatOutcome(r.outcome)}</span></td>
                    <td>${r.replyTimeHours ? `${r.replyTimeHours}h` : '-'}</td>
                    <td>
                        <select onchange="updateOutcome('${r.emailId}', this.value, '${r.contactId}')">
                            <option value="">Mark as...</option>
                            <option value="replied">Replied</option>
                            <option value="interview">Got Interview!</option>
                            <option value="bounced">Bounced</option>
                            <option value="no_reply">No Reply</option>
                        </select>
                    </td>
                </tr>
            `).join('');
        } else {
            tbody.innerHTML = '<tr><td colspan="6" class="empty-cell">No records yet. Start sending emails!</td></tr>';
        }

        // Update pagination
        const pagination = document.getElementById('records-pagination');
        if (data.pagination && data.pagination.totalPages > 1) {
            let buttons = '';
            for (let i = 1; i <= Math.min(data.pagination.totalPages, 5); i++) {
                buttons += `<button class="${i === data.pagination.page ? 'active' : ''}" onclick="loadRecords(${i})">${i}</button>`;
            }
            pagination.innerHTML = buttons;
        } else {
            pagination.innerHTML = '';
        }

    } catch (error) {
        console.error('Failed to load records:', error);
    }
}

async function updateOutcome(emailId, outcome, contactId) {
    if (!outcome) return;

    try {
        await fetch(`${API_BASE}/analytics/record-outcome`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ emailId, outcome, contactId }),
        });

        showToast(`Marked as ${formatOutcome(outcome)}`, 'success');
        loadAnalytics(); // Refresh all data

    } catch (error) {
        showToast('Failed to update outcome', 'error');
    }
}

function formatTemplateName(template) {
    if (!template) return '-';
    const names = {
        'quick_question': 'Quick Question',
        'learning_success': 'Learning Success',
        'direct_value': 'Direct Value',
    };
    return names[template] || template;
}

function formatOutcome(outcome) {
    if (!outcome) return '-';
    const names = {
        'pending': 'Pending',
        'replied': 'Replied',
        'interview': 'Interview',
        'bounced': 'Bounced',
        'no_reply': 'No Reply',
    };
    return names[outcome] || outcome;
}

function formatDateTime(dateStr) {
    if (!dateStr) return '-';
    const date = new Date(dateStr);
    return date.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
    });
}

// Update email subject
async function updateEmailSubject(emailId, newSubject) {
    try {
        const response = await fetch(`${API_BASE}/emails/${emailId}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ subject: newSubject }),
        });

        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.error || 'Failed to update subject');
        }

        showToast('Subject updated', 'success');
    } catch (error) {
        console.error('Update subject error:', error);
        showToast(`Failed to update subject: ${error.message}`, 'error');
    }
}

