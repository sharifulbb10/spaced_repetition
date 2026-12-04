"use client";

import React, { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { Menu, Pencil, LogOut, X } from "lucide-react";
import { authFetch } from "@/lib/api";

interface VaultUser {
  user_id: number;
  full_name: string;
  username: string;
  email: string;
}

interface VaultItem {
  vault_id: number;
  user_id: number;
  vault_name: string;
  description: string | null;
  vault_color: string;
  question_count: number;
}

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";

function getContrastTextColor(hex: string): string {
  const clean = hex?.replace("#", "");
  if (!clean || clean.length !== 6) return "#181910";
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.58 ? "#181910" : "#ffffff";
}

export default function VaultsPage() {
  const router = useRouter();

  const [user, setUser] = useState<VaultUser | null>(null);
  const [vaults, setVaults] = useState<VaultItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);

  const loadVaults = useCallback(async () => {
    setError(null);
    try {
      const res = await authFetch("/api/vaults");
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to fetch vaults.");
        return;
      }
      setVaults(data.vaults || []);
    } catch {
      setError("Cannot reach the server. It may be waking up, so please try again in a minute.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const raw = localStorage.getItem("vault_user");
    if (!raw) {
      router.replace("/");
      return;
    }

    try {
      const parsed: VaultUser = JSON.parse(raw);
      if (!parsed?.user_id) {
        router.replace("/");
        return;
      }
      setUser(parsed);
      loadVaults();
    } catch {
      router.replace("/");
    }
  }, [router, loadVaults]);

  const handleSignOut = () => {
    localStorage.removeItem("vault_user");
    localStorage.removeItem("vault_token");
    router.push("/");
  };

  if (loading || !user) {
    return (
      <main className="min-h-screen w-full bg-[#2d2f1e] flex items-center justify-center text-[#c7c8be] text-sm font-sans">
        Loading your vaults...
      </main>
    );
  }

  return (
    <main className="min-h-screen w-full bg-[#2d2f1e] flex justify-center px-6 py-10 text-[#e5e5e0] font-sans">
      <div className="w-full max-w-[380px] flex flex-col">
        {/* Top User Header */}
        <header className="flex items-start justify-between mb-8 relative">
          <div>
            <h1 className="text-2xl font-medium text-white leading-tight">
              {user.full_name}
            </h1>
            <p className="text-xs text-[#9b9d8e] mt-0.5">@{user.username}</p>
          </div>

          {vaults.length > 0 && (
            <button
              type="button"
              onClick={() => setMenuOpen((prev) => !prev)}
              aria-label="Toggle menu"
              className="p-1.5 text-white hover:bg-[#3c3f29] rounded-md transition-colors"
            >
              {menuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
            </button>
          )}

          {menuOpen && (
            <div className="absolute right-0 top-10 z-20 w-44 bg-[#222416] border border-[#565847] rounded-md shadow-lg py-1 text-xs">
              <button
                type="button"
                onClick={handleSignOut}
                className="w-full px-3.5 py-2 text-left text-[#e5e5e0] hover:bg-[#363925] flex items-center gap-2"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sign Out
              </button>
            </div>
          )}
        </header>

        {/* Section Counter Header */}
        <div className="flex items-center justify-between pb-2.5 border-b border-[#565847] mb-6 text-sm text-[#d4d5ce]">
          <span>Your knowledge vault(s)</span>
          <span className="font-medium text-white">{vaults.length}</span>
        </div>

        {error && (
          <p className="text-xs text-red-300 mb-4" role="alert">
            {error}
          </p>
        )}

        {/* Vaults List or Empty State */}
        {vaults.length === 0 ? (
          <div className="py-10 flex flex-col items-center">
            <p className="text-xs text-[#7d7f70] mb-8">
              Currently you have no vault!
            </p>
            <button
              type="button"
              onClick={() => router.push("/vaults/new")}
              className="w-full bg-white text-[#1a1b12] font-medium text-sm py-3 rounded-md hover:bg-[#f0f0ec] active:scale-[0.99] transition-all"
            >
              Create a New Vault!
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="space-y-2.5">
              {vaults.map((vault) => {
                const bgColor = vault.vault_color || "#f59e0b";
                const textColor = getContrastTextColor(bgColor);

                return (
                  <div
                    key={vault.vault_id}
                    className="flex items-center gap-2"
                  >
                    <button
                      type="button"
                      onClick={() => router.push(`/vaults/${vault.vault_id}`)}
                      style={{ backgroundColor: bgColor, color: textColor }}
                      className="flex-1 flex items-center justify-between px-3.5 py-2.5 rounded-md text-left transition-transform active:scale-[0.99] hover:brightness-95"
                    >
                      <span className="text-xs sm:text-sm font-medium truncate pr-2">
                        {vault.vault_name}
                      </span>

                      {/* Numbered box denoting question count */}
                      <span className="min-w-[26px] h-[22px] px-1.5 bg-white text-[#1a1b12] border border-[#1a1b12]/30 rounded-[3px] text-xs font-semibold flex items-center justify-center shrink-0">
                        {vault.question_count ?? 0}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        router.push(`/vaults/new?vaultId=${vault.vault_id}`)
                      }
                      aria-label={`Edit ${vault.vault_name}`}
                      title="Edit vault"
                      className="p-2.5 rounded-md border border-[#565847] text-[#d4d5ce] hover:text-white hover:border-white transition-colors shrink-0"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>

            <div className="pt-4">
              <button
                type="button"
                onClick={() => router.push("/vaults/new")}
                className="w-full bg-white text-[#1a1b12] font-medium text-sm py-3 rounded-md hover:bg-[#f0f0ec] active:scale-[0.99] transition-all"
              >
                Create a New Vault!
              </button>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}