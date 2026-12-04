"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Mail, Lock } from "lucide-react";
import { authFetch } from "@/lib/api";

type AuthMode = "signin" | "signup";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";

export default function AuthPage() {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<AuthMode>("signup");

  const [fullName, setFullName] = useState("");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    setStatusMessage(null);

    if (activeTab === "signup" && password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setIsSubmitting(true);

    try {
      const endpoint =
        activeTab === "signup" ? "/api/auth/signup" : "/api/auth/login";

      const payload =
        activeTab === "signup"
          ? { fullName, username, email, password }
          : { email, password };

      const res = await fetch(`${API_URL}${endpoint}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });

      const data = await res.json();

      if (!res.ok) {
        setError(data.error || "Authentication failed.");
        return;
      }

      if (activeTab === "signup") {
        setStatusMessage("Account created! You can now sign in.");
        setFullName("");
        setUsername("");
        setPassword("");
        setConfirmPassword("");
        setActiveTab("signin");
      } else {
        // Store user info if needed for client display, then redirect to vaults/dashboard
        localStorage.setItem("vault_user", JSON.stringify(data.user));
        localStorage.setItem("vault_token", data.token);

        router.push("/vaults");
      }
    } catch {
      //setError("Cannot reach the server. Make sure Express is running on port 4000.");
      setError("Cannot reach the server. It may be waking up, so please try again in a minute.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <main className="min-h-screen w-full bg-[#2d2f1e] flex flex-col items-center justify-center px-6 py-12 text-[#e5e5e0] font-sans">
      <div className="w-full max-w-[380px] flex flex-col items-center">
        {/* Custom Geometric House Logo */}
        <div className="mb-11">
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

        {/* Sign Up / Sign In Tabs */}
        <div className="w-full grid grid-cols-2 border-b border-[#4a4c3b] mb-7">
          <button
            type="button"
            onClick={() => {
              setActiveTab("signup");
              setError(null);
              setStatusMessage(null);
            }}
            className={`pb-3 text-sm font-medium transition-colors relative ${
              activeTab === "signup"
                ? "text-white"
                : "text-[#7a7c6c] hover:text-[#b0b2a4]"
            }`}
          >
            Sign Up
            {activeTab === "signup" && (
              <span className="absolute bottom-[-1px] left-0 w-full h-[1.5px] bg-white" />
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab("signin");
              setError(null);
              setStatusMessage(null);
            }}
            className={`pb-3 text-sm font-medium transition-colors relative ${
              activeTab === "signin"
                ? "text-white"
                : "text-[#7a7c6c] hover:text-[#b0b2a4]"
            }`}
          >
            Sign In
            {activeTab === "signin" && (
              <span className="absolute bottom-[-1px] left-0 w-full h-[1.5px] bg-white" />
            )}
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="w-full space-y-4">
          {activeTab === "signup" && (
            <>
              {/* Full Name */}
              <div className="space-y-1.5">
                <label
                  htmlFor="fullName"
                  className="block text-xs font-medium text-[#d4d5ce]"
                >
                  Full Name
                </label>
                <input
                  id="fullName"
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full bg-transparent border border-[#565847] rounded-md py-2.5 px-3.5 text-sm text-white placeholder-[#6c6e5e] focus:outline-none focus:border-white transition-colors"
                />
              </div>

              {/* Username */}
              <div className="space-y-1.5">
                <label
                  htmlFor="username"
                  className="block text-xs font-medium text-[#d4d5ce]"
                >
                  Username
                </label>
                <input
                  id="username"
                  type="text"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="w-full bg-transparent border border-[#565847] rounded-md py-2.5 px-3.5 text-sm text-white placeholder-[#6c6e5e] focus:outline-none focus:border-white transition-colors"
                />
              </div>
            </>
          )}

          {/* Email */}
          <div className="space-y-1.5">
            <label
              htmlFor="email"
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
                id="email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="example@example.com"
                className="w-full bg-transparent border border-[#565847] rounded-md py-2.5 pl-10 pr-3.5 text-sm text-white placeholder-[#6c6e5e] focus:outline-none focus:border-white transition-colors"
              />
            </div>
          </div>

          {/* Password */}
          <div className="space-y-1.5">
            <label
              htmlFor="password"
              className="block text-xs font-medium text-[#d4d5ce]"
            >
              Password
            </label>
            <div className="relative flex items-center">
              <Lock
                className="absolute left-3.5 w-4 h-4 text-[#6c6e5e] pointer-events-none"
                strokeWidth={1.75}
              />
              <input
                id="password"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="*********"
                className="w-full bg-transparent border border-[#565847] rounded-md py-2.5 pl-10 pr-3.5 text-sm text-white placeholder-[#6c6e5e] focus:outline-none focus:border-white transition-colors"
              />
            </div>
          </div>

          {/* Confirm Password (Sign Up) */}
          {activeTab === "signup" && (
            <div className="space-y-1.5">
              <label
                htmlFor="confirmPassword"
                className="block text-xs font-medium text-[#d4d5ce]"
              >
                Password
              </label>
              <div className="relative flex items-center">
                <Lock
                  className="absolute left-3.5 w-4 h-4 text-[#6c6e5e] pointer-events-none"
                  strokeWidth={1.75}
                />
                <input
                  id="confirmPassword"
                  type="password"
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="*********"
                  className="w-full bg-transparent border border-[#565847] rounded-md py-2.5 pl-10 pr-3.5 text-sm text-white placeholder-[#6c6e5e] focus:outline-none focus:border-white transition-colors"
                />
              </div>
            </div>
          )}

          {activeTab === "signin" && (
            <div className="flex justify-end pt-0.5">
              <a
                href="/forgot-password"
                className="text-[11px] text-[#8a8c7c] hover:text-white transition-colors"
              >
                Forget Password!?
              </a>
            </div>
          )}

          {statusMessage && (
            <p className="text-xs text-emerald-300 pt-0.5" role="status">
              {statusMessage}
            </p>
          )}

          {error && (
            <p className="text-xs text-red-300 pt-0.5" role="alert">
              {error}
            </p>
          )}

          {/* Submit Button */}
          <div className="pt-3">
            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full bg-white text-[#1a1b12] font-medium text-sm py-3 rounded-md hover:bg-[#f0f0ec] active:scale-[0.99] disabled:opacity-60 transition-all"
            >
              {/* {isSubmitting ? "Please wait..." : "Sign In"} */}
              {isSubmitting ? "Please wait..." : activeTab === "signup" ? "Sign Up" : "Sign In"}
            </button>
          </div>
        </form>
      </div>
    </main>
  );
}