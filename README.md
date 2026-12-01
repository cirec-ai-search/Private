# Chemical Knowledge Platform

AI-powered chemical knowledge platform with subscription access, semantic search, and admin content management.

## Stack

| Layer | Technology |
|---|---|
| Frontend | Next.js 14, TypeScript, Tailwind CSS |
| Backend | FastAPI, SQLAlchemy (async), Alembic |
| Database | PostgreSQL 16 + pgvector |
| Keyword search | Elasticsearch 8 |
| Semantic search | sentence-transformers (MiniLM) + pgvector |
| Auth | JWT (access + refresh tokens) |
| Payments | Stripe subscriptions |
| Infra | Docker Compose, Nginx |

---

## Quick start

### 1. Clone and configure

```bash
git clone <repo>
cd chem-platform
cp .env.example .env
# Edit .env — at minimum change POSTGRES_PASSWORD and SECRET_KEY
```

### 2. Start all services

```bash
docker compose up --build
```

First startup takes ~5 min (downloads embedding model into the image).

| Service | URL |
|---|---|
| App | http://localhost |
| API docs | http://localhost:8000/api/docs |
| Elasticsearch | http://localhost:9200 |

### 3. Create the first admin user

```bash
# Register via API
curl -X POST http://localhost:8000/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@example.com","password":"yourpassword","full_name":"Admin"}'

# Promote to admin directly in the DB
docker exec -it chem_postgres psql -U chemuser -d chemdb \
  -c "UPDATE users SET is_admin=true WHERE email='admin@example.com';"
```

---

## Stripe setup

1. Create a Stripe account at https://stripe.com
2. Create a **recurring monthly price** in the Stripe dashboard
3. Copy keys into `.env`:
   ```
   STRIPE_SECRET_KEY=sk_test_...
   STRIPE_PUBLISHABLE_KEY=pk_test_...
   STRIPE_PRICE_ID=price_...
   ```
4. For webhooks (local testing):
   ```bash
   stripe listen --forward-to localhost:8000/api/subscriptions/webhook
   # Copy the webhook signing secret into STRIPE_WEBHOOK_SECRET
   ```

---

## Project structure

```
chem-platform/
├── docker-compose.yml
├── .env.example
├── nginx/
│   └── nginx.conf
├── backend/
│   ├── Dockerfile
│   ├── requirements.txt
│   ├── init.sql                  # enables pgvector extension
│   └── app/
│       ├── main.py
│       ├── core/
│       │   ├── config.py         # pydantic-settings
│       │   └── security.py       # JWT, password hashing, deps
│       ├── db/
│       │   ├── base.py
│       │   ├── session.py        # async engine, init_db
│       │   └── queries.py
│       ├── models/
│       │   ├── user.py
│       │   └── article.py        # Article + ArticleChunk (embeddings)
│       ├── schemas/
│       │   └── schemas.py
│       ├── search/
│       │   ├── elasticsearch.py  # keyword search + indexing
│       │   └── embeddings.py     # MiniLM + pgvector semantic search
│       └── api/routes/
│           ├── auth.py
│           ├── users.py
│           ├── articles.py       # CRUD + TXT upload + paywall logic
│           ├── search.py         # keyword | semantic | hybrid
│           ├── subscriptions.py  # Stripe checkout, webhooks
│           └── admin.py
└── frontend/
    └── src/
        ├── app/
        │   ├── page.tsx          # Homepage + article grid
        │   ├── search/page.tsx   # Search with mode toggle
        │   ├── articles/[slug]/  # Article detail + paywall
        │   ├── auth/             # Login + register
        │   ├── dashboard/        # User dashboard + subscription
        │   └── admin/            # Admin: stats, users, upload
        ├── components/
        │   ├── layout/Navbar.tsx
        │   └── search/ArticleCard.tsx
        └── lib/
            ├── api.ts            # axios client + all API calls
            └── store.ts          # Zustand auth store
```

---

## API reference

### Auth
| Method | Path | Auth | Description |
|---|---|---|---|
| POST | /api/auth/register | — | Create account |
| POST | /api/auth/login | — | Get JWT tokens |
| GET  | /api/auth/me | Bearer | Current user |

### Articles
| Method | Path | Auth | Description |
|---|---|---|---|
| GET  | /api/articles | — | List published articles (preview) |
| GET  | /api/articles/{slug} | Optional | Full content if subscribed |
| POST | /api/articles | Admin | Create article |
| PUT  | /api/articles/{id} | Admin | Update + re-index |
| DELETE | /api/articles/{id} | Admin | Delete + remove from index |
| POST | /api/articles/upload-txt | Admin | Upload .txt file as article |

### Search
| Method | Path | Auth | Description |
|---|---|---|---|
| GET | /api/search?q=...&mode=hybrid | — | Search (keyword/semantic/hybrid) |

### Subscriptions
| Method | Path | Auth | Description |
|---|---|---|---|
| POST | /api/subscriptions/checkout | Bearer | Create Stripe checkout session |
| POST | /api/subscriptions/portal | Bearer | Open Stripe billing portal |
| GET  | /api/subscriptions/status | Bearer | Subscription status |
| POST | /api/subscriptions/webhook | — | Stripe webhook handler |

---

## Adding articles

**Via admin UI** — go to http://localhost/admin, click Upload, upload a `.txt` file.

**Via API**:
```bash
curl -X POST http://localhost:8000/api/articles \
  -H "Authorization: Bearer <token>" \
  -H "Content-Type: application/json" \
  -d '{
    "title": "Benzene — Properties and Hazards",
    "content": "Full article text here...",
    "category": "Organic Chemistry",
    "tags": ["benzene", "aromatic", "carcinogen"],
    "is_published": true
  }'
```

---

## Environment variables

| Variable | Description |
|---|---|
| `POSTGRES_*` | Database credentials |
| `SECRET_KEY` | JWT signing secret (min 32 chars) |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | JWT lifetime (default 60) |
| `ELASTICSEARCH_URL` | Elasticsearch endpoint |
| `EMBEDDING_MODEL` | Sentence-transformer model name |
| `STRIPE_SECRET_KEY` | Stripe secret key |
| `STRIPE_WEBHOOK_SECRET` | Stripe webhook signing secret |
| `STRIPE_PRICE_ID` | Stripe recurring price ID |
| `ALLOWED_ORIGINS` | Comma-separated CORS origins |

---

## Future enhancements

- [ ] AI chat assistant (ask questions about articles)
- [ ] Article summarization
- [ ] Personalized recommendations
- [ ] Multi-language support
- [ ] Chemical structure search (SMILES/InChI)
- [ ] GCP Cloud Run deployment
- [ ] Alembic migrations
