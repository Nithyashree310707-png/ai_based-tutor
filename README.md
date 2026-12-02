# CodeSage

CodeSage is an AI-powered Socratic tutor that helps beginner developers independently understand unfamiliar public GitHub repositories.

## Tech Stack

- **Frontend:** React, Vite, Tailwind CSS
- **Backend:** Node.js, Express.js
- **Integrations (upcoming milestones):** GitHub REST API, Gemini API

## Project Structure

- `client/` — React + Vite + Tailwind CSS frontend
- `server/` — Node.js + Express.js backend

## Local Setup (Milestone 1)

### 1. Backend

```bash
cd server
cp .env.example .env
npm install
npm run dev
```

The backend runs on `http://localhost:5000` by default and exposes `GET /api/health`.

### 2. Frontend

In a second terminal:

```bash
cd client
npm install
npm run dev
```

The frontend runs on `http://localhost:5173` and proxies `/api/*` requests to the backend.

### 3. Tests & Build

```bash
# Backend tests
cd server
npm test

# Frontend production build
cd client
npm run build
```
