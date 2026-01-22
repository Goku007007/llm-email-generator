import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Load .env from project root
dotenv.config({ path: join(__dirname, '..', '..', '.env') });

const env = {
  // Server
  PORT: parseInt(process.env.PORT || '3000', 10),
  NODE_ENV: process.env.NODE_ENV || 'development',

  // Gmail OAuth2
  GMAIL_CLIENT_ID: process.env.GMAIL_CLIENT_ID || '',
  GMAIL_CLIENT_SECRET: process.env.GMAIL_CLIENT_SECRET || '',
  GMAIL_REDIRECT_URI: process.env.GMAIL_REDIRECT_URI || 'http://localhost:3000/auth/google/callback',
  GMAIL_REFRESH_TOKEN: process.env.GMAIL_REFRESH_TOKEN || '',

  // LLM APIs (Gemini is primary - FREE, OpenAI is fallback)
  GEMINI_API_KEY: process.env.GEMINI_API_KEY || '',
  OPENAI_API_KEY: process.env.OPENAI_API_KEY || '',

  // Email Finder APIs (optional - we have 7-layer free system)
  HUNTER_API_KEY: process.env.HUNTER_API_KEY || '',
  PROSPEO_API_KEY: process.env.PROSPEO_API_KEY || '',

  // Email Limits & Warmup
  DAILY_EMAIL_LIMIT: parseInt(process.env.DAILY_EMAIL_LIMIT || '40', 10), // Start at 40 for warmup
  MIN_DELAY_MS: parseInt(process.env.MIN_DELAY_BETWEEN_EMAILS_MS || '120000', 10),
  MAX_DELAY_MS: parseInt(process.env.MAX_DELAY_BETWEEN_EMAILS_MS || '300000', 10),
  SEND_START_HOUR: parseInt(process.env.SEND_START_HOUR || '9', 10),
  SEND_END_HOUR: parseInt(process.env.SEND_END_HOUR || '18', 10),

  // User Info
  YOUR_NAME: process.env.YOUR_NAME || '',
  YOUR_EMAIL: process.env.YOUR_EMAIL || '',
  YOUR_LINKEDIN: process.env.YOUR_LINKEDIN || '',
  YOUR_PHONE: process.env.YOUR_PHONE || '',
};

// Legacy config object for backward compatibility
export const config = {
  port: env.PORT,
  nodeEnv: env.NODE_ENV,

  gmail: {
    clientId: env.GMAIL_CLIENT_ID,
    clientSecret: env.GMAIL_CLIENT_SECRET,
    redirectUri: env.GMAIL_REDIRECT_URI,
    refreshToken: env.GMAIL_REFRESH_TOKEN,
  },

  hunter: {
    apiKey: env.HUNTER_API_KEY,
  },

  openai: {
    apiKey: env.OPENAI_API_KEY,
  },

  emailLimits: {
    dailyLimit: env.DAILY_EMAIL_LIMIT,
    minDelayMs: env.MIN_DELAY_MS,
    maxDelayMs: env.MAX_DELAY_MS,
    sendStartHour: env.SEND_START_HOUR,
    sendEndHour: env.SEND_END_HOUR,
  },

  user: {
    name: env.YOUR_NAME,
    email: env.YOUR_EMAIL,
  },
};

export default env;
