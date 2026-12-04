"use client";

import React, { useEffect, useState, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, Trash2 } from "lucide-react";
import { authFetch } from "@/lib/api";

interface VaultUser {
  user_id: number;
  full_name: string;
  username: string;
  email: string;
}

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";
const DEFAULT_COLOR = "#0095ff";

function VaultFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const editVaultId = searchParams.get("vaultId");
  const isEditing = Boolean(editVaultId);

  const [user, setUser] = useState<VaultUser | null>(null);
  const [vaultCount, setVaultCount] = useState<number>(0);

  const [vaultName, setVaultName] = useState("");
  const [description, setDescription] = useState("");
  const [vaultColor, setVaultColor] = useState(DEFAULT_COLOR);
  const [hexInput, setHexInput] = useState(DEFAULT_COLOR);

  const [loadingInitial, setLoadingInitial] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const raw = localStorage.getItem("vault_user");
    if (!raw) {
      router.replace("/");
      return;
    }

    let parsedUser: VaultUser;
    try {
      parsedUser = JSON.parse(raw);
      if (!parsedUser?.user_id) {
        router.replace("/");
        return;
      }
      setUser(parsedUser);
    } catch {
      router.replace("/");
      return;
    }

    async function initData() {
      try {
        const listRes = await authFetch("/api/vaults");
        if (listRes.ok) {
          const listData = await listRes.json();
          setVaultCount((listData.vaults || []).length);
        }

        if (editVaultId) {
          const vaultRes = await authFetch(`/api/vaults/${editVaultId}`);
          const vaultData = await vaultRes.json();
          if (!vaultRes.ok || !vaultData.vault) {
            setError(vaultData.error || "Could not load vault for editing.");
          } else {
            setVaultName(vaultData.vault.vault_name || "");
            setDescription(vaultData.vault.description || "");
            const color = vaultData.vault.vault_color || DEFAULT_COLOR;
            setVaultColor(color);
            setHexInput(color);
          }
        }
      } catch {
        setError("Cannot reach the server. Make sure Express is running on port 4000.");
      } finally {
        setLoadingInitial(false);
      }
    }

    initData();
  }, [editVaultId, router]);

  const handleColorPickerChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = e.target.value;
    setVaultColor(picked);
    setHexInput(picked);
  };

  const handleHexInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setHexInput(val);
    if (/^#[0-9A-Fa-f]{6}$/.test(val.trim())) {
      setVaultColor(val.trim());
    }
  };

  const handleDeleteVault = async () => {
    if (!user || !editVaultId || isDeleting) return;

    const confirmed = window.confirm(
      `Delete "${vaultName || "this vault"}" and all quizzes inside it?`
    );
    if (!confirmed) return;

    setIsDeleting(true);
    setError(null);

    try {
      const res = await authFetch(`/api/vaults/${editVaultId}`, { method: "DELETE" });
      const data = await res.json();

      if (!res.ok) {
        setError(data.error || "Failed to delete vault.");
        return;
      }

      router.push("/vaults");
    } catch {
      setError("Cannot reach the server. Make sure Express is running on port 4000.");
    } finally {
      setIsDeleting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!user) return;

    setError(null);
    const trimmedHex = hexInput.trim();

    if (!/^#[0-9A-Fa-f]{6}$/.test(trimmedHex)) {
      setError("Please enter a valid 6-digit hex color code (e.g. #0095ff).");
      return;
    }

    setIsSubmitting(true);

    try {
      const path = isEditing ? `/api/vaults/${editVaultId}` : "/api/vaults";
      const method = isEditing ? "PUT" : "POST";

      const res = await authFetch(path, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          vaultName: vaultName.trim(),
          description: description.trim(),
          vaultColor: trimmedHex,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to save vault.");
        return;
      }

      router.push("/vaults");
    } catch {
      setError("Cannot reach the server. Make sure Express is running on port 4000.");
    } finally {
      setIsSubmitting(false);
    }
  };

  if (loadingInitial || !user) {
    return (
      <main className="min-h-screen w-full bg-[#2d2f1e] flex items-center justify-center text-[#c7c8be] text-sm font-sans">
        Loading vault form...
      </main>
    );
  }

  return (
    <main className="min-h-screen w-full bg-[#2d2f1e] flex justify-center px-6 py-10 text-[#e5e5e0] font-sans">
      <div className="w-full max-w-[380px] flex flex-col">
        {/* Top User Header */}
        <header className="mb-8">
          <h1 className="text-2xl font-medium text-white leading-tight">
            {user.full_name}
          </h1>
          <p className="text-xs text-[#9b9d8e] mt-0.5">@{user.username}</p>
        </header>

        {/* Section Counter Header */}
        <div className="flex items-center justify-between pb-2.5 border-b border-[#565847] mb-7 text-sm text-[#d4d5ce]">
          <span>Your knowledge vault(s)</span>
          <span className="font-medium text-white">{vaultCount}</span>
        </div>

        {/* Create / Edit Form */}
        <form onSubmit={handleSubmit} className="space-y-5">
          {/* Vault Name */}
          <div className="space-y-1.5">
            <label
              htmlFor="vaultName"
              className="block text-sm font-normal text-[#e5e5e0]"
            >
              Vault Name
            </label>
            <input
              id="vaultName"
              type="text"
              required
              value={vaultName}
              onChange={(e) => setVaultName(e.target.value)}
              className="w-full bg-transparent border border-[#565847] rounded-md py-2.5 px-3.5 text-sm text-white placeholder-[#6c6e5e] focus:outline-none focus:border-white transition-colors"
            />
          </div>

          {/* Description */}
          <div className="space-y-1.5">
            <label
              htmlFor="description"
              className="block text-sm font-normal text-[#e5e5e0]"
            >
              Description
            </label>
            <textarea
              id="description"
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full bg-transparent border border-[#565847] rounded-md py-2.5 px-3.5 text-sm text-white placeholder-[#6c6e5e] focus:outline-none focus:border-white transition-colors resize-y"
            />
          </div>

          {/* Vault Color (Swatch Picker + Hex Input) */}
          <div className="space-y-1.5">
            <label
              htmlFor="hexColor"
              className="block text-sm font-normal text-[#e5e5e0]"
            >
              Vault Color
            </label>

            <div className="flex items-center gap-3">
              <label
                htmlFor="colorPicker"
                aria-label="Choose vault color"
                className="w-[116px] h-[42px] border border-[#565847] rounded-md p-1 flex items-center justify-center cursor-pointer focus-within:border-white"
              >
                <span
                  style={{ backgroundColor: vaultColor }}
                  className="w-full h-full rounded-[3px] block"
                />
                <input
                  id="colorPicker"
                  type="color"
                  value={vaultColor}
                  onChange={handleColorPickerChange}
                  className="sr-only"
                />
              </label>

              <input
                id="hexColor"
                type="text"
                value={hexInput}
                onChange={handleHexInputChange}
                placeholder="or, put a hexadecimal color code..."
                className="flex-1 min-w-0 bg-transparent border border-[#565847] rounded-md py-2.5 px-3 text-xs text-white placeholder-[#6c6e5e] focus:outline-none focus:border-white transition-colors"
              />
            </div>

            {isEditing && (
              <div className="flex justify-end pt-2">
                <button
                  type="button"
                  onClick={handleDeleteVault}
                  disabled={isSubmitting || isDeleting}
                  className="inline-flex items-center gap-1.5 border border-[#454734] hover:border-[#8b2626] bg-[#2a2c1c] hover:bg-[#361e1e] text-[#9e1b1b] hover:text-[#d93838] text-xs font-medium px-3 py-2 rounded-md disabled:opacity-50 transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5 shrink-0" />
                  <span>{isDeleting ? "Deleting..." : "Delete vault!"}</span>
                </button>
              </div>
            )}
          </div>

          {error && (
            <p className="text-xs text-red-300" role="alert">
              {error}
            </p>
          )}

          <div className="pt-3 space-y-3">
            <button
              type="submit"
              disabled={isSubmitting || isDeleting}
              className="w-full bg-white text-[#1a1b12] font-medium text-sm py-3 rounded-md hover:bg-[#f0f0ec] active:scale-[0.99] disabled:opacity-60 transition-all"
            >
              {isSubmitting
                ? isEditing
                  ? "Saving Changes..."
                  : "Creating Vault..."
                : isEditing
                ? "Save Changes!"
                : "Create a New Vault!"}
            </button>

            <button
              type="button"
              onClick={() => router.push("/vaults")}
              className="w-full inline-flex items-center justify-center gap-1.5 text-xs text-[#9b9d8e] hover:text-white py-1 transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to Vaults
            </button>
          </div>
        </form>
      </div>
    </main>
  );
}

export default function NewOrEditVaultPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen w-full bg-[#2d2f1e] flex items-center justify-center text-[#c7c8be] text-sm font-sans">
          Loading...
        </main>
      }
    >
      <VaultFormContent />
    </Suspense>
  );
}