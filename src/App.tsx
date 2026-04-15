import { useState, useEffect, useCallback } from "react";
import type { Todo } from "./types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Card, CardContent } from "@/components/ui/card";
import { Plus, LogOut, ListChecks, Loader2 } from "lucide-react";

const TOKEN_KEY = "todo_token";

function App() {
  const [token, setToken] = useState<string | null>(() => localStorage.getItem(TOKEN_KEY));
  const [todos, setTodos] = useState<Todo[]>([]);
  const [newText, setNewText] = useState("");
  const [password, setPassword] = useState("");
  const [loginError, setLoginError] = useState("");
  const [loading, setLoading] = useState(false);
  const [authChecking, setAuthChecking] = useState(true);

  const authHeaders = useCallback(
    () => ({ Authorization: `Bearer ${token}` }),
    [token]
  );

  // Check if stored token is still valid
  useEffect(() => {
    if (!token) {
      setAuthChecking(false);
      return;
    }
    fetch("/api/me", { headers: authHeaders() })
      .then((r) => r.json())
      .then((data) => {
        if (!data.authenticated) {
          localStorage.removeItem(TOKEN_KEY);
          setToken(null);
        }
      })
      .catch(() => {
        localStorage.removeItem(TOKEN_KEY);
        setToken(null);
      })
      .finally(() => setAuthChecking(false));
  }, []); // only on mount

  // Fetch todos when authenticated
  useEffect(() => {
    if (!token) return;
    setLoading(true);
    fetch("/api/todos", { headers: authHeaders() })
      .then((r) => {
        if (r.status === 401) {
          localStorage.removeItem(TOKEN_KEY);
          setToken(null);
          return [];
        }
        return r.json();
      })
      .then((data) => setTodos(Array.isArray(data) ? data : []))
      .catch(() => setTodos([]))
      .finally(() => setLoading(false));
  }, [token, authHeaders]);

  const login = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError("");
    try {
      const res = await fetch("/api/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      if (!res.ok) {
        setLoginError("Wrong password");
        return;
      }
      const data = await res.json();
      localStorage.setItem(TOKEN_KEY, data.token);
      setToken(data.token);
      setPassword("");
    } catch {
      setLoginError("Connection error");
    }
  };

  const logout = async () => {
    try {
      await fetch("/api/logout", {
        method: "POST",
        headers: authHeaders(),
      });
    } catch {
      // ignore
    }
    localStorage.removeItem(TOKEN_KEY);
    setToken(null);
    setTodos([]);
  };

  const addTodo = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = newText.trim();
    if (!text) return;
    setNewText("");
    try {
      const res = await fetch("/api/todos", {
        method: "POST",
        headers: { ...authHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({ text }),
      });
      const todo = await res.json();
      setTodos((prev) => [...prev, todo]);
    } catch {
      // revert
      setNewText(text);
    }
  };

  const toggleTodo = async (todo: Todo) => {
    const newDone = !todo.done;
    setTodos((prev) =>
      prev.map((t) => (t.id === todo.id ? { ...t, done: newDone } : t))
    );
    try {
      await fetch(`/api/todos/${todo.id}`, {
        method: "PATCH",
        headers: { ...authHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({ done: newDone }),
      });
    } catch {
      setTodos((prev) =>
        prev.map((t) => (t.id === todo.id ? { ...t, done: todo.done } : t))
      );
    }
  };

  const deleteTodo = async (id: number) => {
    const prev = todos;
    setTodos((t) => t.filter((x) => x.id !== id));
    try {
      await fetch(`/api/todos/${id}`, {
        method: "DELETE",
        headers: authHeaders(),
      });
    } catch {
      setTodos(prev);
    }
  };

  // --- Loading state ---
  if (authChecking) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  // --- Login screen ---
  if (!token) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background px-4">
        <div className="w-full max-w-sm space-y-8">
          <div className="text-center space-y-2">
            <h1 className="font-serif text-5xl tracking-tight text-foreground">Todo</h1>
            <p className="text-muted-foreground text-sm">Enter your password to continue</p>
          </div>
          <form onSubmit={login} className="space-y-4">
            <Input
              type="password"
              placeholder="Password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="h-12 text-base bg-card border-border rounded-md"
              autoFocus
            />
            {loginError && (
              <p className="text-destructive text-sm text-center">{loginError}</p>
            )}
            <Button
              type="submit"
              className="w-full h-12 text-base font-medium rounded-md"
            >
              Sign in
            </Button>
          </form>
          <p className="text-muted-foreground text-xs text-center">
            Default password: <span className="font-medium text-foreground/70">todo</span>
          </p>
        </div>
      </div>
    );
  }

  // --- Main todo screen ---
  const remaining = todos.filter((t) => !t.done).length;

  return (
    <div className="min-h-screen bg-background">
      <div className="max-w-xl mx-auto px-4 py-12 space-y-8">
        {/* Header */}
        <div className="flex items-end justify-between">
          <div>
            <h1 className="font-serif text-5xl tracking-tight text-foreground">Todo</h1>
            <p className="text-muted-foreground text-sm mt-1">
              {remaining === 0
                ? todos.length === 0
                  ? "Start adding tasks"
                  : "All done ✓"
                : `${remaining} task${remaining !== 1 ? "s" : ""} remaining`}
            </p>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={logout}
            className="text-muted-foreground hover:text-foreground"
          >
            <LogOut className="h-4 w-4 mr-1" />
            Sign out
          </Button>
        </div>

        {/* Add form */}
        <form onSubmit={addTodo} className="flex gap-3">
          <Input
            value={newText}
            onChange={(e) => setNewText(e.target.value)}
            placeholder="What needs to be done?"
            className="h-11 flex-1 bg-card border-border rounded-md"
          />
          <Button
            type="submit"
            size="icon"
            className="h-11 w-11 shrink-0 rounded-md bg-accent hover:bg-accent/90 text-accent-foreground"
          >
            <Plus className="h-5 w-5" />
          </Button>
        </form>

        {/* Todo list */}
        {loading ? (
          <div className="flex justify-center py-12">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        ) : todos.length === 0 ? (
          <div className="text-center py-16 space-y-3">
            <ListChecks className="h-10 w-10 mx-auto text-muted-foreground/50" />
            <p className="text-muted-foreground">No tasks yet</p>
          </div>
        ) : (
          <div className="space-y-2">
            {todos.map((todo) => (
              <Card
                key={todo.id}
                className="group bg-card border-border transition-colors hover:border-accent/40"
              >
                <CardContent className="flex items-center gap-3 py-3 px-4">
                  <Checkbox
                    checked={todo.done}
                    onCheckedChange={() => toggleTodo(todo)}
                    className="shrink-0 data-[state=checked]:bg-accent data-[state=checked]:border-accent"
                  />
                  <span
                    className={`flex-1 text-sm transition-colors ${
                      todo.done
                        ? "line-through text-muted-foreground"
                        : "text-foreground"
                    }`}
                  >
                    {todo.text}
                  </span>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => deleteTodo(todo.id)}
                    className="opacity-0 group-hover:opacity-100 transition-opacity h-8 px-2 text-muted-foreground hover:text-destructive"
                  >
                    Delete
                  </Button>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export default App;
