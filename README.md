# Quiz Live

Quiz Live is a real-time, Kahoot-style quiz app. A host builds a quiz (by hand, from a saved question bank, from a spreadsheet, or with AI), shows it on a big screen, and players join from their phones with a four-letter code. Answers, results and the leaderboard update live over WebSockets.

- **Frontend:** React 18, TypeScript, Vite, Tailwind CSS and shadcn/ui, deployed on Vercel (project root `frontend/`).
- **AI generation:** a Vercel serverless function (`frontend/api/generate.ts`) that works with no API key at all.
- **Backend:** FastAPI with WebSockets, deployed on Render. Live games are held in memory.
- **Database (optional):** MongoDB for the question bank and quiz history.

## Features

**Hosting**
- Create a quiz from manual questions, the question bank, a CSV/Excel import, or AI-generated drafts that you can edit before starting.
- Per-question explanations, shown to everyone when the answer is revealed.
- Configurable timer (5 to 300 seconds). A question closes early once every player has answered.
- Host controls are protected: creating a quiz returns a secret presenter key, and only a connection that presents it can start or advance the game. The key stays in the host's browser; a private presenter link lets a second device (for example the host's phone) control the same game.
- Quiz history with per-question breakdowns and per-player answers, exportable as CSV.

**Playing**
- Join with a code and a nickname; nicknames are unique per game (case-insensitive).
- Faster correct answers score more (500 to 1000 points). Answer streaks are tracked.
- A refresh or a dropped connection rejoins automatically with the same nickname and score.
- Scores stay hidden while a question is open, so the board never gives away who answered correctly.

**AI question generation**
- Generate 1 to 20 questions from a topic or from pasted text (up to about 12,000 characters), with a difficulty level and language.
- Provider chain, tried in order, using whichever providers are configured: Groq, Google Gemini and OpenRouter (all have free tiers), Vercel AI Gateway (opt-in), then Pollinations (token). Set at least one; Groq or Gemini free keys are the simplest. With none set, the AI tab explains that generation is off and everything else keeps working.
- Output is validated and repaired: exactly four distinct options, a valid correct answer, capped lengths, and shuffled option order so the answer isn't always in the same position. Keys stay on the server and are never sent to the browser.

**Reliability**
- The Render free tier sleeps when idle. The frontend detects a cold start, shows a "waking up" state, and keeps retrying with backoff while the tab is visible.
- The backend works without MongoDB: live games run normally and the bank and history endpoints return a clear JSON error instead of failing.
- Finished or abandoned games are removed from memory after a few idle hours.

## Project structure

```
backend/                FastAPI app
  main.py               App setup, CORS, session sweeper
  routing.py            HTTP endpoints and the WebSocket route
  event_handler.py      Game logic: joins, votes, scoring, streaks, timers, broadcasts
  connection.py         WebSocket connection manager
  storage.py            Session storage interface (in-memory implementation)
  question_bank.py      Question bank (MongoDB)
  quiz_history.py       Quiz history (MongoDB)
  database.py           MongoDB configuration (optional)
  templates/, static/   Minimal server-rendered fallback UI
  tests/                pytest suite (no MongoDB needed)
frontend/               Vite + React app (Vercel project root)
  api/generate.ts       AI question generation (Vercel function)
  src/hooks/            useQuizSocket, useBackendStatus, useCountdown
  src/lib/              API client and quiz helpers
  src/pages/, src/components/
docker-compose.yml      Local MongoDB
```

## Running locally

### Backend

```bash
cd backend
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
cp env.example .env          # optional: only needed for the bank and history
uvicorn main:app --reload --port 8000
```

API docs are at http://localhost:8000/docs.

For a local MongoDB, choose credentials and start the container from the repository root:

```bash
export MONGO_ROOT_USERNAME=quizlive MONGO_ROOT_PASSWORD=change-me
docker compose up -d mongodb
# then in backend/.env:
# MONGO_CONNECTION_STRING=mongodb://quizlive:change-me@localhost:27017/?authSource=admin
```

### Frontend

```bash
cd frontend
npm install
echo "VITE_API_URL=http://localhost:8000" > .env
npm run dev                  # http://localhost:8080
```

`/api/generate` is a Vercel function, so `vite dev` doesn't serve it. To try AI generation locally, run `npx vercel dev` in `frontend/` instead.

## Configuration

### Vercel (frontend project, root `frontend/`)

| Variable | Required | Purpose |
| --- | --- | --- |
| `VITE_API_URL` | Yes | Backend URL, e.g. `https://your-backend.onrender.com`. Read at build time. |
| `GROQ_API_KEY` | No | Use Groq (`openai/gpt-oss-120b`, or `GROQ_MODEL`) first. |
| `GEMINI_API_KEY` | No | Use Google Gemini (flash models). |
| `OPENROUTER_API_KEY` | No | Use OpenRouter free models. |
| `GROQ_MODEL`, `GEMINI_MODEL`, `OPENROUTER_MODEL` | No | Override the default model for a provider. |
| `AI_GATEWAY_API_KEY` | No | Use Vercel AI Gateway with this key. |
| `ENABLE_AI_GATEWAY` | No | Set to `1` to use Vercel AI Gateway through the deployment's own OIDC token (no key; uses the team's AI Gateway credits). |
| `AI_GATEWAY_MODEL` | No | Gateway model, default `google/gemini-2.5-flash-lite`. |
| `POLLINATIONS_API_KEY` | No | Token for Pollinations (anonymous calls are refused). |
| `DISABLE_POLLINATIONS` | No | Set to `1` to skip Pollinations even when a token is set. |

The AI keys are read only inside the serverless function. Don't prefix them with `VITE_`, which would expose them to the browser.

### Render (backend)

| Variable | Required | Purpose |
| --- | --- | --- |
| `MONGO_CONNECTION_STRING` | No | Enables the question bank and quiz history. |
| `DB_NAME`, `QUESTIONS_COLLECTION`, `QUIZ_HISTORY_COLLECTION` | No | Defaults: `PollsApp`, `questions`, `quiz_history`. |
| `CORS_ORIGINS` | No | Comma-separated allowed origins. Default `*`. |
| `MONGO_TLS_INSECURE` | No | `true` skips Atlas certificate verification. Only for hosts with a broken CA store. |
| `SESSION_IDLE_TTL_SECONDS` | No | Remove games nobody is connected to after this long idle (default 7200). |
| `SESSION_FINISHED_TTL_SECONDS` | No | Same, for finished games (default 1800). |
| `SESSION_MAX_IDLE_SECONDS` | No | Remove any game idle this long (default 21600). |

Render start command, with `backend/` as the root directory: `uvicorn main:app --host 0.0.0.0 --port $PORT`.

## Testing

```bash
# Backend: full game flow over WebSockets, validation, history and cleanup (no MongoDB needed)
cd backend && pip install -r requirements-dev.txt && python -m pytest -q

# AI function: parsing, repair, validation and the provider chain, with fetch mocked
cd frontend && npm run test:api

# Type checks and production build
cd frontend && npm run typecheck && npm run build
```

## HTTP API

| Method and path | Description |
| --- | --- |
| `GET /api/health` | Liveness, protocol version, and whether the database is configured. |
| `POST /api/create_quiz` | Form data: `quiz_name`, `timer`, `questions[]`, `options[]` (four per question), `correct_answer_q{n}`, `manual_tags[]`, `explanations[]`, `question_bank_ids[]`. With `Accept: application/json` it returns `{session_code, presenter_key}`. |
| `GET /api/sessions/{code}` | Whether a game exists, its phase and player count. |
| `GET /api/question-bank?tags=a,b` | List bank questions. |
| `GET /api/question-bank/tags` | List tags. |
| `POST /api/question-bank/add` | Add a question (form data). |
| `POST /api/question-bank/delete/{hash}` | Delete a question. |
| `POST /api/upload-questions` | Import a CSV or Excel file into the bank. |
| `GET /api/download-template` | CSV template for imports. |
| `GET /api/history?limit=20` | Recent completed quizzes. |
| `GET /api/history/{id}` | One completed quiz. |

## WebSocket protocol

Connect to `wss://<backend>/ws/{CODE}`. An unknown code closes with code `1008`.

Client messages:

- Player: `{"type":"join","nickname":"Ada","client_id":"<random id kept by the browser>"}`
- Host: `{"type":"join","nickname":"Presenter","role":"presenter","presenter_key":"..."}`
- `{"type":"vote","option":"<option text>"}`
- Host only: `{"type":"start_quiz"}`, `show_results`, `next_question`, `end_quiz`.
- `{"type":"ping"}` returns `{"type":"pong"}`.

Every state change is broadcast with `state` (`LOBBY`, `QUESTION`, `RESULTS`, `FINISHED`), `players`, `audience_count`, the current question and options, `timer`, `time_remaining`, `answered_count`, and in `RESULTS` the vote counts, `correct_answer`, `explanation` and `scores`. Each connection also receives a `me` object with its own nickname, score, rank, streak and last answer. A refused join returns `{"type":"join_error","message":"...","code":"..."}`.
