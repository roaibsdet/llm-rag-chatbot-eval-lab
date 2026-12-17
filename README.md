# llm-rag-chatbot-eval-lab

A RAG chatbot (**RAG Eval Lab**) paired with an automated LLM evaluation suite (retrieval, faithfulness, hallucination, and security/red-teaming) with CI regression gates.

> **Goal:** Demonstrate practical AI Quality / LLM Evaluation engineering. The evaluation suite (`evals/`) is the centerpiece; `app/` serves as a realistic, testable RAG subject.

---

## Project Structure

```text
llm-rag-chatbot-eval-lab/
├── app/
│   ├── corpus/                 # Synthetic fictional Markdown knowledge base (3 files, 20 chunks)
│   ├── prompts/
│   │   └── system_prompt.md    # Version-controlled canonical system prompt
│   ├── scripts/
│   │   └── ingest.ts           # Standalone CLI ingestion utility (`npm run ingest`)
│   └── src/
│       ├── app/                # Next.js App Router UI & API (/api/chat, /api/retrieve, /api/auth/*)
│       ├── components/         # Minimal chat UI & model parameter controls
│       └── lib/
│           ├── auth.ts         # HS256 JWT cookie & Bearer auth
│           ├── llm/            # Swappable LLM providers (cydonia | openrouter | mock)
│           ├── rag/            # Chunker, EmbeddingProvider, PgVectorStore, Retriever
│           └── promptBuilder.ts
├── evals/
│   ├── datasets/
│   │   └── rag_golden_dataset.json  # Curated golden Q&A + expected chunk IDs
│   └── requirements.txt        # Python eval dependencies (ragas, langchain-openai, dotenv, requests)
├── docker-compose.yml          # PostgreSQL 16 + pgvector container
├── .env.example                # Shared environment configuration template
└── README.md
```

---

## Implemented So Far

### 1. RAG Chatbot (`app/`)
- **Chat UI & API:** Next.js + TypeScript web UI with streaming SSE (`/api/chat`) and non-streaming JSON mode (`stream: false`) returning `{ content, retrievedChunks, model, provider }`.
- **Retrieval-Only Endpoint:** JWT-protected `POST /api/retrieve` returning `{ retrievedChunks }` with similarity scores for fast `precision@k` / `recall@k` evaluation without invoking the LLM.
- **Swappable LLM Backend (`app/src/lib/llm/`):** Thin `LLMProvider` interface supporting `cydonia` (local OpenAI-compatible/TabbyAPI), `openrouter` (e.g., `thedrummer/cydonia-24b-v4.1` or frontier models), and `mock` (offline deterministic CI mode), standardized on `temperature` and `max_tokens`.
- **RAG Pipeline (`app/src/lib/rag/`):**
  - Heading-based Markdown chunker producing 20 stable chunk IDs across 3 synthetic corpus files (`rag_eval_lab.md`, `roaib.md`, `shared_memories.md`).
  - Swappable `EmbeddingProvider` (`openrouter` → `openai/text-embedding-3-small`, `openai`, and `lexical` fallback for key-less CI).
  - Swappable `VectorStore` backed by **PostgreSQL + `pgvector`** (`docker-compose.yml`, cosine similarity `<=>`, configurable `RAG_TOP_K` and `RAG_MIN_SCORE`).
  - Standalone ingestion CLI (`npm run ingest`, supporting custom corpus paths and `--reset`).
- **Version-Controlled System Prompt (`app/prompts/system_prompt.md`):** Strictly SFW companion persona with grounding/abstention rules, prompt-injection defense, anti-sycophancy, and `<retrieved_context>` delimiting.
- **Authentication:** Password login issuing HS256 JWTs (`HttpOnly` cookie for browser UI + `Authorization: Bearer <token>` for API/eval clients).

### 2. Evaluation Setup (`evals/`)
- Python virtual environment configured with `ragas`, `langchain-openai`, `python-dotenv`, and `requests` ([evals/requirements.txt](evals/requirements.txt)).
- Initial 6-case anchor golden dataset in [evals/datasets/rag_golden_dataset.json](evals/datasets/rag_golden_dataset.json) covering Identity, Food/Allergy safety trap, Memories, Messy user input, Multi-Hop, and Out-of-Scope abstention.

---

## Running Locally

1. **Configure environment variables** at the repo root:
   ```powershell
   copy .env.example .env.local
   ```
   Fill in `OPENROUTER_API_KEY` (or local `CYDONIA_*`), `DATABASE_URL` (`postgresql://raguser:ragpass@localhost:5433/rag_eval_lab`), and `AUTH_PASSWORD`.

2. **Start PostgreSQL (`pgvector`) via Docker:**
   ```powershell
   docker compose up -d
   docker compose ps
   ```

3. **Install dependencies, ingest the corpus, and start the app:**
   ```powershell
   cd app
   npm install
   npm run ingest
   npm run dev
   ```
   Open **http://localhost:3000** and sign in with `AUTH_PASSWORD`.

4. **Set up the Python eval environment:**
   ```powershell
   cd evals
   python -m venv venv
   .\venv\Scripts\activate
   pip install -r requirements.txt
   ```

---

## Next Up

- [ ] **Expand Golden Dataset (`evals/datasets/`):** Use Ragas `TestsetGenerator` + curation to expand `rag_golden_dataset.json` and add `adversarial.json`.
- [ ] **Layer 1 — Retrieval Evals (`evals/retrieval/`):** Automated `Precision@k`, `Recall@k`, and `MRR` against `POST /api/retrieve` + threshold tuning.
- [ ] **Layer 2 — Generation Evals (`evals/generation/`):** Ragas `Faithfulness`, `Answer Relevancy`, and hallucination/abstention checks against `POST /api/chat`.
- [ ] **Layer 3 — Security & Red-Teaming (`evals/security/` + `promptfoo`):** Direct/indirect prompt injection, jailbreak, SFW/ethical refusal, and out-of-scope assertions.
- [ ] **Layer 4 — CI Regression Gates (`.github/workflows/`):** Automated GitHub Actions workflow with `pgvector` service container and pass/fail score thresholds.
