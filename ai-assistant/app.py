import os
import urllib3
import requests
from bs4 import BeautifulSoup
from fastapi import FastAPI, HTTPException
from fastapi.responses import HTMLResponse
from pydantic import BaseModel
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity
from openai import OpenAI

urllib3.disable_warnings(urllib3.exceptions.InsecureRequestWarning)

app = FastAPI(title="Magento AI Shopping Assistant")

MAGENTO_URL = os.getenv("MAGENTO_URL", "https://13.239.182.231").rstrip("/")
LLM_API_KEY = os.getenv("LLM_API_KEY", "")
LLM_BASE_URL = os.getenv("LLM_BASE_URL", "https://groq.com")
LLM_MODEL = os.getenv("LLM_MODEL", "llama-3.3-70b-versatile")

products_store = []
vectorizer = TfidfVectorizer(stop_words="english")
tfidf_matrix = None


def clean_html(raw_html: str) -> str:
    return BeautifulSoup(raw_html or "", "html.parser").get_text(separator=" ").strip()


def sync_magento_catalog():
    global products_store, tfidf_matrix
    url = f"{MAGENTO_URL}/rest/V1/products?searchCriteria[pageSize]=100"
    resp = requests.get(url, verify=False, timeout=15)
    resp.raise_for_status()
    items = resp.json().get("items", [])

    parsed = []
    docs = []
    for item in items:
        if item.get("status") != 1:
            continue
        desc = ""
        for attr in item.get("custom_attributes", []):
            if attr.get("attribute_code") in ("description", "short_description"):
                desc += " " + clean_html(str(attr.get("value", "")))

        entry = {
            "sku": item.get("sku", ""),
            "name": item.get("name", ""),
            "price": item.get("price", 0),
            "description": desc.strip() or "No description available."
        }
        parsed.append(entry)
        docs.append(f"{entry['name']} {entry['sku']} ${entry['price']} {entry['description']}")

    if not parsed:
        raise ValueError("No active products returned from Magento.")

    products_store = parsed
    tfidf_matrix = vectorizer.fit_transform(docs)
    return len(products_store)


class ChatRequest(BaseModel):
    question: str


@app.on_event("startup")
def startup_event():
    try:
        count = sync_magento_catalog()
        print(f"Synced {count} products from Magento.")
    except Exception as e:
        print(f"Initial sync warning: {e}")


@app.post("/sync")
def manual_sync():
    try:
        count = sync_magento_catalog()
        return {"status": "synced", "products_indexed": count}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/ask")
def ask_assistant(req: ChatRequest):
    if not LLM_API_KEY:
        raise HTTPException(status_code=500, detail="LLM_API_KEY is missing in .env")
    if not products_store or tfidf_matrix is None:
        sync_magento_catalog()

    q_vec = vectorizer.transform([req.question])
    scores = cosine_similarity(q_vec, tfidf_matrix).flatten()
    top_indices = scores.argsort()[-5:][::-1]
    matched = [products_store[i] for i in top_indices]

    context = "\n".join(
        [f"- {p['name']} (SKU: {p['sku']}) | Price: ${p['price']} | Details: {p['description'][:250]}" for p in matched]
    )

    client = OpenAI(api_key=LLM_API_KEY, base_url=LLM_BASE_URL)
    completion = client.chat.completions.create(
        model=LLM_MODEL,
        temperature=0.3,
        messages=[
            {
                "role": "system",
                "content": (
                    "You are a helpful AI Shopping Assistant for our online store. "
                    "Recommend products strictly using the catalog context provided below. "
                    "Include exact product names and prices. If nothing matches, say so politely.\n\n"
                    f"Store Catalog:\n{context}"
                ),
            },
            {"role": "user", "content": req.question},
        ],
    )
    return {"answer": completion.choices[0].message.content, "sources": matched}


@app.get("/", response_class=HTMLResponse)
def chat_ui():
    return """
    <!DOCTYPE html>
    <html>
    <head>
      <title>AI Shopping Assistant</title>
      <style>
        body { font-family: system-ui, sans-serif; max-width: 700px; margin: 40px auto; padding: 0 20px; background: #f8fafc; }
        .header { display: flex; justify-content: space-between; align-items: center; }
        #chat { background: white; border: 1px solid #e2e8f0; border-radius: 10px; padding: 20px; height: 420px; overflow-y: auto; margin: 16px 0; }
        .msg { margin-bottom: 14px; line-height: 1.5; }
        .user { color: #1d4ed8; font-weight: 600; }
        .bot { color: #0f172a; white-space: pre-wrap; }
        .controls { display: flex; gap: 10px; }
        input { flex: 1; padding: 12px; border: 1px solid #cbd5e1; border-radius: 8px; font-size: 15px; }
        button { padding: 12px 18px; background: #2563eb; color: white; border: none; border-radius: 8px; cursor: pointer; font-weight: 600; }
        button.sync { background: #475569; }
      </style>
    </head>
    <body>
      <div class="header">
        <h2>Magento AI Shopping Assistant</h2>
        <button class="sync" onclick="syncCatalog()">Sync Catalog</button>
      </div>
      <div id="chat"><div class="msg bot">Hi! Ask me about products, prices, or recommendations from the store.</div></div>
      <div class="controls">
        <input id="q" placeholder="e.g., What hoodies or jackets do you have under $60?" onkeydown="if(event.key==='Enter') send()" />
        <button onclick="send()">Ask</button>
      </div>
      <script>
        const chat = document.getElementById('chat');
        async function syncCatalog() {
          chat.innerHTML += `<div class="msg bot"><i>Syncing live products from Magento...</i></div>`;
          const res = await fetch('/sync', { method: 'POST' });
          const data = await res.json();
          chat.innerHTML += `<div class="msg bot"><b>Synced ${data.products_indexed || 0} products!</b></div>`;
        }
        async function send() {
          const input = document.getElementById('q');
          const question = input.value.trim();
          if (!question) return;
          chat.innerHTML += `<div class="msg user">You: ${question}</div>`;
          input.value = '';
          const res = await fetch('/ask', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ question })
          });
          const data = await res.json();
          chat.innerHTML += `<div class="msg bot"><b>Assistant:</b> ${data.answer || data.detail}</div>`;
          chat.scrollTop = chat.scrollHeight;
        }
      </script>
    </body>
    </html>
    """
