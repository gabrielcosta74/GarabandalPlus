import { supabaseBrowser } from "./supabase-browser";

/** Calls an admin endpoint as the signed-in admin and returns its JSON. */
export async function adminFetch<T = unknown>(
  url: string,
  init: RequestInit = {},
): Promise<T> {
  const {
    data: { session },
  } = await supabaseBrowser.auth.getSession();
  if (!session) throw new Error("A sessão expirou. Inicie sessão novamente.");
  const response = await fetch(url, {
    cache: "no-store",
    ...init,
    headers: { ...init.headers, Authorization: `Bearer ${session.access_token}` },
  });
  if (!response.ok) {
    if (response.status === 401 || response.status === 403)
      throw new Error("A sessão expirou ou não tem acesso a estes dados.");
    const body = await response.json().catch(() => null);
    throw new Error(body?.error || "Não foi possível carregar os dados.");
  }
  return response.json();
}

/** Downloads a file the admin area prepares, with the name the server gives it. */
export async function adminDownload(url: string, fallback: string) {
  const {
    data: { session },
  } = await supabaseBrowser.auth.getSession();
  if (!session) throw new Error("A sessão expirou. Inicie sessão novamente.");
  const response = await fetch(url, {
    cache: "no-store",
    headers: { Authorization: `Bearer ${session.access_token}` },
  });
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new Error(body?.error || "Não foi possível preparar o ficheiro.");
  }
  saveFile(
    await response.blob(),
    response.headers
      .get("Content-Disposition")
      ?.match(/filename="([^"]+)"/)?.[1] || fallback,
  );
}

export function saveFile(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
