export const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";

export async function authFetch(path: string, options: RequestInit = {}) {
  const token = localStorage.getItem("vault_token");
  const headers = new Headers(options.headers);
  if (token) headers.set("Authorization", `Bearer ${token}`);

  const res = await fetch(`${API_URL}${path}`, { ...options, headers });

  if (res.status === 401) {
    localStorage.removeItem("vault_token");
    localStorage.removeItem("vault_user");
    window.location.href = "/"; // change to your sign-in route
  }
  return res;
}