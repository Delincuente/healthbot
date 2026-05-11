# 🏥 HealthBot — Health-Tech Patient FAQ Chatbot

A production-ready AI chatbot for health clinics. Answers patient FAQs using a clinic-specific knowledge base, falls back to Claude AI for unmatched questions, and **learns over time** from patient interactions.

---

## Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                        Patient Browser                          │
│              React + Vite (Chat UI + Admin Panel)               │
└──────────────────────────────┬──────────────────────────────────┘
                               │ REST API
┌──────────────────────────────▼──────────────────────────────────┐
│                    Node.js / Express API                        │
│  ┌─────────────────┐   ┌──────────────────────────────────────┐ │
│  │   Chat Routes   │   │          AI Service (NLP)            │ │
│  │  /chat/session  │   │  1. TF-IDF + Jaccard similarity      │ │
│  │  /chat/message  │   │  2. Jaro-Winkler string distance     │ │
│  │  /chat/feedback │   │  3. Helpfulness-weighted ranking     │ │
│  │  /chat/escalate │   │  4. Claude AI fallback               │ │
│  └────────┬────────┘   └──────────────┬───────────────────────┘ │
│           │                           │                         │
│  ┌────────▼───────────────────────────▼───────────────────────┐ │
│  │              FAQ & Conversation Routes                     │ │
│  │  /faqs (CRUD)  /faqs/unanswered  /faqs/stats              │ │
│  └────────────────────────────────────────────────────────────┘ │
└──────────────────────────────┬──────────────────────────────────┘
                               │
┌──────────────────────────────▼──────────────────────────────────┐
│                         MongoDB                                 │
│   FAQs Collection    Conversations Collection    Analytics      │
│   - NLP tokens       - Full message history      - Daily stats  │
│   - Helpfulness      - Unanswered questions       - Trends      │
│   - Alt phrasings    - Feedback ratings           - Top queries │
└─────────────────────────────────────────────────────────────────┘
```

---

## Features

### 🤖 AI & NLP
- **3-layer matching**: TF-IDF corpus search → Jaro-Winkler string distance → Jaccard token similarity
- **Confidence thresholds**: High confidence → direct FAQ answer; Medium → AI-enhanced; Low → pure Claude AI
- **Learning loop**: FAQ helpfulness scores influence future ranking
- **Alternate phrasings**: Train multiple question variants per FAQ
- **In-memory cache**: 5-minute FAQ cache to minimize DB hits

### 📚 Knowledge Management (Admin Panel)
- Create, edit, deactivate FAQs
- Bulk import via API
- View **unanswered questions** — gaps where AI had no FAQ match
- Turn gap questions into new FAQs with one click
- Performance analytics per category

### 💬 Chat Experience
- Session-based conversations with full history
- Source badges (Verified / Related / AI Assisted)
- Per-message thumbs up/down feedback
- Quick-question shortcuts
- Human escalation flow
- Typing indicators

### 🔒 Production-Ready
- Rate limiting (global + per chat endpoint)
- Helmet security headers
- Input validation (express-validator)
- Structured logging (Winston)
- Graceful shutdown
- Docker + Nginx deployment

---

## Quick Start

### Prerequisites
- Node.js 20+, MongoDB 7+, Docker (optional)

### 1. Clone & Configure
```bash
git clone <repo>
cd healthbot

# Backend
cd backend
cp .env.example .env
# Edit .env: set ANTHROPIC_API_KEY, MONGODB_URI, CLINIC_NAME

# Frontend
cd ../frontend
echo "VITE_API_URL=http://localhost:5000/api" > .env
```

### 2. Install & Seed
```bash
# Backend
cd backend
npm install
npm run seed        # Loads 18 built-in health FAQs

# Frontend
cd ../frontend
npm install
```

### 3. Run (Development)
```bash
# Terminal 1 — Backend
cd backend && npm run dev

# Terminal 2 — Frontend
cd frontend && npm run dev

# Open http://localhost:3000
```

---

## Docker Deployment

```bash
cd healthbot
cp .env.example .env
# Edit .env with real values

# Build & start everything
docker compose up -d --build

# Seed the database
docker exec healthbot_api node scripts/seed.js

# View logs
docker compose logs -f backend

# With Mongo Express UI (dev)
docker compose --profile dev up -d
# Open http://localhost:8081
```

---

## API Reference

### Chat Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/chat/session` | Create a new chat session |
| POST | `/api/chat/message` | Send a message, get AI response |
| POST | `/api/chat/feedback` | Rate a bot response |
| GET  | `/api/chat/history/:sessionId` | Fetch conversation history |
| POST | `/api/chat/escalate` | Escalate to human agent |

### FAQ Endpoints (Admin)

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/faqs` | List FAQs (filter by category/search) |
| POST | `/api/faqs` | Create a FAQ |
| PUT | `/api/faqs/:id` | Update a FAQ |
| DELETE | `/api/faqs/:id` | Soft-delete (deactivate) a FAQ |
| POST | `/api/faqs/bulk-import` | Import multiple FAQs |
| GET | `/api/faqs/unanswered` | Questions bot couldn't answer |
| GET | `/api/faqs/stats` | Performance analytics |

### Example: Send a message
```bash
# 1. Start session
curl -X POST http://localhost:5000/api/chat/session \
  -H "Content-Type: application/json" \
  -d '{}'

# 2. Send message
curl -X POST http://localhost:5000/api/chat/message \
  -H "Content-Type: application/json" \
  -d '{"sessionId": "<from step 1>", "message": "How do I book an appointment?"}'

# Response:
# {
#   "answer": "You can book an appointment through our online portal...",
#   "source": "faq_exact",
#   "confidence": 0.82,
#   "category": "appointments"
# }
```

---

## How the Bot Learns

1. **Every conversation** is stored with the matched FAQ ID and confidence score
2. **Feedback ratings** (👍/👎) update FAQ `metrics.timesHelpful` and `timesNotHelpful`
3. **High-rated FAQs** get a helpfulness boost in future ranking — better answers surface first
4. **Unanswered questions** are aggregated in the Admin Panel's "Gaps" tab
5. **Admins add new FAQs** from gap questions — instantly expanding coverage
6. **Alternate phrasings** on FAQs capture the many ways patients phrase the same question

---

## Environment Variables

| Variable | Required | Description |
|----------|----------|-------------|
| `ANTHROPIC_API_KEY` | ✅ | Claude AI API key |
| `MONGODB_URI` | ✅ | MongoDB connection string |
| `JWT_SECRET` | ✅ | JWT signing secret (64+ chars) |
| `CLINIC_NAME` | ✅ | Your clinic's name |
| `CLINIC_ID` | ✅ | Unique clinic identifier |
| `PORT` | ❌ | API port (default: 5000) |
| `CACHE_TTL_SECONDS` | ❌ | FAQ cache TTL (default: 300) |
| `FRONTEND_URL` | ❌ | CORS allowed origin |

---

## Extending for Multiple Clinics

The `clinicId` field on every FAQ and Conversation enables multi-tenant support:

1. Each clinic gets its own `CLINIC_ID` env var
2. All queries are scoped by `clinicId`
3. Deploy separate backend instances per clinic, or add JWT-based clinic routing
4. FAQ cache is keyed by `clinicId` — isolated performance

---

## License
MIT
