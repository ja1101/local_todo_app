export type ApiStatus = "checking" | "connected" | "error";

export interface HealthResponse {
  ok: boolean;
}

export interface Todo {
  id: number;
  text: string;
  done: boolean;
  created_at: string;
}

export interface AuthState {
  token: string | null;
  authenticated: boolean;
}
