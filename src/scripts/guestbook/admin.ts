const ADMIN_STORAGE_KEY = "srikresna-gb-admin";

export function readStoredAdminToken(): string {
    try {
        return sessionStorage.getItem(ADMIN_STORAGE_KEY) || "";
    } catch {
        return "";
    }
}

export function writeStoredAdminToken(token: string): void {
    try {
        if (token) {
            sessionStorage.setItem(ADMIN_STORAGE_KEY, token);
        } else {
            sessionStorage.removeItem(ADMIN_STORAGE_KEY);
        }
    } catch {
        return;
    }
}

export function resolveAdminToken(): string {
    const params = new URLSearchParams(window.location.search);
    const wantsAdmin = params.get("admin") === "1";
    let token = readStoredAdminToken();
    if (wantsAdmin && !token) {
        const entered = window.prompt("Enter guestbook admin token:")?.trim() ?? "";
        if (entered) {
            token = entered;
            writeStoredAdminToken(entered);
        }
    }
    return token;
}

export async function requestDeleteEntry(
    id: string,
    token: string,
): Promise<"ok" | "unauthorized" | "error"> {
    try {
        const res = await fetch(`/api/guestbook?id=${encodeURIComponent(id)}`, {
            method: "DELETE",
            headers: {
                Authorization: `Bearer ${token}`,
            },
        });
        if (res.status === 401) return "unauthorized";
        return res.ok ? "ok" : "error";
    } catch {
        return "error";
    }
}
