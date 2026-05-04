import React, { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth, apiFetch } from "../context/AuthContext";
import Spinner from "../components/Spinner";
import type { Todo, CreateTodoPayload, Priority } from "../types";

const API_BASE = "http://localhost:5000";

// ─── Priority badge ──────────────────────────────────────────────────────────

function PriorityBadge({ priority }: { priority: Priority }) {
  const labels: Record<Priority, string> = { low: "Low", medium: "Med", high: "High" };
  return <span className={`priority-badge priority-${priority}`}>{labels[priority]}</span>;
}

// ─── Todo item ───────────────────────────────────────────────────────────────

interface TodoItemProps {
  todo: Todo;
  onToggle: (id: string, completed: boolean) => void;
  onDelete: (id: string) => void;
}

function TodoItem({ todo, onToggle, onDelete }: TodoItemProps) {
  return (
    <div className={`todo-item ${todo.completed ? "todo-done" : ""}`}>
      <button
        className="todo-check"
        onClick={() => onToggle(todo.id, !todo.completed)}
        aria-label={todo.completed ? "Mark incomplete" : "Mark complete"}
      >
        {todo.completed ? (
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
            <circle cx="8" cy="8" r="7.5" fill="var(--accent)" stroke="var(--accent)" />
            <path d="M4.5 8l2.5 2.5 4.5-4.5" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        ) : (
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
            <circle cx="8" cy="8" r="7.5" stroke="var(--border)" />
          </svg>
        )}
      </button>

      <div className="todo-body">
        <p className="todo-title">{todo.title}</p>
        {todo.description && <p className="todo-desc">{todo.description}</p>}
        <div className="todo-meta">
          <PriorityBadge priority={todo.priority} />
          <span className="todo-date">
            {new Date(todo.created_at).toLocaleDateString("en-US", {
              month: "short",
              day: "numeric",
            })}
          </span>
        </div>
      </div>

      <button
        className="todo-delete"
        onClick={() => onDelete(todo.id)}
        aria-label="Delete todo"
      >
        <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
          <path d="M1.5 1.5l11 11M12.5 1.5l-11 11" />
        </svg>
      </button>
    </div>
  );
}

// ─── Add todo form ────────────────────────────────────────────────────────────

interface AddTodoFormProps {
  onAdd: (payload: CreateTodoPayload) => Promise<void>;
  adding: boolean;
}

function AddTodoForm({ onAdd, adding }: AddTodoFormProps) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [priority, setPriority] = useState<Priority>("medium");
  const [open, setOpen] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    await onAdd({ title: title.trim(), description: description.trim(), priority });
    setTitle("");
    setDescription("");
    setPriority("medium");
    setOpen(false);
  };

  return (
    <div className="add-todo-card">
      {!open ? (
        <button className="add-todo-trigger" onClick={() => setOpen(true)}>
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <path d="M8 1v14M1 8h14" />
          </svg>
          Add a new task
        </button>
      ) : (
        <form onSubmit={handleSubmit} className="add-todo-form">
          <input
            type="text"
            placeholder="Task title..."
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="add-title-input"
            autoFocus
            required
          />
          <textarea
            placeholder="Description (optional)"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="add-desc-input"
            rows={2}
          />
          <div className="add-todo-footer">
            <div className="priority-select-group">
              {(["low", "medium", "high"] as Priority[]).map((p) => (
                <button
                  key={p}
                  type="button"
                  className={`priority-btn priority-btn-${p} ${priority === p ? "active" : ""}`}
                  onClick={() => setPriority(p)}
                >
                  {p}
                </button>
              ))}
            </div>
            <div className="add-actions">
              <button type="button" className="btn-ghost" onClick={() => setOpen(false)}>
                Cancel
              </button>
              <button type="submit" className="btn-primary btn-sm" disabled={adding}>
                {adding ? <Spinner size={14} color="#fff" /> : "Add Task"}
              </button>
            </div>
          </div>
        </form>
      )}
    </div>
  );
}

// ─── Main page ────────────────────────────────────────────────────────────────

type FilterType = "all" | "active" | "completed";

export default function TodosPage() {
  const { user, token, logout } = useAuth();
  const navigate = useNavigate();

  const [todos, setTodos] = useState<Todo[]>([]);
  const [loading, setLoading] = useState(true);
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<FilterType>("all");

  const authFetch = useCallback(
    <T,>(path: string, options?: RequestInit) =>
      apiFetch<T>(`${API_BASE}${path}`, options ?? {}, token ?? undefined),
    [token]
  );

  // Load todos
  useEffect(() => {
    if (!token) return;
    setLoading(true);
    authFetch<{ todos: Todo[] }>("/todos")
      .then((res) => setTodos(res.todos))
      .catch((err: unknown) =>
        setError(err instanceof Error ? err.message : "Failed to load todos.")
      )
      .finally(() => setLoading(false));
  }, [token, authFetch]);

  const handleAdd = async (payload: CreateTodoPayload) => {
    setAdding(true);
    setError(null);
    try {
      const res = await authFetch<{ todo: Todo }>("/todos", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      setTodos((prev) => [res.todo, ...prev]);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to add task.");
    } finally {
      setAdding(false);
    }
  };

  const handleToggle = async (id: string, completed: boolean) => {
    setTodos((prev) =>
      prev.map((t) => (t.id === id ? { ...t, completed } : t))
    );
    try {
      await authFetch<{ todo: Todo }>(`/todos/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ completed }),
      });
    } catch {
      // Revert on failure
      setTodos((prev) =>
        prev.map((t) => (t.id === id ? { ...t, completed: !completed } : t))
      );
    }
  };

  const handleDelete = async (id: string) => {
    const removed = todos.find((t) => t.id === id);
    setTodos((prev) => prev.filter((t) => t.id !== id));
    try {
      await authFetch<{ message: string }>(`/todos/${id}`, { method: "DELETE" });
    } catch {
      if (removed) setTodos((prev) => [...prev, removed]);
    }
  };

  const handleLogout = () => {
    logout();
    navigate("/login");
  };

  const filtered = todos.filter((t) => {
    if (filter === "active") return !t.completed;
    if (filter === "completed") return t.completed;
    return true;
  });

  const completedCount = todos.filter((t) => t.completed).length;
  const totalCount = todos.length;

  return (
    <div className="app-page">
      {/* Header */}
      <header className="app-header">
        <div className="header-brand">
          <span className="brand-icon">✦</span>
          <span className="brand-name">Taska</span>
        </div>
        <div className="header-user">
          <span className="user-name">Hello, {user?.name ?? user?.email}</span>
          <button className="btn-ghost btn-sm" onClick={handleLogout}>
            Sign out
          </button>
        </div>
      </header>

      <main className="app-main">
        {/* Progress */}
        <div className="progress-section">
          <div className="progress-info">
            <h2 className="progress-title">My Tasks</h2>
            <span className="progress-count">
              {completedCount}/{totalCount} completed
            </span>
          </div>
          <div className="progress-bar">
            <div
              className="progress-fill"
              style={{ width: totalCount > 0 ? `${(completedCount / totalCount) * 100}%` : "0%" }}
            />
          </div>
        </div>

        {error && (
          <div className="alert alert-error" style={{ marginBottom: "1rem" }}>
            {error}
          </div>
        )}

        {/* Add task */}
        <AddTodoForm onAdd={handleAdd} adding={adding} />

        {/* Filter tabs */}
        <div className="filter-tabs">
          {(["all", "active", "completed"] as FilterType[]).map((f) => (
            <button
              key={f}
              className={`filter-tab ${filter === f ? "active" : ""}`}
              onClick={() => setFilter(f)}
            >
              {f.charAt(0).toUpperCase() + f.slice(1)}
              <span className="tab-count">
                {f === "all" ? todos.length : f === "active" ? todos.filter((t) => !t.completed).length : completedCount}
              </span>
            </button>
          ))}
        </div>

        {/* Todo list */}
        <div className="todo-list">
          {loading ? (
            <div className="list-empty">
              <Spinner size={32} color="var(--accent)" />
            </div>
          ) : filtered.length === 0 ? (
            <div className="list-empty">
              <p className="empty-text">
                {filter === "completed"
                  ? "No completed tasks yet."
                  : filter === "active"
                  ? "No active tasks."
                  : "No tasks yet. Add one above!"}
              </p>
            </div>
          ) : (
            filtered.map((todo) => (
              <TodoItem
                key={todo.id}
                todo={todo}
                onToggle={handleToggle}
                onDelete={handleDelete}
              />
            ))
          )}
        </div>
      </main>
    </div>
  );
}
