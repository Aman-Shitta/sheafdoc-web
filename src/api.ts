const KEY = 'paperlane.key';

// A key passed as #key=... (printed by start.sh) is stored and removed from the address bar.
const fromHash = new URLSearchParams(location.hash.slice(1)).get('key');
if (fromHash) {
  localStorage.setItem(KEY, fromHash);
  history.replaceState(null, '', location.pathname);
}

export const getKey = () => localStorage.getItem(KEY) ?? '';
export const setKey = (k: string) => (k ? localStorage.setItem(KEY, k) : localStorage.removeItem(KEY));

async function send(path: string, init: RequestInit = {}) {
  const res = await fetch(path, { ...init, headers: { 'X-API-Key': getKey(), ...init.headers } });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.error ?? `Request failed (${res.status})`);
  }
  return res;
}

export const get = async <T>(path: string): Promise<T> => (await send(path)).json();
export const del = async (path: string) => (await send(path, { method: 'DELETE' })).json();
export const postJSON = async <T>(path: string, body: unknown): Promise<T> =>
  (await send(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })).json();
export const postForm = async <T>(path: string, form: FormData): Promise<T> =>
  (await send(path, { method: 'POST', body: form })).json();
export const getBlob = async (path: string) => (await send(path)).blob();

export type Block = { id: string; page: number; block_type: string; bbox?: number[]; html: string; markdown: string };
export type PageInfo = { page: number; width: number; height: number };
export type FailedPage = { page: number; error: string; tried_tokens: number };
export type Result = {
  failed_pages?: FailedPage[];
  request_id: string;
  status: 'queued' | 'processing' | 'complete' | 'failed';
  filename: string;
  model_credit?: string;
  page_count: number;
  pages_done: number;
  error: string | null;
  markdown?: string;
  markdown_pages?: string[];
  html?: string;
  html_pages?: string[];
  json?: unknown;
  chunks?: Block[];
  pages?: PageInfo[];
  extraction_schema_json?: string;
  citations?: { fields: Record<string, string[]>; unverified: string[] };
};
export type Job = { request_id: string; kind: 'convert' | 'extract' | 'statement' | 'record'; status: string; filename: string; page_count: number; created_at: string };
export type Key = { id: string; name: string; prefix: string; created_at: string; last_used_at: string | null; revoked_at: string | null };
export type Schema = { schema_id: string; name: string; page_schema: string };
export type Account = {
  account: { name: string; monthly_page_limit: number; pages_this_month: number };
  usage: { day: string; kind: string; pages: number; requests: number }[];
  limits: { max_upload_mb: number; max_pages: number; rate_per_minute: number; result_ttl_hours: number };
};

export const putJSON = async <T>(path: string, body: unknown): Promise<T> =>
  (await send(path, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })).json();

// The operator token lives only for the browser tab.
const ADMIN = 'paperlane.admin';
export const getAdminToken = () => sessionStorage.getItem(ADMIN) ?? '';
export const setAdminToken = (t: string) => (t ? sessionStorage.setItem(ADMIN, t) : sessionStorage.removeItem(ADMIN));

export async function admin<T>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(`/admin/v1${path}`, {
    method,
    headers: { Authorization: `Bearer ${getAdminToken()}`, 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(data?.error ?? `Request failed (${res.status})`);
  return data as T;
}

export type Customer = { id: string; name: string; monthly_page_limit: number; disabled: boolean; created_at: string; pages_this_month: number };
export type Health = { ok: boolean; model: string; credit: string; checks: Record<string, boolean> };

export type Check = {
  state: 'balanced' | 'mismatch' | 'unverified' | 'empty';
  money_in: string; money_out: string; computed_closing: string; difference: string; rows_to_review: number;
};
export type Txn = {
  id: string; page: number; block_id: string; date: string; description: string; amount: string; balance: string;
  unread?: string; guessed: boolean; edited: boolean; issues?: string[]; bbox?: number[]; bbox_exact?: boolean;
};
export type Ledger = { opening_balance: string; closing_balance: string; transactions: Txn[]; check: Check };
export type Statement = Partial<Ledger> & {
  failed_pages?: FailedPage[];
  request_id: string; status: Result['status']; filename: string; page_count: number; pages_done: number;
  error: string | null; expires_at: string; model_credit?: string; pages?: PageInfo[]; blocks?: Block[];
};
export type StatementItem = {
  request_id: string; filename: string; status: Result['status']; page_count: number; pages_done: number;
  error: string; created_at: string; check?: Check['state']; transactions?: number; rows_to_review?: number;
};

export type RecordType = { key: string; name: string; description: string; main: string; schema: { properties: Record<string, any> } };
export type Issue = { level: 'warn' | 'info'; text: string };
export type RecordCheck = { state: 'ok' | 'mismatch' | 'unverified' | 'empty'; headline: string; checks: { name: string; status: string; detail: string }[]; issues: Record<string, Issue[]> };
export type Row = Record<string, string | number | undefined> & { _id: string };
export type RecordData = Record<string, string | number | Row[] | undefined>;
export type RecordView = {
  failed_pages?: FailedPage[];
  request_id: string; status: Result['status']; filename: string; page_count: number; pages_done: number; error: string | null;
  expires_at: string; model_credit?: string; type: string; type_name: string;
  data?: RecordData; check?: RecordCheck; to_review?: number;
  citations?: { fields: Record<string, string[]>; unverified: string[] };
  unverified_paths?: string[];
  boxes?: Record<string, { bbox: number[]; exact: boolean; page: number }>;
  pages?: PageInfo[]; blocks?: Block[];
};
export type RecordItem = {
  request_id: string; filename: string; status: Result['status']; page_count: number; pages_done: number; error: string; created_at: string;
  type: string; state?: RecordCheck['state']; headline?: string; to_review?: number; rows?: number;
};

let types: Promise<RecordType[]> | undefined;
/** The document types the server offers, fetched once. */
export const loadTypes = () => (types ??= get<{ types: RecordType[] }>('/api/v1/types').then((r) => r.types).catch((e) => { types = undefined; throw e; }));
export const title = (s: string) => s.replace(/_/g, ' ').replace(/\bid\b/gi, 'ID').replace(/^./, (c) => c.toUpperCase());
