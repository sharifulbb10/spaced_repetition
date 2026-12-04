"use client";

import React, { Suspense, useEffect, useState, useCallback } from "react";
import { useParams, useRouter } from "next/navigation";
import { Menu, X, ArrowLeft, Pencil, Trash2 } from "lucide-react";
import { authFetch } from "@/lib/api";

interface VaultUser {
  user_id: number;
  full_name: string;
  username: string;
}

interface VaultInfo {
  vault_id: number;
  vault_name: string;
  description: string | null;
  vault_color: string;
}

interface QuizQuestion {
  question_id: number;
  vault_id: number;
  text_question: string | null;
  image_question: string | null;
  text_answer: string | null;
  image_answer: string | null;
  days_old: number;
  correct_attempts: number;
  incorrect_attempts: number;
  is_archived?: boolean;
}

type SortOption = "days" | "correct" | "incorrect";
type ViewMode = "due" | "all";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";

function VaultProfileContent() {
  const params = useParams<{ vaultId: string }>();
  const router = useRouter();
  const vaultId = params?.vaultId ?? "";

  const [user, setUser] = useState<VaultUser | null>(null);
  const [vault, setVault] = useState<VaultInfo | null>(null);
  const [dueQuestions, setDueQuestions] = useState<QuizQuestion[]>([]);
  const [allQuestions, setAllQuestions] = useState<QuizQuestion[]>([]);
  const [totalActiveQuestions, setTotalActiveQuestions] = useState(0);

  const [viewMode, setViewMode] = useState<ViewMode>("due");
  const [sortBy, setSortBy] = useState<SortOption>("days");
  const [menuOpen, setMenuOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Edit modal state
  const [editingQuestion, setEditingQuestion] = useState<QuizQuestion | null>(null);
  const [editQText, setEditQText] = useState("");
  const [editAText, setEditAText] = useState("");
  const [editQFile, setEditQFile] = useState<File | null>(null);
  const [editAFile, setEditAFile] = useState<File | null>(null);
  const [removeQImg, setRemoveQImg] = useState(false);
  const [removeAImg, setRemoveAImg] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);

  // Delete loading id
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const loadVaultData = useCallback(
    // async (userId: number, sortKey: SortOption) => {
    //   if (!vaultId) return;
    //   setError(null);
    //   try {
    //     const [profileRes, allRes] = await Promise.all([
    //       fetch(`${API_URL}/api/vaults/${vaultId}/profile?userId=${userId}&sortBy=${sortKey}`),
    //       fetch(`${API_URL}/api/vaults/${vaultId}/questions?userId=${userId}`),
    //     ]);
    async (sortKey: SortOption) => {
    if (!vaultId) return;
      setError(null);
      try {
        const [profileRes, allRes] = await Promise.all([
          authFetch(`/api/vaults/${vaultId}/profile?sortBy=${sortKey}`),
          authFetch(`/api/vaults/${vaultId}/questions`),
        ]);

        const profileData = await profileRes.json();
        const allData = await allRes.json();

        if (!profileRes.ok) {
          setError(profileData.error || "Failed to load vault profile.");
          return;
        }
        if (!allRes.ok) {
          setError(allData.error || "Failed to load vault questions.");
          return;
        }

        setVault(profileData.vault);
        setDueQuestions(profileData.questions || []);
        setTotalActiveQuestions(profileData.totalActiveQuestions ?? 0);
        setAllQuestions(allData.questions || []);
      } catch {
        setError("Cannot reach the server. Make sure Express is running on port 4000.");
      } finally {
        setLoading(false);
      }
    },
    [vaultId]
  );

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
      // loadVaultData(parsed.user_id, sortBy);
      loadVaultData(sortBy);
    } catch {
      router.replace("/");
    }
  }, [router, loadVaultData, sortBy]);

  const openEditModal = (q: QuizQuestion) => {
    setEditingQuestion(q);
    setEditQText(q.text_question || "");
    setEditAText(q.text_answer || "");
    setEditQFile(null);
    setEditAFile(null);
    setRemoveQImg(false);
    setRemoveAImg(false);
    setError(null);
  };

  const handleSaveEdit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!editingQuestion || !user) return;
    setSavingEdit(true);
    setError(null);

    try {
      const formData = new FormData();
      formData.append("textQuestion", editQText.trim());
      formData.append("textAnswer", editAText.trim());
      formData.append("removeQuestionImage", String(removeQImg));
      formData.append("removeAnswerImage", String(removeAImg));
      if (editQFile) formData.append("questionImage", editQFile);
      if (editAFile) formData.append("answerImage", editAFile);

      const res = await authFetch(`/api/questions/${editingQuestion.question_id}`, {
        method: "PUT",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to update question.");
        return;
      }

      setEditingQuestion(null);
      // await loadVaultData(user.user_id, sortBy);
      await loadVaultData(sortBy);
    } catch {
      setError("Cannot reach the server.");
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDeleteQuestion = async (questionId: number) => {
    if (!user || deletingId !== null) return;
    const confirmed = window.confirm("Delete this quiz question permanently?");
    if (!confirmed) return;

    setDeletingId(questionId);
    setError(null);
    try {
      const res = await authFetch(`/api/questions/${questionId}`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to delete question.");
        return;
      }
      await loadVaultData(sortBy);
    } catch {
      setError("Cannot reach the server.");
    } finally {
      setDeletingId(null);
    }
  };

  if (loading || !user) {
    return (
      <main className="min-h-screen w-full bg-[#2d2f1e] flex items-center justify-center text-[#c7c8be] text-sm font-sans">
        Loading vault...
      </main>
    );
  }

  const displayedList = viewMode === "due" ? dueQuestions : allQuestions;

  return (
    <main className="min-h-screen w-full bg-[#2d2f1e] flex justify-center px-6 py-10 text-[#e5e5e0] font-sans">
      <div className="w-full max-w-[380px] min-h-[calc(100vh-5rem)] flex flex-col justify-between">
        <div>
          <header className="flex items-start justify-between mb-8 relative">
            <div>
              <h1 className="text-2xl font-medium text-white leading-tight">
                {user.full_name}
              </h1>
              <p className="text-xs text-[#9b9d8e] mt-0.5">@{user.username}</p>
            </div>

            <button
              type="button"
              onClick={() => setMenuOpen((prev) => !prev)}
              aria-label="Toggle menu"
              className="p-1.5 text-white hover:bg-[#3c3f29] rounded-md transition-colors"
            >
              {menuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
            </button>

            {menuOpen && (
              <div className="absolute right-0 top-10 z-20 w-44 bg-[#222416] border border-[#565847] rounded-md shadow-lg py-1 text-xs">
                <button
                  type="button"
                  onClick={() => router.push("/vaults")}
                  className="w-full px-3.5 py-2 text-left text-[#e5e5e0] hover:bg-[#363925] flex items-center gap-2"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  All Vaults
                </button>
              </div>
            )}
          </header>

          {/* Vault Title & Counter */}
          <div className="flex items-center justify-between pb-2.5 border-b border-[#565847] mb-3 text-sm text-[#d4d5ce]">
            <span className="truncate pr-2">{vault?.vault_name || "Vault"}</span>
            <span className="font-medium text-white">{displayedList.length}</span>
          </div>

          {/* Due Today vs All Questions Toggle */}
          <div className="grid grid-cols-2 gap-2 mb-3 text-xs">
            <button
              type="button"
              onClick={() => setViewMode("due")}
              className={`py-1.5 rounded-md border transition-colors ${
                viewMode === "due"
                  ? "bg-white text-[#1a1b12] border-white font-medium"
                  : "border-[#565847] text-[#c7c8be] hover:text-white"
              }`}
            >
              Due ({dueQuestions.length})
            </button>
            <button
              type="button"
              onClick={() => setViewMode("all")}
              className={`py-1.5 rounded-md border transition-colors ${
                viewMode === "all"
                  ? "bg-white text-[#1a1b12] border-white font-medium"
                  : "border-[#565847] text-[#c7c8be] hover:text-white"
              }`}
            >
              All Quizzes ({allQuestions.length})
            </button>
          </div>

          {/* Sort Controls (for Due mode) */}
          {viewMode === "due" && (
            <div className="flex flex-wrap items-center gap-2 text-[10px] text-[#9b9d8e] mb-6">
              <span>Sort By:</span>
              <button
                type="button"
                onClick={() => setSortBy("days")}
                className={`px-2 py-0.5 rounded-[2px] transition-colors ${
                  sortBy === "days"
                    ? "bg-white text-[#1a1b12] font-medium"
                    : "text-[#c7c8be] hover:text-white"
                }`}
              >
                Days ↕
              </button>
              <button
                type="button"
                onClick={() => setSortBy("correct")}
                className={`px-1.5 py-0.5 rounded-[2px] transition-colors ${
                  sortBy === "correct"
                    ? "bg-white text-[#1a1b12] font-medium"
                    : "text-[#c7c8be] hover:text-white"
                }`}
              >
                Successful recall time
              </button>
              <button
                type="button"
                onClick={() => setSortBy("incorrect")}
                className={`px-1.5 py-0.5 rounded-[2px] transition-colors ${
                  sortBy === "incorrect"
                    ? "bg-white text-[#1a1b12] font-medium"
                    : "text-[#c7c8be] hover:text-white"
                }`}
              >
                Failed Recall time
              </button>
            </div>
          )}

          {error && (
            <p className="text-xs text-red-300 mb-4" role="alert">
              {error}
            </p>
          )}

          {/* Questions List or Empty States */}
          {displayedList.length === 0 ? (
            <div className="py-12 text-center">
              <p className="text-xs text-[#7d7f70]">
                {allQuestions.length === 0
                  ? "Currently you have no quiz!"
                  : viewMode === "due" && totalActiveQuestions > 0
                  ? "You have no quizzes today!"
                  : "No quizzes found."}
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {displayedList.map((q) => (
                <div
                  key={q.question_id}
                  className="bg-[#363925] border border-[#565847] rounded-md px-3.5 py-3"
                >
                  <button
                    type="button"
                    onClick={() => router.push(`/questions/${q.question_id}`)}
                    className="w-full text-left group"
                  >
                    <p className="text-xs sm:text-sm text-white group-hover:underline line-clamp-2">
                      {q.text_question || "[Image Question]"}
                    </p>
                    <div className="flex items-center justify-between text-[10px] text-[#a7a999] mt-2">
                      <span>
                        {q.days_old} day(s) old
                        {q.is_archived ? " · Archived" : ""}
                      </span>
                      <span>
                        ✓ {q.correct_attempts ?? 0} · ✕ {q.incorrect_attempts ?? 0}
                      </span>
                    </div>
                  </button>

                  {viewMode === "all" && (
                    <div className="flex items-center justify-end gap-3 mt-2.5 pt-2 border-t border-[#4b4e38]">
                      <button
                        type="button"
                        onClick={() => openEditModal(q)}
                        className="inline-flex items-center gap-1 text-[11px] text-[#d4d5ce] hover:text-white transition-colors"
                      >
                        <Pencil className="w-3 h-3" />
                        Edit
                      </button>
                      <button
                        type="button"
                        disabled={deletingId === q.question_id}
                        onClick={() => handleDeleteQuestion(q.question_id)}
                        className="inline-flex items-center gap-1 text-[11px] text-red-300 hover:text-red-200 disabled:opacity-50 transition-colors"
                      >
                        <Trash2 className="w-3 h-3" />
                        {deletingId === q.question_id ? "Deleting..." : "Delete"}
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="pt-8">
          <button
            type="button"
            onClick={() => router.push(`/vaults/${vaultId}/new-quiz`)}
            className="w-full bg-white text-[#1a1b12] font-medium text-sm py-3 rounded-md hover:bg-[#f0f0ec] active:scale-[0.99] transition-all"
          >
            Create a New Quiz!
          </button>
        </div>
      </div>

      {/* Edit Question Modal */}
      {editingQuestion && (
        <div className="fixed inset-0 z-30 bg-black/70 flex items-center justify-center px-5 py-8 overflow-y-auto">
          <form
            onSubmit={handleSaveEdit}
            className="w-full max-w-[380px] bg-[#2d2f1e] border border-[#565847] rounded-md p-5 space-y-4 text-[#e5e5e0]"
          >
            <div className="flex items-center justify-between pb-2 border-b border-[#565847]">
              <h2 className="text-sm font-medium text-white">Edit Quiz</h2>
              <button
                type="button"
                onClick={() => setEditingQuestion(null)}
                className="text-[#9b9d8e] hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs text-white">Question</label>
              <textarea
                rows={3}
                value={editQText}
                onChange={(e) => setEditQText(e.target.value)}
                className="w-full bg-transparent border border-[#565847] rounded-md p-2.5 text-xs text-white focus:outline-none focus:border-white"
              />
              <div className="flex items-center justify-between text-[11px] text-[#c7c8be]">
                <label className="cursor-pointer border border-[#565847] hover:border-white rounded px-3 py-1">
                  {editQFile ? editQFile.name : "Replace Image"}
                  <input
                    type="file"
                    accept="image/*"
                    className="sr-only"
                    onChange={(e) => {
                      setEditQFile(e.target.files?.[0] || null);
                      setRemoveQImg(false);
                    }}
                  />
                </label>
                {editingQuestion.image_question && !editQFile && (
                  <button
                    type="button"
                    onClick={() => setRemoveQImg((prev) => !prev)}
                    className="text-red-300 hover:underline"
                  >
                    {removeQImg ? "Undo Remove" : "Remove Image"}
                  </button>
                )}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs text-white">Answer</label>
              <textarea
                rows={3}
                value={editAText}
                onChange={(e) => setEditAText(e.target.value)}
                className="w-full bg-transparent border border-[#565847] rounded-md p-2.5 text-xs text-white focus:outline-none focus:border-white"
              />
              <div className="flex items-center justify-between text-[11px] text-[#c7c8be]">
                <label className="cursor-pointer border border-[#565847] hover:border-white rounded px-3 py-1">
                  {editAFile ? editAFile.name : "Replace Image"}
                  <input
                    type="file"
                    accept="image/*"
                    className="sr-only"
                    onChange={(e) => {
                      setEditAFile(e.target.files?.[0] || null);
                      setRemoveAImg(false);
                    }}
                  />
                </label>
                {editingQuestion.image_answer && !editAFile && (
                  <button
                    type="button"
                    onClick={() => setRemoveAImg((prev) => !prev)}
                    className="text-red-300 hover:underline"
                  >
                    {removeAImg ? "Undo Remove" : "Remove Image"}
                  </button>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2 pt-2">
              <button
                type="submit"
                disabled={savingEdit}
                className="flex-1 bg-white text-[#1a1b12] font-medium text-xs py-2.5 rounded-md hover:bg-[#f0f0ec] disabled:opacity-60"
              >
                {savingEdit ? "Saving..." : "Save Changes"}
              </button>
              <button
                type="button"
                onClick={() => setEditingQuestion(null)}
                className="px-4 py-2.5 border border-[#565847] rounded-md text-xs text-[#c7c8be] hover:text-white"
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}
    </main>
  );
}

export default function VaultProfilePage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen w-full bg-[#2d2f1e] flex items-center justify-center text-[#c7c8be] text-sm font-sans">
          Loading vault...
        </main>
      }
    >
      <VaultProfileContent />
    </Suspense>
  );
}