# Taska — Full-Stack To-Do App

A full-stack To-Do application with a **Python 3 / Flask** backend and a **React 18 + TypeScript** frontend. Features JWT authentication, protected routes, full CRUD for tasks, and a polished editorial UI.

---

## Project Structure

```
todo-app/
├── backend/
│   ├── app.py            # Flask REST API
│   ├── requirements.txt
│   └── app.log           # Created at runtime
└── frontend/
    ├── src/
    │   ├── context/
    │   │   └── AuthContext.tsx   # Auth state + API helper
    │   ├── components/
    │   │   ├── ProtectedRoute.tsx
    │   │   └── Spinner.tsx
    │   ├── pages/
    │   │   ├── LoginPage.tsx
    │   │   ├── RegisterPage.tsx
    │   │   └── TodosPage.tsx     # Protected main page
    │   ├── types/
    │   │   └── index.ts          # All TypeScript interfaces
    │   ├── App.tsx
    │   ├── main.tsx
    │   └── index.css
    ├── index.html
    ├── package.json
    ├── tsconfig.json
    └── vite.config.ts
```

---

## Getting Started

### 1 — Backend

```bash
cd todo-app/backend

# Install dependencies
pip install -r requirements.txt

# Run the server  (http://localhost:5000)
python app.py
```

The server starts on **`http://localhost:5000`** with hot-reload enabled.

### 2 — Frontend

```bash
cd todo-app/frontend

# Install dependencies
npm install

# Start the dev server  (http://localhost:3000)
npm run dev
```

The app opens on **`http://localhost:3000`**.

---

## API Reference

All protected endpoints require the header:
```
Authorization: Bearer <token>
```

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| `POST` | `/register` | — | Create account → returns JWT |
| `POST` | `/login` | — | Authenticate → returns JWT |
| `GET` | `/protected` | ✓ | Verify token validity |
| `GET` | `/todos` | ✓ | List current user's todos |
| `POST` | `/todos` | ✓ | Create a new todo |
| `PATCH` | `/todos/:id` | ✓ | Update a todo (title/description/completed/priority) |
| `DELETE` | `/todos/:id` | ✓ | Delete a todo |

### Example: Register

```bash
curl -X POST http://localhost:5000/register \
  -H "Content-Type: application/json" \
  -d '{"name": "Jane", "email": "jane@example.com", "password": "secret123"}'
```

Response `201`:
```json
{
  "message": "Account created successfully",
  "token": "<jwt>",
  "user": { "id": "...", "email": "jane@example.com", "name": "Jane" }
}
```

### Example: Create Todo

```bash
curl -X POST http://localhost:5000/todos \
  -H "Authorization: Bearer <token>" \
  -H "Content-Type: application/json" \
  -d '{"title": "Buy groceries", "priority": "high"}'
```

---

## Features

### Backend (`app.py`)
- **Flask REST API** (Python 3.8+) with full CRUD for todos and auth routes
- **JWT tokens** via `PyJWT` — issued on register/login, verified on protected routes
- **Secure password storage** using PBKDF2-HMAC-SHA256 with random salt (260,000 iterations)
- **`Authorization: Bearer`** header validation via `@require_auth` decorator
- **Request/response logging** to `app.log` using Python's `logging` module
- **CORS** manually applied via `@app.after_request` for `http://localhost:3000`
- **Preflight (`OPTIONS`) handling** for browser cross-origin requests

### Frontend (`React 18 + TypeScript`)
- **Strict TypeScript** — no `any` types; all interfaces defined in `src/types/index.ts`
- **Auth context** (`AuthContext.tsx`) with `useState`/`useEffect`/`useCallback`; token persisted in `localStorage`
- **Protected route** component redirects unauthenticated users to `/login`
- **Session restore** — on page load, existing token is verified against `GET /protected`
- **Loading spinners** on all async operations; error messages displayed inline
- **Optimistic UI** — todo toggles/deletes update instantly, revert on failure
- **Task priorities** — Low / Medium / High with colour-coded badges
- **Filter tabs** — All / Active / Completed with live counts
- **Progress bar** — shows completion percentage
- **Responsive** — works on mobile and desktop

---

## Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `JWT_SECRET` | `super-secret-dev-key-change-in-prod` | JWT signing secret — **change in production** |

```bash
JWT_SECRET=my-very-secure-secret python app.py
```

---

## Notes

- **Data is in-memory** — restarting the backend clears all users and todos. Replace the `users` / `todos` dicts with a real database (e.g. SQLite + SQLAlchemy) for persistence.
- Passwords are hashed with PBKDF2-HMAC-SHA256 (not stored in plaintext).
- Tokens expire after **24 hours**.
- The frontend's Vite dev server proxies `/api/*` to `localhost:5000` for convenience, but direct `http://localhost:5000` calls are used (CORS is handled on the backend).
