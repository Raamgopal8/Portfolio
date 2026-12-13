"use client";

import React, { useState, useEffect } from "react";

export interface VisitorProfile {
  name: string;
  email: string;
  company: string;
  role: string;
  registeredAt: string;
}

interface VisitorGateModalProps {
  open: boolean;
  initialProfile?: VisitorProfile | null;
  firstPrompt?: string;
  chatHistory?: Array<{ sender: string; text: string; createdAt?: number }>;
  model?: string;
  mode?: "gate" | "edit";
  onClose: () => void;
  onSuccess: (profile: VisitorProfile) => void;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function VisitorGateModal({
  open,
  initialProfile,
  firstPrompt,
  chatHistory,
  model,
  mode = "gate",
  onClose,
  onSuccess,
}: VisitorGateModalProps) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [company, setCompany] = useState("");
  const [role, setRole] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    queueMicrotask(() => {
      setName(initialProfile?.name ?? "");
      setEmail(initialProfile?.email ?? "");
      setCompany(initialProfile?.company ?? "");
      setRole(initialProfile?.role ?? "");
      setFieldErrors({});
      setSubmitError(null);
    });
  }, [open, initialProfile]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const validate = () => {
    const errs: Record<string, string> = {};
    if (name.trim().length < 2) errs.name = "Please enter your full name.";
    if (!EMAIL_REGEX.test(email.trim())) errs.email = "Please enter a valid email address.";
    if (company.trim().length < 2) errs.company = "Please enter your company name.";
    if (role.trim().length < 2) errs.role = "Please enter your role or title.";
    setFieldErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    if (!validate()) return;

    setSubmitting(true);
    try {
      const response = await fetch("/api/curator/lead", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          company: company.trim(),
          role: role.trim(),
          firstPrompt: firstPrompt ?? "",
          chatHistory: chatHistory ?? [],
          model: model ?? "",
          source: mode === "edit" ? "curator-profile-update" : "curator-chat",
        }),
      });

      const data = await response.json();
      if (!response.ok || !data.ok) {
        if (data.errors) setFieldErrors(data.errors);
        setSubmitError(data.error || "Unable to save your details. Please try again.");
        return;
      }

      onSuccess(data.profile as VisitorProfile);
    } catch {
      setSubmitError("Network error. Please check your connection and try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/45 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="visitor-gate-title"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-md rounded-3xl bg-surface border border-outline-variant/50 shadow-2xl overflow-hidden animate-rise-up"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Accent */}
        <div className="h-1 w-full bg-gradient-to-r from-primary via-secondary to-primary" />

        {/* Close Button */}
        <button
          type="button"
          onClick={onClose}
          title={mode === "edit" ? "Close" : "Close and keep reading"}
          className="absolute top-4 right-4 w-8 h-8 rounded-full flex items-center justify-center text-on-surface-variant hover:bg-surface-container hover:text-primary transition-colors"
        >
          <span className="material-symbols-outlined !text-lg">close</span>
        </button>

        <div className="p-7 md:p-8">
          {/* Header */}
          <div className="mb-6 pr-6">
            <span className="inline-flex items-center gap-1.5 text-[9px] font-label-caps uppercase tracking-[0.25em] text-secondary mb-2">
              <span className="material-symbols-outlined !text-sm">badge</span>
              {mode === "edit" ? "Visitor Profile" : "Archival Access"}
            </span>
            <h2
              id="visitor-gate-title"
              className="font-serif text-2xl font-bold text-primary leading-tight"
            >
              {mode === "edit" ? "Update Your Details" : "Continue the Conversation"}
            </h2>
            <p className="text-xs text-on-surface-variant mt-2 leading-relaxed">
              {mode === "edit"
                ? "Keep your professional details current for Raamgopal's archives."
                : "Leave a brief introduction to unlock unlimited access to The Curator and explore Raamgopal's work."}
            </p>
          </div>

          {/* Form */}
          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <div>
              <label
                htmlFor="visitor-name"
                className="block text-[9px] font-label-caps uppercase tracking-[0.2em] text-on-surface-variant mb-1.5"
              >
                Full Name *
              </label>
              <input
                id="visitor-name"
                type="text"
                autoFocus
                autoComplete="name"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (fieldErrors.name) setFieldErrors((p) => ({ ...p, name: "" }));
                }}
                placeholder="Jane Doe"
                className={`w-full px-4 py-2.5 rounded-xl bg-surface-container-lowest border text-sm text-primary placeholder:text-on-surface-variant/40 focus:outline-none transition-colors ${
                  fieldErrors.name
                    ? "border-error focus:border-error"
                    : "border-outline-variant/60 focus:border-primary"
                }`}
              />
              {fieldErrors.name && (
                <p className="text-[11px] text-error mt-1">{fieldErrors.name}</p>
              )}
            </div>

            <div>
              <label
                htmlFor="visitor-email"
                className="block text-[9px] font-label-caps uppercase tracking-[0.2em] text-on-surface-variant mb-1.5"
              >
                Email ID *
              </label>
              <input
                id="visitor-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (fieldErrors.email) setFieldErrors((p) => ({ ...p, email: "" }));
                }}
                placeholder="jane@company.com"
                className={`w-full px-4 py-2.5 rounded-xl bg-surface-container-lowest border text-sm text-primary placeholder:text-on-surface-variant/40 focus:outline-none transition-colors ${
                  fieldErrors.email
                    ? "border-error focus:border-error"
                    : "border-outline-variant/60 focus:border-primary"
                }`}
              />
              {fieldErrors.email && (
                <p className="text-[11px] text-error mt-1">{fieldErrors.email}</p>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="visitor-company"
                  className="block text-[9px] font-label-caps uppercase tracking-[0.2em] text-on-surface-variant mb-1.5"
                >
                  Company Name *
                </label>
                <input
                  id="visitor-company"
                  type="text"
                  autoComplete="organization"
                  value={company}
                  onChange={(e) => {
                    setCompany(e.target.value);
                    if (fieldErrors.company) setFieldErrors((p) => ({ ...p, company: "" }));
                  }}
                  placeholder="Acme Inc."
                  className={`w-full px-4 py-2.5 rounded-xl bg-surface-container-lowest border text-sm text-primary placeholder:text-on-surface-variant/40 focus:outline-none transition-colors ${
                    fieldErrors.company
                      ? "border-error focus:border-error"
                      : "border-outline-variant/60 focus:border-primary"
                  }`}
                />
                {fieldErrors.company && (
                  <p className="text-[11px] text-error mt-1">{fieldErrors.company}</p>
                )}
              </div>

              <div>
                <label
                  htmlFor="visitor-role"
                  className="block text-[9px] font-label-caps uppercase tracking-[0.2em] text-on-surface-variant mb-1.5"
                >
                  Role *
                </label>
                <input
                  id="visitor-role"
                  type="text"
                  autoComplete="organization-title"
                  value={role}
                  onChange={(e) => {
                    setRole(e.target.value);
                    if (fieldErrors.role) setFieldErrors((p) => ({ ...p, role: "" }));
                  }}
                  placeholder="Engineering Lead"
                  className={`w-full px-4 py-2.5 rounded-xl bg-surface-container-lowest border text-sm text-primary placeholder:text-on-surface-variant/40 focus:outline-none transition-colors ${
                    fieldErrors.role
                      ? "border-error focus:border-error"
                      : "border-outline-variant/60 focus:border-primary"
                  }`}
                />
                {fieldErrors.role && (
                  <p className="text-[11px] text-error mt-1">{fieldErrors.role}</p>
                )}
              </div>
            </div>

            {submitError && (
              <div className="px-3.5 py-2.5 rounded-xl bg-error-container text-on-error-container text-xs flex items-center gap-2">
                <span className="material-symbols-outlined !text-base">error</span>
                <span>{submitError}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full mt-2 flex items-center justify-center gap-2 px-6 py-3 rounded-full bg-primary text-on-primary font-label-caps text-[10px] uppercase tracking-[0.2em] hover:opacity-90 active:scale-[0.99] transition-all shadow-lg shadow-primary/15 disabled:opacity-50"
            >
              {submitting ? (
                <>
                  <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  Submitting…
                </>
              ) : (
                <>
                  <span>{mode === "edit" ? "Save Details" : "Unlock Full Chat"}</span>
                  <span className="material-symbols-outlined !text-base">
                    {mode === "edit" ? "check" : "arrow_forward"}
                  </span>
                </>
              )}
            </button>

            <p className="flex items-center justify-center gap-1.5 text-[10px] text-on-surface-variant/60 pt-1 text-center">
              <span className="material-symbols-outlined !text-xs">lock</span>
              Used solely for professional follow-up — never shared or sold.
            </p>
          </form>
        </div>
      </div>
    </div>
  );
}
