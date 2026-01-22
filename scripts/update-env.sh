#!/bin/bash

# Helper script to update .env with OSINT configuration

PROJECT_DIR="$( cd "$( dirname "${BASH_SOURCE[0]}" )/.." && pwd )"
ENV_FILE="$PROJECT_DIR/.env"

echo "🔧 Adding OSINT configuration to .env..."

# Check if OPENAI_API_KEY already exists
if grep -q "OPENAI_API_KEY" "$ENV_FILE"; then
    echo "✓ OPENAI_API_KEY already exists in .env"
else
    # Add OSINT configuration after GEMINI_API_KEY line
    sed -i '' '/GEMINI_API_KEY=/a\
\
# OpenAI (for OSINT features)\
OPENAI_API_KEY=\
' "$ENV_FILE"
    echo "✓ Added OPENAI_API_KEY placeholder"
fi

# Check if OSINT features section exists
if grep -q "ENABLE_OSINT_RESEARCH" "$ENV_FILE"; then
    echo "✓ OSINT features already configured"
else
    # Add OSINT features section
    cat >> "$ENV_FILE" << 'EOF'

# ============================================
# OSINT FEATURES (OPTIONAL - Enhances Auto Find)
# ============================================
# Enable OSINT research (finds real decision-makers)
ENABLE_OSINT_RESEARCH=true

# Enable employment verification (verifies people still work there)
ENABLE_EMPLOYMENT_VERIFICATION=true

# Enable pattern discovery (learns company email patterns)
ENABLE_PATTERN_DISCOVERY=true

# Caching TTL (in seconds)
PATTERN_CACHE_TTL=86400
EMPLOYMENT_CACHE_TTL=604800
RESEARCH_CACHE_TTL=2592000

# Rate Limiting
MAX_OSINT_REQUESTS_PER_HOUR=50
EOF
    echo "✓ Added OSINT features configuration"
fi

echo ""
echo "✅ .env file updated!"
echo ""
echo "📝 Next step: Add your OpenAI API key to the .env file"
echo "   Look for: OPENAI_API_KEY="
echo "   Add your key: OPENAI_API_KEY=sk-your-key-here"
echo ""
