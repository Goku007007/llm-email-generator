# AI-Powered Job Outreach Manager

An intelligent email automation system that generates and sends personalized cold outreach emails using **LLM-driven composition**, context-aware prompt engineering, and enterprise-grade scheduling.

---

## Project Highlights (AI Engineering Focus)

### **1. Multi-Model LLM Integration**
- **OpenAI GPT-4o-mini** for context-aware email generation with structured prompting
- **Google Gemini 1.5 Flash** for real-time email quality review and scoring (1-10 scale)
- **Anthropic Claude** support for compositional diversity
- Implements **temperature tuning** (0.3-0.4) for consistent, professional output

### **2. RAG-Inspired Context Injection**
- Dynamically injects **resume text + job description** into LLM context
- Extracts key themes, technologies, and mission from JD before composition
- Adapts email tone and content based on recipient role and company context
- Uses structured prompts to ensure factual grounding (no hallucinations)

### **3. Intelligent Email Reviewer**
- AI-powered email scoring system using Gemini API
- Returns **structured JSON output** with:
  - Score (1-10)
  - Strengths array
  - Improvement suggestions
  - Rewritten subject/body if score < 7
- Example use case: Quality control before sending batch campaigns

### **4. Automated Workflow Orchestration**
- Bull queue-based job scheduling for delayed email dispatch
- Smart rate limiting (80 emails/day default, configurable warmup)
- Business hours enforcement (9 AM - 6 PM)
- Follow-up sequence automation (Day 6, Day 12)

---

## Tech Stack

| Category | Technology |
|----------|-----------|
| **Runtime** | Node.js (ES Modules) |
| **Framework** | Express.js |
| **Database** | SQLite + Prisma ORM |
| **AI/LLM** | OpenAI API, Google Gemini, Anthropic Claude |
| **Email** | Gmail API (OAuth2), Nodemailer |
| **Queues** | Bull (Redis-based job queues) |
| **File Parsing** | pdf-parse (resume extraction) |
| **Client** | Vanilla JavaScript (ES6+), HTML5 |

---

## Key Features

### Email Composition
- **AI-Generated Drafts**: GPT-4o-mini creates personalized emails from resume + JD
- **Template Enforcement**: Ensures casual, sub-150-word structure
- **Mobile-Responsive HTML**: Auto-converts text to properly formatted HTML

### Email Management
- **Dashboard UI**: Track draft, scheduled, sent, and failed emails
- **Resume Attachment**: Auto-attach PDF resumes to outreach
- **Batch Operations**: Generate/send/schedule multiple emails at once

### Quality Control
- **Live Preview**: See exactly how recipients will view your email
- **AI Review**: Get instant feedback with Gemini-powered scoring
- **Manual Editing**: Edit subject/body before sending

### Scheduling & Sending
- **Smart Scheduler**: Distributes emails across business hours
- **Rate Limiting**: Prevents Gmail spam flags with daily caps
- **Gmail Integration**: Sends from your actual Gmail account (OAuth2)
- **Auto Follow-ups**: Configurable follow-up sequences

---

## Installation & Setup

### Prerequisites
- Node.js 18+ installed
- Gmail account with API access enabled
- OpenAI API key (or Gemini/Anthropic)

### 1. Clone & Install
```bash
git clone <repository-url>
cd email-manager-sender
npm install
```

### 2. Environment Configuration
Copy the example environment file and configure your API keys:
```bash
cp .env.example .env
```

Edit `.env` with your credentials:
```env
# AI/LLM Configuration
OPENAI_API_KEY=sk-...                    # Required for email generation
GEMINI_API_KEY=AIza...                   # Required for AI review
ANTHROPIC_API_KEY=sk-ant-...             # Optional alternative

# Gmail OAuth2 (get from Google Cloud Console)
GMAIL_CLIENT_ID=your-client-id
GMAIL_CLIENT_SECRET=your-client-secret
GMAIL_REDIRECT_URI=http://localhost:3000/auth/gmail/callback

# Sender Info
YOUR_NAME=Your Name
YOUR_EMAIL=your.email@gmail.com
YOUR_LINKEDIN=linkedin.com/in/yourprofile

# Rate Limiting
DAILY_EMAIL_LIMIT=80                     # Max emails per day
SEND_START_HOUR=9                        # Start sending at 9 AM
SEND_END_HOUR=18                         # Stop sending at 6 PM
```

### 3. Database Setup
```bash
npm run db:generate     # Generate Prisma client
npm run db:push         # Create SQLite database
```

### 4. Run the Server
```bash
npm run dev             # Development mode with hot reload
# or
npm start               # Production mode
```

Access the application at **http://localhost:3000**

---

## Usage Guide

### First-Time Setup
1. **Connect Gmail**: Click "Connect Gmail" and authorize OAuth2 access
2. **Upload Resume**: Go to Settings → Upload your PDF resume
3. **Configure Defaults**: Set your name, LinkedIn, email signature

### Generating & Sending Emails

#### **Option 1: Automated Mode (Batch)**
1. Import contacts (CSV or manual entry)
2. For each contact, add: Name, Company, Role, LinkedIn
3. Click "Generate Emails" → AI creates personalized drafts
4. Review drafts in Dashboard
5. Click "Schedule All" → Emails queued for business hours

#### **Option 2: Manual Mode (One-off)**
1. Go to "Email Generator" tab
2. Fill in recipient details + paste job description
3. Click "Generate Email" → Preview AI draft
4. Use "AI Review" to get quality scores
5. Edit if needed → Click "Send Now" or "Add to Queue"

### Understanding the AI Flow

```
User Input (Contact + JD + Resume)
    ↓
Prompt Engineering Layer (emailComposer.js)
    ↓
GPT-4o-mini API ← Resume text + JD analysis
    ↓
Structured Email Draft (subject + body)
    ↓
Mobile HTML Formatter
    ↓
[Optional] Gemini Review ← Draft quality check
    ↓
Queue/Send via Gmail API
```

---

## Screenshots

### Dashboard
Overview of outreach metrics and quick actions.

![Dashboard](screenshots/dashboard.png)

### Email Generator
AI-powered email composition with resume selection and job description input.

![Email Generator](screenshots/email-generator.png)

### Email Queue
Manage scheduled emails, review drafts, and track sent messages.

![Email Queue](screenshots/email-queue.png)

### Settings
Configure Gmail OAuth, sending limits, and business hours.

![Settings](screenshots/settings.png)

---

## How the AI Works

### Email Generation (GPT-4o-mini)
The system uses a **3-step analysis approach**:

1. **Pre-Composition Analysis**:
   - LLM reads entire job description
   - Extracts top 2 work themes + key technologies
   - Identifies core mission/product focus

2. **Context Assembly**:
   ```javascript
   const context = {
     candidateResume: "full resume text...",
     jobDescription: "full JD...",
     recipientInfo: { name, role, company },
   };
   ```

3. **Structured Generation**:
   - Enforces 3-paragraph structure
   - Injects specific JD elements (not generic)
   - Maintains <140 word limit
   - No hallucinations (fact-checks against resume)

### Email Review (Gemini 1.5 Flash)
Sends draft to Gemini with scoring rubric:
```json
{
  "score": 8,
  "strengths": ["Specific mention of company mission", "Relevant experience cited"],
  "improvements": ["Add one metric", "Shorter intro"],
  "rewrittenBody": "Hi Sarah,\n\nI saw the ML Engineer role..."
}
```

---

## Project Structure

```
email-manager-sender/
├── server/
│   ├── index.js                    # Express server + routes
│   ├── config/
│   │   └── env.js                  # Environment variable loader
│   ├── routes/
│   │   ├── emails.js               # Email CRUD + AI review endpoint
│   │   ├── contacts.js             # Contact management
│   │   └── settings.js             # User settings + OAuth
│   ├── services/
│   │   ├── emailComposer.js        # GPT-4o-mini integration
│   │   ├── emailSender.js          # Gmail APIClient
│   │   ├── scheduler.js            # Bull queue + rate limiting
└── public/
    ├── index.html                   # Main UI
    ├── app.js                       # Client-side JavaScript
    └── styles.css                   # UI styling
├── prisma/
│   └── schema.prisma               # Database schema (Contacts, Emails, Settings)
├── .env.example                    # Template for environment variables
└── package.json
```

---

## Security Notes

- **No API keys committed**: All credentials in `.env` (gitignored)
- **No database in repo**: `dev.db` is excluded via `.gitignore`
- **OAuth2 only**: Gmail access via secure OAuth flow (no password storage)
- **Local-first**: All data stored locally in SQLite

---

## Learning Outcomes / Technical Highlights

For **AI Engineer interviews**, this project demonstrates:

- **LLM Integration**: Multi-provider API usage (OpenAI, Gemini, Anthropic)
- **Prompt Engineering**: Structured prompts with role-based instructions
- **Context Management**: RAG-inspired resume + JD injection
- **Output Parsing**: JSON extraction from LLM responses
- **Error Handling**: Graceful API fallbacks and retry logic
- **Production Patterns**: Rate limiting, queues, logging
- **Full-Stack Dev**: REST API + Database + Client UI  

---

## API Endpoints (Key Examples)

### Generate Email Draft
```http
POST /api/emails/generate
Content-Type: application/json

{
  "contactId": "contact-uuid",
  "customPrompt": "optional override"
}
```

### AI Email Review
```http
POST /api/emails/review
Content-Type: application/json

{
  "subject": "quick question about ML Engineer at Acme",
  "body": "Hi Sarah,\n\nI saw the ML role...",
  "recipientName": "Sarah Johnson",
  "recipientRole": "Engineering Manager",
  "company": "Acme Corp"
}
```

Response:
```json
{
  "score": 8,
  "strengths": ["Specific company reference", "Concise"],
  "improvements": ["Add one technical detail"],
  "rewrittenSubject": null,
  "rewrittenBody": null
}
```

---

## Contributing

This is a personal portfolio project, but suggestions are welcome! Feel free to:
- Open issues for bugs or feature ideas
- Fork and experiment with different LLM providers
- Share prompt engineering improvements

---

## License

MIT License - See LICENSE file for details
