import ast
import json
import os
import uuid
from datetime import datetime
from pathlib import Path
from typing import Optional

from fastapi import FastAPI, APIRouter, Request, HTTPException, Depends
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel


# --- In-memory stores ---
TODOS: list[dict] = []
SESSIONS: dict[str, str] = {}  # token -> username
APP_PASSWORD = os.environ.get("TODO_PASSWORD", "todo")
_counter = 0
DB_PATH = Path(__file__).with_name("tods.txt")


def _next_id() -> int:
    global _counter
    if len(TODOS) == 0:
        _counter = 1
    else:
        _counter = max(todo["id"] for todo in TODOS) + 1
    return _counter


def _load_todos() -> list[dict]:
    if not DB_PATH.exists():
        return []

    raw = DB_PATH.read_text(encoding="utf-8").strip()
    if not raw:
        return []

    try:
        todos = json.loads(raw)
    except json.JSONDecodeError:
        todos = ast.literal_eval(raw)

    if not isinstance(todos, list):
        raise ValueError("Todo DB must contain a list")

    return todos


def _save_todos() -> None:
    DB_PATH.write_text(json.dumps(TODOS), encoding="utf-8")


# --- Auth helpers ---
def get_token(request: Request) -> Optional[str]:
    auth = request.headers.get("authorization", "")
    if auth.startswith("Bearer "):
        return auth[7:]
    return None


def require_auth(request: Request) -> str:
    token = get_token(request)
    if not token or token not in SESSIONS:
        raise HTTPException(status_code=401, detail="Not authenticated")
    return SESSIONS[token]


# --- Models ---
class LoginRequest(BaseModel):
    password: str


class TodoCreate(BaseModel):
    text: str


class TodoUpdate(BaseModel):
    text: Optional[str] = None
    done: Optional[bool] = None


def create_app(static_dir: str) -> FastAPI:
    api = APIRouter()

    @api.get("/health")
    def health():
        return {"ok": True}

    # --- Auth ---
    @api.post("/login")
    def login(body: LoginRequest):
        if body.password != APP_PASSWORD:
            raise HTTPException(status_code=401, detail="Wrong password")
        token = uuid.uuid4().hex
        SESSIONS[token] = "user"
        global TODOS
        TODOS = _load_todos()
        return {"token": token}

    @api.post("/logout")
    def logout(request: Request):
        token = get_token(request)
        if token and token in SESSIONS:
            del SESSIONS[token]
        return {"ok": True}

    @api.get("/me")
    def me(request: Request):
        try:
            require_auth(request)
            return {"authenticated": True}
        except HTTPException:
            return {"authenticated": False}

    # --- Todos ---
    @api.get("/todos")
    def list_todos(request: Request):
        require_auth(request)
        return TODOS

    @api.post("/todos")
    def create_todo(body: TodoCreate, request: Request):
        require_auth(request)
        todo = {
            "id": _next_id(),
            "text": body.text,
            "done": False,
            "created_at": datetime.utcnow().isoformat(),
        }
        TODOS.append(todo)
        _save_todos()
        return todo

    @api.patch("/todos/{todo_id}")
    def update_todo(todo_id: int, body: TodoUpdate, request: Request):
        require_auth(request)
        for todo in TODOS:
            if todo["id"] == todo_id:
                if body.text is not None:
                    todo["text"] = body.text
                if body.done is not None:
                    todo["done"] = body.done
                _save_todos()
                return todo
        raise HTTPException(status_code=404, detail="Todo not found")

    @api.delete("/todos/{todo_id}")
    def delete_todo(todo_id: int, request: Request):
        require_auth(request)
        for i, todo in enumerate(TODOS):
            if todo["id"] == todo_id:
                TODOS.pop(i)
                _save_todos()
                return {"ok": True}
        raise HTTPException(status_code=404, detail="Todo not found")

    app = FastAPI()
    app.include_router(api, prefix="/api")

    if os.path.isdir(static_dir):
        assets_dir = os.path.join(static_dir, "assets")
        if os.path.isdir(assets_dir):
            app.mount("/assets", StaticFiles(directory=assets_dir), name="assets")

        @app.get("/{path:path}")
        async def spa_fallback(request: Request, path: str):
            file_path = os.path.join(static_dir, path)
            if path and os.path.isfile(file_path):
                return FileResponse(file_path)
            return FileResponse(
                os.path.join(static_dir, "index.html"),
                headers={
                    "Cache-Control": "no-cache, no-store, must-revalidate",
                    "Pragma": "no-cache",
                    "Expires": "0",
                },
            )

    return app
