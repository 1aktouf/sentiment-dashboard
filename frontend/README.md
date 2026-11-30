# Sentiment Dashboard — frontend (React + Vite)

The web interface for the sentiment API in `../backend`.

## Run it

The backend must be running first (see `../backend/README.md`). Then, in a second terminal:

```
cd frontend
npm install
npm run dev
```

Open http://localhost:5173 and log in with the demo account (`demo` / `demo-password`).

The app talks to the API at `http://127.0.0.1:8000`. To use a different address, set `VITE_API_URL` before `npm run dev`.

## Built with

React 19, Vite 8, React Router, Recharts (charts) and Tailwind CSS 4.
