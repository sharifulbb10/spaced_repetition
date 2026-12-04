"use client";

import React, { Suspense, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { Menu, ArrowLeft } from "lucide-react";
import { authFetch } from "@/lib/api";

interface VaultUser {
  user_id: number;
  full_name: string;
  username: string;
}

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";

function NewQuizContent() {
  const params = useParams<{ vaultId: string }>();
  const router = useRouter();
  const vaultId = params?.vaultId ?? "";

  const [user, setUser] = useState<VaultUser | null>(null);
  const [vaultName, setVaultName] = useState("Vault");

  const [questionText, setQuestionText] = useState("");
  const [questionImage, setQuestionImage] = useState<File | null>(null);

  const [answerText, setAnswerText] = useState("");
  const [answerImage, setAnswerImage] = useState<File | null>(null);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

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

      if (!vaultId) return;

      authFetch(`/api/vaults/${vaultId}`)
        .then((r) => r.json())
        .then((d) => {
          if (d?.vault?.vault_name) setVaultName(d.vault.vault_name);
        })
        .catch(() => {});
    } catch {
      router.replace("/");
    }
  }, [router, vaultId]);

  const handleSaveQuiz = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!user || !vaultId) return;
    setError(null);

    if (!questionText.trim() && !questionImage) {
      setError("Please enter a question or select an image.");
      return;
    }
    if (!answerText.trim() && !answerImage) {
      setError("Please enter an answer or select an image.");
      return;
    }

    setIsSubmitting(true);
    try {
      const formData = new FormData();
      // formData.append("userId", String(user.user_id));
      formData.append("textQuestion", questionText.trim());
      formData.append("textAnswer", answerText.trim());
      if (questionImage) formData.append("questionImage", questionImage);
      if (answerImage) formData.append("answerImage", answerImage);

      const res = await authFetch(`/api/vaults/${vaultId}/questions`, {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to save quiz.");
        return;
      }

      router.push(`/vaults/${vaultId}`);
    } catch {
      setError("Cannot reach the server. Make sure Express is running on port 4000.");
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!user) return null;

  return (
    <main className="min-h-screen w-full bg-[#2d2f1e] flex justify-center px-6 py-10 text-[#e5e5e0] font-sans">
      <div className="w-full max-w-[380px] flex flex-col">
        <header className="flex items-start justify-between mb-8">
          <div>
            <h1 className="text-2xl font-medium text-white leading-tight">
              {user.full_name}
            </h1>
            <p className="text-xs text-[#9b9d8e] mt-0.5">@{user.username}</p>
          </div>
          <button
            type="button"
            onClick={() => router.push(`/vaults/${vaultId}`)}
            aria-label="Back to vault"
            className="p-1.5 text-white hover:bg-[#3c3f29] rounded-md transition-colors"
          >
            <Menu className="w-6 h-6" />
          </button>
        </header>

        <div className="pb-2.5 border-b border-[#565847] mb-5 text-sm text-[#d4d5ce]">
          New Quiz Entry
        </div>

        <div className="mb-5">
          <p className="text-xs text-[#c7c8be]">Vault Name</p>
          <p className="text-sm text-white mt-1 pl-2">{vaultName}</p>
        </div>

        <form onSubmit={handleSaveQuiz} className="space-y-5">
          <div className="space-y-2">
            <label htmlFor="questionText" className="block text-sm text-white">
              Question
            </label>
            <textarea
              id="questionText"
              rows={4}
              value={questionText}
              onChange={(e) => setQuestionText(e.target.value)}
              className="w-full bg-transparent border border-[#565847] rounded-md py-2.5 px-3.5 text-sm text-white focus:outline-none focus:border-white resize-y"
            />
            <div className="flex items-center justify-end gap-3 pt-1">
              <span className="text-xs text-[#c7c8be]">Add Image</span>
              <label className="cursor-pointer border border-[#565847] hover:border-white rounded-md px-6 py-2 text-xs text-[#d4d5ce] hover:text-white transition-colors">
                {questionImage ? questionImage.name : "Select"}
                <input
                  type="file"
                  accept="image/*"
                  className="sr-only"
                  onChange={(e) => setQuestionImage(e.target.files?.[0] || null)}
                />
              </label>
            </div>
          </div>

          <div className="space-y-2">
            <label htmlFor="answerText" className="block text-sm text-white">
              Answer
            </label>
            <textarea
              id="answerText"
              rows={4}
              value={answerText}
              onChange={(e) => setAnswerText(e.target.value)}
              className="w-full bg-transparent border border-[#565847] rounded-md py-2.5 px-3.5 text-sm text-white focus:outline-none focus:border-white resize-y"
            />
            <div className="flex items-center justify-end gap-3 pt-1">
              <span className="text-xs text-[#c7c8be]">Add Image</span>
              <label className="cursor-pointer border border-[#565847] hover:border-white rounded-md px-6 py-2 text-xs text-[#d4d5ce] hover:text-white transition-colors">
                {answerImage ? answerImage.name : "Select"}
                <input
                  type="file"
                  accept="image/*"
                  className="sr-only"
                  onChange={(e) => setAnswerImage(e.target.files?.[0] || null)}
                />
              </label>
            </div>
          </div>

          {error && (
            <p className="text-xs text-red-300" role="alert">
              {error}
            </p>
          )}

          <div className="pt-3 space-y-2.5">
            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full bg-white text-[#1a1b12] font-medium text-sm py-3 rounded-md hover:bg-[#f0f0ec] active:scale-[0.99] disabled:opacity-60 transition-all"
            >
              {isSubmitting ? "Saving Quiz..." : "Save Quiz!"}
            </button>

            <button
              type="button"
              onClick={() => router.push(`/vaults/${vaultId}`)}
              className="w-full inline-flex items-center justify-center gap-1.5 text-xs text-[#9b9d8e] hover:text-white py-1 transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Cancel
            </button>
          </div>
        </form>
      </div>
    </main>
  );
}

export default function NewQuizPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen w-full bg-[#2d2f1e] flex items-center justify-center text-[#c7c8be] text-sm font-sans">
          Loading quiz form...
        </main>
      }
    >
      <NewQuizContent />
    </Suspense>
  );
}