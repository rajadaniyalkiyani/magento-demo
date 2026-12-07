# Magento Demo: React storefront + AI shopping assistant

- `magento/`: Magento runs from markshust/docker-magento (Mage-OS). Only the version file is kept here.
- `storefront/`: React (Vite) store using Magento GraphQL. Run: `npm install && npm run dev`
- `ai-assistant/`: FastAPI chatbot (`POST /ask`, `POST /sync`) on port 8000.

Vite proxies `/graphql`, `/media` to Magento and `/chat` to the chatbot (see `storefront/vite.config.js`).
