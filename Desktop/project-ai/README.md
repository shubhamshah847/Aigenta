query Routing / Intent classification problem

- rule based routing
- llm based intent classfication  # 2nd  approach
  {
    intent:"docs_query",
    "confidence":0.96
    "reason":"the reason why we choose docs query"
  }

  - we have to give the conversaton chat to the llm , to decide => this is called context aware query routing

## Run frontend and backend independently

Start the API in one terminal:

```powershell
cd backend
npm install
npm run dev
```

Start the Vite frontend in a second terminal:

```powershell
cd frontend
npm install
npm run dev
```

The backend listens on port `9000` by default, matching the Vite development
proxy. Set `PORT` to use another backend port and update the proxy target in
`frontend/vite.config.js` to match. The backend serves API routes only; it does
not build or serve frontend `dist` output. Configure `MONGO_URI` and
`JWT_SECRET_KEY` in the backend environment before starting the API.

Configure `GOOGLE_API_KEY` in the backend environment for Google Generative AI
embeddings used by PDF indexing and search.