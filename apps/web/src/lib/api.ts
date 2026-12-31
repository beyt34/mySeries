// API istemcisi. Tipler sunucuyla ortak sözleşmeden gelir; arayüz TMDB'ye doğrudan gitmez.
import type {
  ApiError,
  AppStatus,
  BackupInfo,
  ChangeResult,
  ErrorCode,
  LibraryItem,
  MarkWatchedInput,
  PersonDetail,
  ProviderOption,
  SearchPage,
  SearchResult,
  SyncRun,
  TitleDetail,
  UnmarkWatchedInput,
  UpdateItem,
  UpdateLibraryInput,
} from '@myseries/core/contract';

export class ApiFailure extends Error {
  readonly code: ErrorCode | 'UNREACHABLE';

  constructor(code: ApiFailure['code'], message: string) {
    super(message);
    this.name = 'ApiFailure';
    this.code = code;
  }
}

async function request<T>(method: string, path: string, options: { body?: unknown; signal?: AbortSignal } = {}): Promise<T> {
  const { body, signal } = options;
  let response: Response;
  try {
    response = await fetch(`/api${path}`, {
      method,
      // Sekme kapanırken gönderilen değişiklik yarıda kesilmez.
      keepalive: method !== 'GET',
      ...(signal && { signal }),
      ...(body !== undefined && { body: JSON.stringify(body), headers: { 'Content-Type': 'application/json' } }),
    });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new ApiFailure('UNREACHABLE', 'Portala ulaşılamıyor. Portal kapanmış olabilir.');
  }
  if (!response.ok) {
    const failure = (await response.json().catch(() => null)) as ApiError | null;
    throw new ApiFailure(
      failure?.error.code ?? 'INTERNAL',
      failure?.error.message ?? `Portal yanıt vermedi (HTTP ${response.status}).`,
    );
  }
  return (response.status === 204 ? undefined : await response.json()) as T;
}

const get = <T>(path: string, signal?: AbortSignal) => request<T>('GET', path, signal && { signal });

export const api = {
  status: () => get<AppStatus>('/status'),
  search: (query: string, page: number, signal?: AbortSignal) =>
    get<SearchPage>(`/search?${new URLSearchParams({ q: query, page: String(page) })}`, signal),
  searchSimilar: (query: string, signal?: AbortSignal) =>
    get<SearchResult[]>(`/search/similar?${new URLSearchParams({ q: query })}`, signal),
  title: (tmdbId: number, signal?: AbortSignal) => get<TitleDetail>(`/titles/${tmdbId}`, signal),
  person: (personId: number, signal?: AbortSignal) => get<PersonDetail>(`/people/${personId}`, signal),
  providers: () => get<ProviderOption[]>('/providers'),
  library: () => get<LibraryItem[]>('/library'),
  updates: () => get<UpdateItem[]>('/updates'),

  updateLibrary: (tmdbId: number, body: UpdateLibraryInput) => request<ChangeResult>('PUT', `/library/${tmdbId}`, { body }),
  removeFromLibrary: (tmdbId: number) => request<ChangeResult>('DELETE', `/library/${tmdbId}`),
  markWatched: (body: MarkWatchedInput) => request<ChangeResult>('POST', '/watches', { body }),
  unmarkWatched: (body: UnmarkWatchedInput) => request<ChangeResult>('POST', '/watches/remove', { body }),
  undo: (undoId: string) => request<void>('POST', `/undo/${undoId}`),
  markUpdatesSeen: (tmdbId: number) => request<void>('POST', '/updates/seen', { body: { tmdbId } }),

  startSync: () => request<SyncRun>('POST', '/sync'),
  createBackup: () => request<BackupInfo>('POST', '/backup'),
  exportUrl: '/api/export',
};
