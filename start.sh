#!/bin/bash

# ============================================
# Email Manager - Quick Launch Script
# ============================================
# Double-click this file to start the server
# and open the app in your browser
# ============================================

# Colors for output
GREEN='\033[0;32m'
BLUE='\033[0;34m'
RED='\033[0;31m'
NC='\033[0m' # No Color

# Project directory
PROJECT_DIR="/Users/gokulananth/Downloads/Vibe Coding Projects/Email Manager and Sender"

echo -e "${BLUE}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
echo -e "${GREEN}🚀 Starting Email Outreach Manager...${NC}"
echo -e "${BLUE}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
echo ""

# Check if project directory exists
if [ ! -d "$PROJECT_DIR" ]; then
    echo -e "${RED}❌ Error: Project directory not found!${NC}"
    echo "Expected: $PROJECT_DIR"
    echo ""
    echo "Press any key to exit..."
    read -n 1
    exit 1
fi

# Navigate to project directory
cd "$PROJECT_DIR"

# Check if node_modules exists
if [ ! -d "node_modules" ]; then
    echo -e "${BLUE}📦 Installing dependencies...${NC}"
    npm install
    echo ""
fi

# Check if .env file exists
if [ ! -f ".env" ]; then
    echo -e "${RED}⚠️  Warning: .env file not found!${NC}"
    echo "Creating .env from .env.example..."
    cp .env.example .env
    echo ""
    echo -e "${BLUE}Please update .env with your API keys before using the app.${NC}"
    echo ""
fi

# Kill any existing server on port 3000
lsof -ti:3000 | xargs kill -9 2>/dev/null

# Start the server in the background
echo -e "${GREEN}🔧 Starting server...${NC}"
npm start > /tmp/email-manager.log 2>&1 &
SERVER_PID=$!

# Wait for server to be ready (max 10 seconds)
echo -e "${BLUE}⏳ Waiting for server to start...${NC}"
for i in {1..20}; do
    if curl -s http://localhost:3000/api/health > /dev/null 2>&1; then
        echo -e "${GREEN}✅ Server is ready!${NC}"
        break
    fi
    sleep 0.5
    echo -n "."
done
echo ""

# Check if server actually started
if ! curl -s http://localhost:3000/api/health > /dev/null 2>&1; then
    echo -e "${RED}❌ Server failed to start!${NC}"
    echo "Check logs at: /tmp/email-manager.log"
    echo ""
    echo "Press any key to exit..."
    read -n 1
    exit 1
fi

# Open browser
echo -e "${GREEN}🌐 Opening browser...${NC}"
open http://localhost:3000

echo ""
echo -e "${GREEN}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
echo -e "${GREEN}✅ Email Manager is running!${NC}"
echo -e "${BLUE}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
echo ""
echo "Dashboard: http://localhost:3000"
echo "Server PID: $SERVER_PID"
echo ""
echo -e "${BLUE}Logs: /tmp/email-manager.log${NC}"
echo ""
echo -e "${RED}To stop the server, close this window or press Ctrl+C${NC}"
echo ""

# Keep the terminal window open and show logs
tail -f /tmp/email-manager.log

# Cleanup on exit
trap "kill $SERVER_PID 2>/dev/null; echo ''; echo 'Server stopped.'; exit" INT TERM
