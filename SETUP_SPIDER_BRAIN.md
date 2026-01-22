# Spider & Brain Setup Guide

## Quick Start

Follow these steps to set up the new Spider & Brain email verification system:

### Step 1: Install Redis

Redis is required for the async queue system (greylisting retries, job tracking).

**Option A: Homebrew (Recommended)**
```bash
# Install Redis
brew install redis

# Start Redis as a background service
brew services start redis

# Verify Redis is running
redis-cli ping
# Should return: PONG
```

**Option B: Docker (Alternative)**
```bash
docker run -d -p 6379:6379 --name redis redis:latest
```

### Step 2: Update Your .env File

Add these new variables to your `.env`:

```bash
# Redis Configuration
REDIS_HOST=localhost
REDIS_PORT=6379
REDIS_PASSWORD=

# Optional: GitHub Token for higher rate limits (5000 requests/hour vs 60)
GITHUB_TOKEN=your_github_token_here
```

### Step 3: Test the System

**Test Redis Connection:**
```bash
npm run dev
```

Look for: `✓ Redis connected`

**Test Puppeteer:**
The first time you run Puppeteer, it will download Chromium (~300MB). This is normal.

If you get errors about Chrome path, edit `stealthBrowser.js` line 51:
- Comment out the `executablePath` line if Chrome is not installed
- Or update the path to your Chrome installation

### Step 4: Verify Modules Work

Test each engine:

**Engine B - Social Probing:**
```javascript
// In Node.js console
import { checkGravatar } from './server/services/emailVerifier/socialProber.js';
const result = await checkGravatar('test@gmail.com');
console.log(result); // Should find Gravatar
```

**Engine C - Dorking (requires Gemini API key):**
```javascript
import { discoverEmailPattern } from './server/services/emailVerifier/dorkingScraper.js';
const result = await discoverEmailPattern('google.com');
console.log(result); // Should discover google.com pattern
```

## Resource Usage (MacBook M1 4GB RAM)

- **Redis**: ~30MB RAM
- **Puppeteer** (when active): ~200MB RAM per browser
- **BullMQ**: ~20MB RAM
- **Total new overhead**: ~250MB

The system limits Puppeteer to max 2 concurrent browsers to stay within your RAM constraints.

## Troubleshooting

### Redis won't start
```bash
# Check if already running
ps aux | grep redis

# If stuck, restart
brew services restart redis
```

### Puppeteer crashes
```bash
# Install system dependencies
brew install --cask chromedriver

# Or use bundled Chromium (comment out executablePath in stealthBrowser.js)
```

### Rate limiting on Google
- Switch to DuckDuckGo (already the default)
- Add delays between searches (already implemented)
- Consider spreading searches over time

## Next Steps

After setup, the system will automatically:
1. Run all 3 engines in parallel (2-3 seconds total)
2. Handle greylisting with async retries
3. Cache results in Redis
4. Use Gemini to make final decisions

Enjoy your supercharged email finder! 🚀
