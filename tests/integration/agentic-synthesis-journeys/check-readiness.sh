#!/bin/bash

# Quick Readiness Check for Phase 008 Chat Testing
# Run this before starting integration tests

echo "🔍 Phase 008 Chat Features - Readiness Check"
echo "=============================================="
echo ""

# Color codes
GREEN='\033[0;32m'
RED='\033[0;31m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

PASS=0
FAIL=0

# 1. Check if Ollama is running
echo "1️⃣  Checking Ollama service..."
if curl -s http://127.0.0.1:11434/api/tags > /dev/null 2>&1; then
    echo -e "${GREEN}✅ Ollama is running${NC}"
    PASS=$((PASS + 1))
else
    echo -e "${RED}❌ Ollama is NOT running${NC}"
    echo -e "   Run: ${YELLOW}ollama serve${NC}"
    FAIL=$((FAIL + 1))
fi
echo ""

# 2. Check required models
echo "2️⃣  Checking required models..."
MODELS=("nomic-embed-text")
DEPTH2_MODELS=("qwen3:8B" "qwen2.5:7b")
DEPTH3_MODELS=("qwen3:14B" "qwen2.5:14b")
for model in "${MODELS[@]}"; do
    if ollama list | grep -q "$model"; then
        echo -e "${GREEN}✅ $model${NC}"
        PASS=$((PASS + 1))
    else
        echo -e "${RED}❌ $model (REQUIRED)${NC}"
        echo -e "   Run: ${YELLOW}ollama pull $model${NC}"
        FAIL=$((FAIL + 1))
    fi
done

# Check for Depth 2 model (either qwen3:8B or qwen2.5:7b)
DEPTH2_FOUND=false
for model in "${DEPTH2_MODELS[@]}"; do
    if ollama list | grep -q "$model"; then
        echo -e "${GREEN}✅ $model (Depth 2 model)${NC}"
        DEPTH2_FOUND=true
        PASS=$((PASS + 1))
        break
    fi
done
if [ "$DEPTH2_FOUND" = false ]; then
    echo -e "${RED}❌ No Depth 2 model found (need qwen3:8B or qwen2.5:7b)${NC}"
    echo -e "   Run: ${YELLOW}ollama pull qwen3:8B${NC}"
    FAIL=$((FAIL + 1))
fi

# Check for Depth 3 model (either qwen3:14B or qwen2.5:14b)
DEPTH3_FOUND=false
for model in "${DEPTH3_MODELS[@]}"; do
    if ollama list | grep -q "$model"; then
        echo -e "${GREEN}✅ $model (Depth 3 model - optional)${NC}"
        DEPTH3_FOUND=true
        break
    fi
done
if [ "$DEPTH3_FOUND" = false ]; then
    echo -e "${YELLOW}⚠️  No Depth 3 model (recommended for synthesis queries)${NC}"
    echo -e "   Run: ${YELLOW}ollama pull qwen3:14B${NC}"
fi
echo ""

# 3. Check core services exist
echo "3️⃣  Checking core service files..."
SERVICES=(
    "services/RAGService.js"
    "services/EmbeddingService.js"
    "services/EmbeddingStore.js"
    "services/ToolCallingAgent.js"
    "services/ChatService.js"
    "models/StudyRepository.js"
)

for service in "${SERVICES[@]}"; do
    if [ -f "$service" ]; then
        echo -e "${GREEN}✅ $service${NC}"
        PASS=$((PASS + 1))
    else
        echo -e "${RED}❌ $service${NC}"
        FAIL=$((FAIL + 1))
    fi
done
echo ""

# 4. Check test files
echo "4️⃣  Checking test files..."
TEST_FILES=(
    "tests/integration/agentic-synthesis-journeys/quick-test.html"
    "tests/integration/agentic-synthesis-journeys/MANUAL-TESTING-GUIDE.md"
    "tests/integration/agentic-synthesis-journeys/run-integration-tests.html"
)

for test in "${TEST_FILES[@]}"; do
    if [ -f "$test" ]; then
        echo -e "${GREEN}✅ $test${NC}"
        PASS=$((PASS + 1))
    else
        echo -e "${RED}❌ $test${NC}"
        FAIL=$((FAIL + 1))
    fi
done
echo ""

# 5. Check if extension manifest exists
echo "5️⃣  Checking extension manifest..."
if [ -f "manifest.json" ]; then
    echo -e "${GREEN}✅ manifest.json found${NC}"
    PASS=$((PASS + 1))
    
    # Check version
    VERSION=$(grep -o '"version": "[^"]*"' manifest.json | cut -d'"' -f4)
    echo -e "   Version: ${YELLOW}$VERSION${NC}"
else
    echo -e "${RED}❌ manifest.json not found${NC}"
    FAIL=$((FAIL + 1))
fi
echo ""

# Summary
echo "=============================================="
echo "📊 Readiness Summary"
echo "=============================================="
echo -e "Passed: ${GREEN}$PASS${NC}"
echo -e "Failed: ${RED}$FAIL${NC}"
echo ""

if [ $FAIL -eq 0 ]; then
    echo -e "${GREEN}🎉 System is READY for testing!${NC}"
    echo ""
    echo "Next steps:"
    echo "1. Load extension in Chrome (chrome://extensions)"
    echo "2. Open: tests/integration/agentic-synthesis-journeys/quick-test.html"
    echo "3. Click 'Check System Status'"
    echo "4. Run test queries"
    echo ""
    echo "Or read: tests/integration/agentic-synthesis-journeys/QUICK-START.md"
    exit 0
else
    echo -e "${RED}⚠️  System NOT ready. Fix issues above.${NC}"
    echo ""
    echo "Common fixes:"
    echo "- Start Ollama: ollama serve"
    echo "- Pull models: ollama pull qwen2.5:7b"
    echo "- Check you're in the project root directory"
    exit 1
fi
