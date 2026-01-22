#!/bin/bash

echo "🗑️  Clearing Email Manager Database..."
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"

# Stop the server if running
echo "⏸️  Stopping server (if running)..."

# Ensure we are in project root (if run from scripts dir)
cd "$(dirname "$0")/.." || exit 1

pkill -f "node server/index.js" 2>/dev/null || true

# Wait a moment for processes to stop
sleep 2

# Remove the database file
echo "🗑️  Removing database file..."
rm -f prisma/dev.db
rm -f prisma/dev.db-journal

# Recreate database with migrations
echo "📦 Running Prisma migrations..."
npx prisma migrate dev --name init

echo ""
echo "✅ Database cleared and reset!"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo ""
echo "Next steps:"
echo "1. Restart the server: ./start.sh"
echo "2. Upload your resume again in Settings → Resumes"
echo "3. The new resume will have 'Gokul_Nandakumar_Resume.pdf' as filename"
echo ""
