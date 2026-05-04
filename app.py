"""
Full-Stack To-Do App — Flask Backend
Python 3.8+ | JWT Auth | CORS for localhost:3000
"""

import logging
import uuid
import hashlib
import hmac
import os
from datetime import datetime, timedelta, timezone
from functools import wraps

import jwt
from flask import Flask, request, jsonify, g

# ---------------------------------------------------------------------------
# Logging
# ---------------------------------------------------------------------------
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(message)s",
    handlers=[
        logging.FileHandler("app.log"),
        logging.StreamHandler(),
    ],
)
logger = logging.getLogger(__name__)

# ---------------------------------------------------------------------------
# App setup
# ---------------------------------------------------------------------------
app = Flask(__name__)

SECRET_KEY: str = os.environ.get("JWT_SECRET", "super-secret-dev-key-change-in-prod")
JWT_ALGORITHM = "HS256"
JWT_EXPIRY_HOURS = 24

# In-memory stores (replace with a real DB in production)
users: dict[str, dict] = {}          # email -> {id, email, password_hash}
todos: dict[str, list] = {}          # user_id -> [todo, ...]


# ---------------------------------------------------------------------------
# CORS middleware — applied to every response
# ---------------------------------------------------------------------------
@app.after_request
def add_cors_headers(response):
    origin = request.headers.get("Origin", "")
    allowed_origins = {"http://localhost:3000", "http://127.0.0.1:3000"}
    if origin in allowed_origins:
        response.headers["Access-Control-Allow-Origin"] = origin
    response.headers["Access-Control-Allow-Methods"] = "GET,POST,PUT,DELETE,PATCH,OPTIONS"
    response.headers["Access-Control-Allow-Headers"] = "Content-Type,Authorization"
    response.headers["Access-Control-Allow-Credentials"] = "true"
    return response


@app.before_request
def handle_preflight():
    if request.method == "OPTIONS":
        from flask import make_response
        resp = make_response("", 204)
        return resp


# ---------------------------------------------------------------------------
# Request logging middleware
# ---------------------------------------------------------------------------
@app.before_request
def log_request():
    logger.info("→ %s %s  |  IP: %s", request.method, request.path, request.remote_addr)


@app.after_request
def log_response(response):
    logger.info("← %s %s  |  Status: %d", request.method, request.path, response.status_code)
    return response


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------
def hash_password(password: str) -> str:
    salt = os.urandom(16).hex()
    hashed = hashlib.pbkdf2_hmac("sha256", password.encode(), salt.encode(), 260_000).hex()
    return f"{salt}:{hashed}"


def verify_password(password: str, stored: str) -> bool:
    try:
        salt, hashed = stored.split(":", 1)
        expected = hashlib.pbkdf2_hmac("sha256", password.encode(), salt.encode(), 260_000).hex()
        return hmac.compare_digest(expected, hashed)
    except Exception:
        return False


def create_token(user_id: str, email: str) -> str:
    payload = {
        "sub": user_id,
        "email": email,
        "iat": datetime.now(tz=timezone.utc),
        "exp": datetime.now(tz=timezone.utc) + timedelta(hours=JWT_EXPIRY_HOURS),
    }
    return jwt.encode(payload, SECRET_KEY, algorithm=JWT_ALGORITHM)


def decode_token(token: str) -> dict:
    return jwt.decode(token, SECRET_KEY, algorithms=[JWT_ALGORITHM])


# ---------------------------------------------------------------------------
# Auth decorator
# ---------------------------------------------------------------------------
def require_auth(f):
    @wraps(f)
    def decorated(*args, **kwargs):
        auth_header = request.headers.get("Authorization", "")
        if not auth_header.startswith("Bearer "):
            logger.warning("Missing or malformed Authorization header")
            return jsonify({"error": "Missing or invalid token"}), 401
        token = auth_header[7:]
        try:
            payload = decode_token(token)
            g.user_id = payload["sub"]
            g.email = payload["email"]
        except jwt.ExpiredSignatureError:
            logger.warning("Expired token attempt")
            return jsonify({"error": "Token has expired"}), 401
        except jwt.InvalidTokenError as exc:
            logger.warning("Invalid token: %s", exc)
            return jsonify({"error": "Invalid token"}), 401
        return f(*args, **kwargs)
    return decorated


# ---------------------------------------------------------------------------
# Auth routes
# ---------------------------------------------------------------------------
@app.post("/register")
def register():
    data = request.get_json(silent=True) or {}
    email: str = (data.get("email") or "").strip().lower()
    password: str = data.get("password") or ""
    name: str = (data.get("name") or "").strip()

    if not email or not password:
        return jsonify({"error": "Email and password are required"}), 400
    if len(password) < 6:
        return jsonify({"error": "Password must be at least 6 characters"}), 400
    if email in users:
        return jsonify({"error": "An account with this email already exists"}), 409

    user_id = str(uuid.uuid4())
    users[email] = {
        "id": user_id,
        "email": email,
        "name": name or email.split("@")[0],
        "password_hash": hash_password(password),
        "created_at": datetime.now(tz=timezone.utc).isoformat(),
    }
    todos[user_id] = []
    logger.info("New user registered: %s (id=%s)", email, user_id)

    token = create_token(user_id, email)
    return jsonify({
        "message": "Account created successfully",
        "token": token,
        "user": {"id": user_id, "email": email, "name": users[email]["name"]},
    }), 201


@app.post("/login")
def login():
    data = request.get_json(silent=True) or {}
    email: str = (data.get("email") or "").strip().lower()
    password: str = data.get("password") or ""

    user = users.get(email)
    if not user or not verify_password(password, user["password_hash"]):
        logger.warning("Failed login attempt for email: %s", email)
        return jsonify({"error": "Invalid email or password"}), 401

    token = create_token(user["id"], email)
    logger.info("User logged in: %s", email)
    return jsonify({
        "message": "Login successful",
        "token": token,
        "user": {"id": user["id"], "email": email, "name": user["name"]},
    }), 200


@app.get("/protected")
@require_auth
def protected():
    return jsonify({
        "message": "Token is valid",
        "user": {"id": g.user_id, "email": g.email},
    }), 200


# ---------------------------------------------------------------------------
# To-Do routes (all protected)
# ---------------------------------------------------------------------------
@app.get("/todos")
@require_auth
def get_todos():
    user_todos = todos.get(g.user_id, [])
    return jsonify({"todos": user_todos}), 200


@app.post("/todos")
@require_auth
def create_todo():
    data = request.get_json(silent=True) or {}
    title: str = (data.get("title") or "").strip()
    if not title:
        return jsonify({"error": "Title is required"}), 400

    todo = {
        "id": str(uuid.uuid4()),
        "title": title,
        "description": (data.get("description") or "").strip(),
        "completed": False,
        "priority": data.get("priority", "medium"),
        "created_at": datetime.now(tz=timezone.utc).isoformat(),
    }
    todos.setdefault(g.user_id, []).append(todo)
    logger.info("Todo created by %s: %s", g.email, title)
    return jsonify({"todo": todo}), 201


@app.patch("/todos/<todo_id>")
@require_auth
def update_todo(todo_id: str):
    user_todos = todos.get(g.user_id, [])
    todo = next((t for t in user_todos if t["id"] == todo_id), None)
    if not todo:
        return jsonify({"error": "Todo not found"}), 404

    data = request.get_json(silent=True) or {}
    if "title" in data:
        todo["title"] = data["title"].strip()
    if "description" in data:
        todo["description"] = data["description"].strip()
    if "completed" in data:
        todo["completed"] = bool(data["completed"])
    if "priority" in data:
        todo["priority"] = data["priority"]

    todo["updated_at"] = datetime.now(tz=timezone.utc).isoformat()
    return jsonify({"todo": todo}), 200


@app.delete("/todos/<todo_id>")
@require_auth
def delete_todo(todo_id: str):
    user_todos = todos.get(g.user_id, [])
    before = len(user_todos)
    todos[g.user_id] = [t for t in user_todos if t["id"] != todo_id]
    if len(todos[g.user_id]) == before:
        return jsonify({"error": "Todo not found"}), 404
    logger.info("Todo deleted by %s: %s", g.email, todo_id)
    return jsonify({"message": "Todo deleted"}), 200


# ---------------------------------------------------------------------------
# Error handlers
# ---------------------------------------------------------------------------
@app.errorhandler(404)
def not_found(e):
    logger.error("404 Not Found: %s", request.path)
    return jsonify({"error": "Route not found"}), 404


@app.errorhandler(405)
def method_not_allowed(e):
    return jsonify({"error": "Method not allowed"}), 405


@app.errorhandler(500)
def internal_error(e):
    logger.exception("500 Internal Server Error")
    return jsonify({"error": "Internal server error"}), 500


# ---------------------------------------------------------------------------
if __name__ == "__main__":
    logger.info("Starting To-Do API on http://localhost:5000")
    app.run(host="0.0.0.0", port=5000, debug=True)
