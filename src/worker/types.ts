export interface KVNamespaceLike {
    get(key: string, type?: "text"): Promise<string | null>;
    get<T>(key: string, type: "json"): Promise<T | null>;
    put(
        key: string,
        value: string,
        options?: { expirationTtl?: number },
    ): Promise<void>;
}

export interface WorkerEnv {
    ASSETS: {
        fetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response>;
    };
    LISTENBRAINZ_USERNAME?: string;
    LISTENBRAINZ_TOKEN?: string;
    GUESTBOOK_KV?: KVNamespaceLike;
    REACTIONS_KV?: KVNamespaceLike;
    GUESTBOOK_ADMIN_TOKEN?: string;
}

export interface ExecutionContextLike {
    waitUntil(promise: Promise<unknown>): void;
}
