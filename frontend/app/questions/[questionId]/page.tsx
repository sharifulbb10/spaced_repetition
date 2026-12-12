"use client";

import React, { Suspense, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { Menu, X, ArrowLeft, Pencil, Trash2 } from "lucide-react";
import { authFetch } from "@/lib/api";

interface VaultUser {
  user_id: number;
  full_name: string;
  username: string;
}

interface QuestionDetail {
  question_id: number;
  vault_id: number;
  text_question: string | null;
  image_question: string | null;
  text_answer: string | null;
  image_answer: string | null;
  correct_attempts: number;
  incorrect_attempts: number;
  days_old: number;
}

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";

function QuestionCueCardContent() {
  const params = useParams<{ questionId: string }>();
  const router = useRouter();
  const questionId = params?.questionId ?? "";

  const [user, setUser] = useState<VaultUser | null>(null);
  const [question, setQuestion] = useState<QuestionDetail | null>(null);
  const [side, setSide] = useState<"question" | "answer">("question");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);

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

      const numericQuestionId = Number(questionId);
      if (!Number.isInteger(numericQuestionId) || numericQuestionId <= 0) {
        setLoading(false);
        return;
      }

      authFetch(`/api/questions/${numericQuestionId}`)
        .then((r) => r.json())
        .then((d) => {
          if (!d?.question) {
            setError(d?.error || "Question not found.");
          } else {
            setQuestion(d.question);
          }
        })
        .catch(() => setError("Failed to load question."))
        .finally(() => setLoading(false));
    } catch {
      router.replace("/");
    }
  }, [router, questionId]);

  const handleReview = async (action: "remember" | "forgot") => {
    if (!question || submitting) return;
    setSubmitting(true);
    setError(null);
    setNotice(null);

    try {
      const res = await authFetch(`/api/questions/${question.question_id}/review`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not record review.");
        return;
      }

      if (action === "remember") {
        setNotice(
          data.practiceOnly
            ? "Nice recall! This quiz isn't due yet, so its schedule is unchanged."
            : data.archived
            ? "Completed all review stages! This quiz is now archived."
            : "Marked as remembered! Scheduled for your next interval."
        );
      } else {
        setNotice("Reset to Day 1 of the cycle so you can practice again.");
      }

      setTimeout(() => {
        router.push(`/vaults/${question.vault_id}`);
      }, 900);
    } catch {
      setError("Cannot reach the server.");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading || !user) {
    return (
      <main className="min-h-screen w-full bg-[#2d2f1e] flex items-center justify-center text-[#c7c8be] text-sm font-sans">
        Loading cue card...
      </main>
    );
  }

  const displayText =
    side === "question" ? question?.text_question : question?.text_answer;
  const displayImage =
    side === "question" ? question?.image_question : question?.image_answer;

  return (
    <main className="min-h-screen w-full bg-[#2d2f1e] flex justify-center px-6 py-10 text-[#e5e5e0] font-sans">
      <div className="w-full max-w-[380px] flex flex-col">
        <header className="flex items-start justify-between mb-6 relative">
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
            <Menu className="w-6 h-6" />
          </button>

          {menuOpen && (
            <div className="absolute right-0 top-10 z-20 w-36 bg-[#222416] border border-[#565847] rounded-md shadow-lg py-1 text-xs">
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  if (question?.vault_id) {
                    router.push(`/vaults/${question.vault_id}`);
                  }
                }}
                className="w-full px-3.5 py-2 text-left text-[#e5e5e0] hover:bg-[#363925] transition-colors"
              >
                &larr; Vault
              </button>
            </div>
          )}
        </header>

        <div className="border border-[#565847] rounded-md p-4 mb-5 flex flex-col justify-between min-h-[340px]">
          <div>
            <p className="text-xs text-[#d4d5ce] mb-3">
              {displayText ||
                (side === "question"
                  ? "[question in image form]"
                  : "[answer in image form]")}
            </p>

            {displayImage && (
              <div className="w-full bg-white rounded-sm overflow-hidden flex items-center justify-center">
                <img
                  src={displayImage}
                  alt={side === "question" ? "Question visual" : "Answer visual"}
                  className="w-full max-h-[240px] object-contain"
                />
              </div>
            )}
          </div>

          <div className="flex flex-col items-end text-[10px] text-[#a7a999] mt-4 space-y-0.5">
            <span>{question?.days_old ?? 0} day(s) old</span>
            <span>Successful recall time: {question?.correct_attempts ?? 0}</span>
            <span>Failed Recall time: {question?.incorrect_attempts ?? 0}</span>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 mb-4">
          <button
            type="button"
            onClick={() => setSide("question")}
            className={`py-2.5 rounded-md text-xs font-medium transition-colors ${
              side === "question"
                ? "bg-white text-[#1a1b12]"
                : "border border-[#565847] text-[#d4d5ce] hover:text-white"
            }`}
          >
            Question
          </button>
          <button
            type="button"
            onClick={() => setSide("answer")}
            className={`py-2.5 rounded-md text-xs font-medium transition-colors ${
              side === "answer"
                ? "bg-white text-[#1a1b12]"
                : "border border-[#565847] text-[#d4d5ce] hover:text-white"
            }`}
          >
            Answer
          </button>
        </div>

        {notice && (
          <p className="text-xs text-emerald-300 mb-3" role="status">
            {notice}
          </p>
        )}
        {error && (
          <p className="text-xs text-red-300 mb-3" role="alert">
            {error}
          </p>
        )}

        <div className="space-y-3">
          <button
            type="button"
            disabled={submitting}
            onClick={() => handleReview("remember")}
            className="w-full bg-[#22b567] hover:bg-[#1ea35c] text-[#111510] font-medium text-xs py-3 rounded-md disabled:opacity-60 transition-colors"
          >
            Mark as I remember this quiz
          </button>

          <button
            type="button"
            disabled={submitting}
            onClick={() => handleReview("forgot")}
            className="w-full bg-[#c93b3b] hover:bg-[#b53232] text-[#160e0e] font-medium text-xs py-3 rounded-md disabled:opacity-60 transition-colors"
          >
            I cannot remember
          </button>

          <button
            type="button"
            onClick={() =>
              question && router.push(`/vaults/${question.vault_id}`)
            }
            className="w-full bg-white hover:bg-[#f0f0ec] text-[#1a1b12] font-medium text-xs py-3 rounded-md transition-colors mt-1"
          >
            Back to vault
          </button>
        </div>
      </div>
    </main>
  );
}

export default function QuestionCueCardPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen w-full bg-[#2d2f1e] flex items-center justify-center text-[#c7c8be] text-sm font-sans">
          Loading cue card...
        </main>
      }
    >
      <QuestionCueCardContent />
    </Suspense>
  );
}