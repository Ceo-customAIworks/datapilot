export type Attempt = {
  sql?: string;
  model?: string;
  prompt_tokens?: number;
  completion_tokens?: number;
  latency_ms?: number;
  raw?: string;
  status?: string;
  error?: string;
};

export type AskResponse = {
  question?: string;
  sql?: string | null;
  result?: { columns: string[]; rows: unknown[][]; truncated?: boolean } | null;
  error?: string | null;
  attempts?: Attempt[];
  final_attempt?: number;
  generation?: {
    model?: string;
    latency_ms?: number;
    prompt_tokens?: number;
    completion_tokens?: number;
  };
};

export type Tab = "demo" | "pipeline" | "practices";
