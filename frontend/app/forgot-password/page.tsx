"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Mail, Lock, KeyRound, ArrowLeft } from "lucide-react";

type ResetStep = "request" | "reset";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";

export default function ForgotPasswordPage() {
  const router = useRouter();

  const [step, setStep] = useState<ResetStep>("request");
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleRequestOtp = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    setStatusMessage(null);
    setIsSubmitting(true);

    try {
      const res = await fetch(`${API_URL}/api/auth/forgot-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not send OTP.");
        return;
      }

      setStatusMessage(
        data.message || "Check your inbox for the 6-digit OTP."
      );
      setStep("reset");
    } catch {
      setError("Cannot reach the server. Make sure Express is running on port 4000.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    setStatusMessage(null);

    if (newPassword !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setIsSubmitting(true);

    try {
      const res = await fetch(`${API_URL}/api/auth/reset-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, otp, newPassword }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to reset password.");
        return;
      }

      setStatusMessage("Password updated! Redirecting to sign in...");
      setTimeout(() => {
        router.push("/");
      }, 1200);
    } catch {
      setError("Cannot reach the server. Make sure Express is running on port 4000.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <main className="min-h-screen w-full bg-[#2d2f1e] flex flex-col items-center justify-center px-6 py-12 text-[#e5e5e0] font-sans">
      <div className="w-full max-w-[380px] flex flex-col items-center">
        {/* Custom Geometric House Logo */}
        <div className="mb-9">
          <svg
            width="68"
            height="68"
            viewBox="0 0 64 64"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            aria-label="Logo"
          >
            <path
              d="M32 8L12 26V52C12 54.2091 13.7909 56 16 56H48C50.2091 56 52 54.2091 52 52V26L41 16.1"
              stroke="white"
              strokeWidth="8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </div>

        <h1 className="text-lg font-medium text-white mb-1">
          {step === "request" ? "Forgot Password" : "Reset Password"}
        </h1>
        <p className="text-xs text-[#9a9c8c] text-center mb-7">
          {step === "request"
            ? "Enter your registered email to receive a 6-digit OTP."
            : `Enter the 6-digit code sent to ${email} and set a new password.`}
        </p>

        {step === "request" ? (
          <form onSubmit={handleRequestOtp} className="w-full space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="reset-email"
                className="block text-xs font-medium text-[#d4d5ce]"
              >
                Email
              </label>
              <div className="relative flex items-center">
                <Mail
                  className="absolute left-3.5 w-4 h-4 text-[#6c6e5e] pointer-events-none"
                  strokeWidth={1.75}
                />
                <input
                  id="reset-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="example@example.com"
                  className="w-full bg-transparent border border-[#565847] rounded-md py-2.5 pl-10 pr-3.5 text-sm text-white placeholder-[#6c6e5e] focus:outline-none focus:border-white transition-colors"
                />
              </div>
            </div>

            {error && (
              <p className="text-xs text-red-300" role="alert">
                {error}
              </p>
            )}

            <div className="pt-2">
              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full bg-white text-[#1a1b12] font-medium text-sm py-3 rounded-md hover:bg-[#f0f0ec] active:scale-[0.99] disabled:opacity-60 transition-all"
              >
                {isSubmitting ? "Sending OTP..." : "Send OTP"}
              </button>
            </div>
          </form>
        ) : (
          <form onSubmit={handleResetPassword} className="w-full space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="otp"
                className="block text-xs font-medium text-[#d4d5ce]"
              >
                6-Digit OTP
              </label>
              <div className="relative flex items-center">
                <KeyRound
                  className="absolute left-3.5 w-4 h-4 text-[#6c6e5e] pointer-events-none"
                  strokeWidth={1.75}
                />
                <input
                  id="otp"
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  required
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))}
                  placeholder="123456"
                  className="w-full bg-transparent border border-[#565847] rounded-md py-2.5 pl-10 pr-3.5 text-sm tracking-widest text-white placeholder-[#6c6e5e] focus:outline-none focus:border-white transition-colors"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="newPassword"
                className="block text-xs font-medium text-[#d4d5ce]"
              >
                New Password
              </label>
              <div className="relative flex items-center">
                <Lock
                  className="absolute left-3.5 w-4 h-4 text-[#6c6e5e] pointer-events-none"
                  strokeWidth={1.75}
                />
                <input
                  id="newPassword"
                  type="password"
                  required
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="*********"
                  className="w-full bg-transparent border border-[#565847] rounded-md py-2.5 pl-10 pr-3.5 text-sm text-white placeholder-[#6c6e5e] focus:outline-none focus:border-white transition-colors"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="confirmNewPassword"
                className="block text-xs font-medium text-[#d4d5ce]"
              >
                Confirm New Password
              </label>
              <div className="relative flex items-center">
                <Lock
                  className="absolute left-3.5 w-4 h-4 text-[#6c6e5e] pointer-events-none"
                  strokeWidth={1.75}
                />
                <input
                  id="confirmNewPassword"
                  type="password"
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="*********"
                  className="w-full bg-transparent border border-[#565847] rounded-md py-2.5 pl-10 pr-3.5 text-sm text-white placeholder-[#6c6e5e] focus:outline-none focus:border-white transition-colors"
                />
              </div>
            </div>

            {statusMessage && (
              <p className="text-xs text-emerald-300" role="status">
                {statusMessage}
              </p>
            )}

            {error && (
              <p className="text-xs text-red-300" role="alert">
                {error}
              </p>
            )}

            <div className="pt-2 space-y-2.5">
              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full bg-white text-[#1a1b12] font-medium text-sm py-3 rounded-md hover:bg-[#f0f0ec] active:scale-[0.99] disabled:opacity-60 transition-all"
              >
                {isSubmitting ? "Resetting..." : "Reset Password"}
              </button>

              <button
                type="button"
                onClick={() => {
                  setStep("request");
                  setOtp("");
                  setError(null);
                  setStatusMessage(null);
                }}
                className="w-full text-xs text-[#9a9c8c] hover:text-white py-1.5 transition-colors"
              >
                Change email or resend OTP
              </button>
            </div>
          </form>
        )}

        <div className="mt-6">
          <a
            href="/"
            className="inline-flex items-center gap-1.5 text-xs text-[#8a8c7c] hover:text-white transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to Sign In
          </a>
        </div>
      </div>
    </main>
  );
}