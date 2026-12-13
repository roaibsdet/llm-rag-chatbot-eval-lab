# llm-rag-chatbot-eval-lab

A RAG chatbot (**RAG Eval Lab**) paired with an automated LLM evaluation suite (retrieval, faithfulness, hallucination, and security/red-teaming) with CI regression gates.

> **Goal:** Demonstrate practical AI Quality / LLM Evaluation engineering. The evaluation suite (`evals/`) is the centerpiece; `app/` serves as a realistic, testable RAG subject.

---

## Project Structure

```text
llm-rag-chatbot-eval-lab/
├── app/
│   ├── corpus/                 # Synthetic fictional Markdown knowledge base
│   ├── prompts/
│   │   └── system_prompt.md    # Version-controlled canonical system prompt
│   └── src/
│       ├── app/                # Next.js App Router UI & API (/api/chat, /api/auth/*)
│       ├── components/         # Minimal chat UI & model parameter controls
│       └── lib/
│           ├── auth.ts         # HS256 JWT session & Bearer auth
│           ├── llm/            # Swappable LLM providers (cydonia | openrouter | mock)
│           └── promptBuilder.ts
├── evals/                      # Automated eval suite (upcoming)
├── .env.example                # Shared environment configuration template
└── README.md
```

---

## Implemented So Far

- **Chat App (`app/`):** Next.js + TypeScript web UI and `/api/chat` endpoint.
- **Swappable LLM Backend (`app/src/lib/llm/`):** Thin `LLMProvider` interface supporting:
  - `cydonia` — local OpenAI-compatible endpoint (TabbyAPI / ExLlamaV2 / vLLM / Ollama)
  - `openrouter` — frontier models (Claude, GPT, Gemini, etc.)
  - `mock` — deterministic offline provider for GPU-less CI
  - Standardized on `temperature` and `max_tokens`.
- **Version-Controlled System Prompt (`app/prompts/system_prompt.md`):** Strictly SFW companion persona with grounding/abstention rules, prompt-injection defense, and ethical boundaries.
- **Authentication:** Password login issuing HS256 JWTs (`HttpOnly` cookie for UI + `Authorization: Bearer <token>` for API/eval clients).
- **Sample Corpus (`app/corpus/`):** Three synthetic Markdown files (`rag_eval_lab.md`, `roaib.md`, `shared_memories.md`) designed with overlapping trips, dated updates, and multi-hop facts for testing retrieval and faithfulness.

---

## Running Locally

1. **Configure environment variables** at the repo root:
   ```powershell
   copy .env.example .env.local
   ```
   Set `LLM_PROVIDER` (`cydonia`, `openrouter`, or `mock`), your provider credentials, and `AUTH_PASSWORD`.

2. **Install dependencies and start the app:**
   ```powershell
   cd app
   npm install
   npm run dev
   ```
   Open **http://localhost:3000** and sign in with `AUTH_PASSWORD`.

3. **API Authentication (for scripts / evals):**
   - `POST /api/auth/login` with `{ "password": "<AUTH_PASSWORD>" }` → returns `{ "token": "<jwt>" }`
   - Pass `Authorization: Bearer <jwt>` on `POST /api/chat` (`"stream": false` for JSON responses).

---

## Next Up

- [ ] **RAG Pipeline (`app/`):** Chunking, OpenAI `text-embedding-3-small` embeddings, PostgreSQL + `pgvector` (via Docker), retriever, and `/api/retrieve`.
- [ ] **Evaluation Suite (`evals/`):** Golden & adversarial datasets, retrieval (`precision@k`, `recall@k`), generation (`faithfulness`, `hallucination`, `answer relevance`), and `promptfoo` security red-teaming.
- [ ] **CI Regression Gate (`.github/workflows/`):** Automated eval runs on prompt, chunking, retrieval, or model changes with pass/fail thresholds.
