# Magento Demo: React storefront + AI shopping assistant

- `magento/`: Magento runs from markshust/docker-magento (Mage-OS). Only the version file is kept here.
- `storefront/`: React (Vite) store using Magento GraphQL. Run: `npm install && npm run dev`
- `ai-assistant/`: FastAPI chatbot (`POST /ask`, `POST /sync`) on port 8000.

Vite proxies `/graphql`, `/media` to Magento and `/chat` to the chatbot (see `storefront/vite.config.js`).


Full Details:
# 🛍️ Magento Headless Demo: React Storefront + AI Shopping Assistant

A full-stack e-commerce demo running on **AWS EC2**. **Magento (Mage-OS)** is the backend, a custom **React** storefront is the customer-facing UI, and a **FastAPI + LLM** assistant helps shoppers find products in a chat bubble.

![Magento](https://img.shields.io/badge/Magento-Mage--OS-EE672F?logo=magento&logoColor=white)
![React](https://img.shields.io/badge/React-Vite-61DAFB?logo=react&logoColor=black)
![FastAPI](https://img.shields.io/badge/FastAPI-Python-009688?logo=fastapi&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-Compose-2496ED?logo=docker&logoColor=white)
![AWS](https://img.shields.io/badge/AWS-EC2-FF9900?logo=amazonaws&logoColor=white)

---

## ✨ Features

- **Headless storefront**: a modern React UI (sticky header, hero banner, category chips, sorting, sale badges, loading skeletons) that reads live data from Magento's **GraphQL API**
- **AI shopping assistant**: a floating chat bubble that answers product questions in natural language, with Markdown rendering (tables, bold, lists)
- **Three interfaces, one backend**: Magento admin, the default Luma storefront and the React store all share the same products, customers and orders
- **Live catalog**: add or edit a product in the Magento admin and it appears in React with no code change
- **Dockerized**: Magento and the chatbot run in containers

---

## 🏗️ Architecture

```mermaid
flowchart LR
    U[Customer browser] -->|:5173| R[React storefront<br/>Vite]
    R -->|/graphql, /media| M[Magento Mage-OS<br/>nginx + PHP-FPM]
    R -->|/chat/ask| A[AI Assistant<br/>FastAPI :8000]
    A -->|catalog sync| M
    A -->|prompts| L[(LLM provider)]
    M --> DB[(MariaDB)]
    M --> OS[(OpenSearch)]
    M --> RD[(Valkey/Redis)]
    ADM[Admin / Luma users] -->|:443| M
```

| Component | Role | Port |
|---|---|---|
| Magento admin | Manage products, orders, customers | 443 (`/admin`) |
| Luma storefront | Default Magento theme | 443 (`/`) |
| GraphQL API | Data source for React | 443 (`/graphql`) |
| React storefront | Customer UI | 5173 |
| AI assistant | Chatbot API (`POST /ask`, `POST /sync`) | 8000 |

The browser only talks to the React origin. Vite **proxies** `/graphql` and `/media` to Magento and `/chat` to the chatbot, which avoids CORS and mixed-content problems.

---

## 📁 Repository structure

```
magento-demo/
├── storefront/          # React (Vite) customer storefront
│   ├── src/
│   │   ├── App.jsx          # Store UI: header, hero, categories, product grid
│   │   ├── ChatWidget.jsx   # Floating AI chat bubble
│   │   └── index.css        # Design styles
│   └── vite.config.js       # Dev server + proxy rules
├── ai-assistant/        # FastAPI chatbot
│   ├── app.py               # /ask, /sync and chat UI
│   ├── Dockerfile
│   ├── docker-compose.yml
│   ├── requirements.txt
│   └── .env.example         # Variable names (copy to .env)
├── magento/
│   └── compose.versions.yaml  # Image versions used for the Magento stack
└── README.md
```

> The Magento application itself is **not** stored in this repo. It comes from [markshust/docker-magento](https://github.com/markshust/docker-magento) (see below).

---

## ✅ Prerequisites

- An Ubuntu server (tested on AWS EC2, `m7i-flex.large`) with **at least 40 GB** of disk. Magento, OpenSearch and the PHP images need the space.
- Docker with Compose v2
- Node.js 20+ and npm
- An API key for an OpenAI-compatible LLM provider
- Security group rules open for **80, 443, 5173** (and 22 for SSH)

---

## 🚀 Setup

### 1. Install Docker

```bash
sudo apt update && sudo apt install -y docker.io docker-compose-v2
sudo usermod -aG docker $USER && newgrp docker
docker compose version
```

### 2. Install Magento (Mage-OS)

```bash
mkdir -p ~/magento && cd ~/magento
curl -s https://raw.githubusercontent.com/markshust/docker-magento/master/lib/onelinesetup | bash -s -- <YOUR-EC2-PUBLIC-IP> mageos
```

When asked for Composer credentials, enter `mageos` for both username and password. Then set the base URL to your public address:

```bash
bin/magento setup:store-config:set --base-url="https://<EC2-IP>/" --base-url-secure="https://<EC2-IP>/"
bin/magento cache:flush
```

Optionally copy `magento/compose.versions.yaml` from this repo if you want the same image versions.

**Sample products** (about 2,000 items) were loaded with:

```bash
bin/magento sampledata:deploy
bin/magento setup:upgrade
bin/magento indexer:reindex
bin/magento cache:flush
```

### 3. Verify the GraphQL API

```bash
curl -sk -X POST https://localhost/graphql \
  -H "Content-Type: application/json" \
  -d '{"query":"{ products(filter:{category_uid:{eq:\"MjE=\"}}, pageSize:3){ total_count items{ name sku } } }"}'
```

`total_count` should be above 0 (Women > Tops has 50 products in the sample data).

### 4. Start the AI assistant

```bash
git clone https://github.com/rajadaniyalkiyani/magento-demo.git
cd magento-demo/ai-assistant
cp .env.example .env
nano .env            # fill in your values
docker compose up -d
curl -X POST http://localhost:8000/sync     # load the catalog
```

| Variable | Meaning |
|---|---|
| `MAGENTO_URL` | Address of your Magento store |
| `LLM_API_KEY` | Key for your LLM provider (**keep secret**) |
| `LLM_MODEL` | Model name to use |
| `LLM_BASE_URL` | OpenAI-compatible API base URL |

### 5. Start the React storefront

```bash
cd ../storefront
npm install
npm run dev
```

To keep it running after you close SSH:

```bash
nohup npm run dev > vite.log 2>&1 &
```

### 6. Open it

| What | URL |
|---|---|
| React store | `http://<EC2-IP>:5173` |
| Luma storefront | `https://<EC2-IP>/` |
| Magento admin | `https://<EC2-IP>/admin` |
| Chatbot UI | `http://<EC2-IP>:8000` |

---

## 🔄 Restarting after a server stop

```bash
cd ~/magento && bin/start                     # never use plain "docker compose up"
cd ~/magento-demo/ai-assistant && docker compose up -d
cd ~/magento-demo/storefront && nohup npm run dev > vite.log 2>&1 &
```

If the public IP changed, update Magento's base URL (step 2) and `MAGENTO_URL` in the chatbot's `.env`. An **Elastic IP** prevents this.

---

## 🧩 How it works

**Browsing**
1. React calls `/graphql` and Vite forwards it to Magento.
2. Magento reads MariaDB and OpenSearch and returns JSON.
3. React renders the category chips, sort controls and product cards.

**Chatting**
1. `ChatWidget.jsx` sends `POST /chat/ask` with `{"question": "..."}`.
2. Vite rewrites it to `http://localhost:8000/ask`.
3. The assistant uses its copy of the catalog, calls the LLM and returns a Markdown answer.

**Keeping data fresh**
- React always shows live Magento data.
- The chatbot keeps its own copy, so run `curl -X POST http://localhost:8000/sync` after changing products.

---

## 🛠️ Troubleshooting

| Problem | Fix |
|---|---|
| `no space left on device` | Increase the EBS volume to 40 GB or more, then `docker image prune` |
| Nginx returns 403 on `/` | Magento was started with plain `docker compose`. Use `bin/stop` then `bin/start` |
| GraphQL returns `total_count: 0` | `bin/magento indexer:reindex && bin/magento cache:flush` |
| New product not visible | Check it is enabled, in stock, in a category and assigned to the website, then reindex |
| Chatbot says a product doesn't exist | `curl -X POST http://localhost:8000/sync` |
| Broken images in React | Check the `/media` proxy and Magento's base URL |
| Page won't load on port 5173 | Open port 5173 in the EC2 security group and make sure Vite is running |

---

## 🔐 Security notes

- Never commit `.env`. It is listed in `.gitignore`; use `.env.example` for variable names only.
- Vite's dev server is for demos. For production, run `npm run build` and serve `dist/` with nginx.
- Use a trusted TLS certificate for Magento instead of the self-signed one.
- Restrict port 5173 and SSH to known IPs where possible.

---

## 🗺️ Roadmap

- [ ] Product detail pages
- [ ] Cart and checkout through GraphQL
- [ ] Customer login and account pages
- [ ] Clickable product cards inside chatbot answers
- [ ] Production build of the storefront (nginx container)
- [ ] CI/CD with GitHub Actions: lint, build, Docker image, deploy to EC2
- [ ] Automated catalog sync and chatbot answer tests
- [ ] Elastic IP and automatic start on boot

---

## 🙏 Credits

- [Mage-OS](https://mage-os.org/) and [markshust/docker-magento](https://github.com/markshust/docker-magento)
- [React](https://react.dev/), [Vite](https://vitejs.dev/), [FastAPI](https://fastapi.tiangolo.com/)

---

## 📄 License

Add a license of your choice (for example MIT) before sharing publicly.
