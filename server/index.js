import express from 'express';
import cors from 'cors';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { PrismaClient } from '@prisma/client';
import env, { config } from './config/env.js';

// Route imports
import authRoutes from './routes/auth.js';
import contactRoutes from './routes/contacts.js';
import emailRoutes from './routes/emails.js';
import settingsRoutes from './routes/settings.js';
import statsRoutes from './routes/stats.js';
import followUpRoutes from './routes/followups.js';
import reminderRoutes from './routes/reminders.js';
import analyticsRoutes from './routes/analytics.js';
import discoveryRoutes from './routes/discovery.js';
import { startEmailWorker, stopEmailWorker } from './services/emailWorker.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Initialize Express
const app = express();
export const prisma = new PrismaClient();

// Middleware
app.use(cors());
app.use(express.json({ limit: '10mb' })); // Increased for PDF uploads
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Serve static files from public directory
app.use(express.static(join(__dirname, '..', 'public')));

// API Routes
app.use('/auth', authRoutes);
app.use('/api/contacts', contactRoutes);
app.use('/api/emails', emailRoutes);
app.use('/api/settings', settingsRoutes);
app.use('/api/stats', statsRoutes);
app.use('/api/followups', followUpRoutes);
app.use('/api/reminders', reminderRoutes);
app.use('/api/analytics', analyticsRoutes);
app.use('/api/discovery', discoveryRoutes);

// Health check
app.get('/api/health', (req, res) => {
    res.json({
        status: 'ok',
        timestamp: new Date().toISOString(),
        gmailConnected: !!env.GMAIL_REFRESH_TOKEN,
        geminiConfigured: !!env.GEMINI_API_KEY,
        hunterConfigured: !!env.HUNTER_API_KEY,
        osintEnabled: !!env.OPENAI_API_KEY, // OSINT requires OpenAI
    });
});

// Error handling middleware
app.use((err, req, res, next) => {
    console.error('Error:', err);
    res.status(err.status || 500).json({
        error: err.message || 'Internal server error',
        ...(env.NODE_ENV === 'development' && { stack: err.stack }),
    });
});

// Start server
const PORT = env.PORT;
app.listen(PORT, () => {
    console.log(`
🚀 Email Outreach Manager running!
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
📧 Dashboard: http://localhost:${PORT}
🔐 Gmail OAuth: ${env.GMAIL_REFRESH_TOKEN ? '✅ Connected' : '❌ Not connected (visit /auth/google)'}
🤖 Gemini AI: ${env.GEMINI_API_KEY ? '✅ Configured' : '❌ Not configured'}
🔍 Email Finder: ✅ ${env.OPENAI_API_KEY ? 'OSINT Enabled (GPT-4o Mini)' : '7-Layer Engine Active'}
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  `);

    // Start background email worker
    startEmailWorker();
});

// Graceful shutdown
process.on('SIGINT', async () => {
    console.log('\n🛑 Shutting down gracefully...');
    stopEmailWorker();
    await prisma.$disconnect();
    process.exit(0);
});

