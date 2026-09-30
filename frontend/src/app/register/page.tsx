"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth-context";
import { usersApi } from "@/lib/api";
import { ApiError } from "@/lib/api-client";
import { useLocale } from "@/lib/locale-context";
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from "@/lib/types";
import { Button, Eyebrow, FieldLabel, Notice, Spinner, TextInput } from "@/components/ui/atoms";

const GOOGLE_CLIENT_ID = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;

interface GoogleCredentialResponse {
  credential: string;
}
declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          initialize: (config: {
            client_id: string;
            callback: (res: GoogleCredentialResponse) => void;
          }) => void;
          renderButton: (parent: HTMLElement, options: Record<string, unknown>) => void;
        };
      };
    };
  }
}

/** A shared USER/AGENT segmented selector. */
function RoleSelect({
  value,
  onChange,
}: {
  value: "USER" | "AGENT";
  onChange: (r: "USER" | "AGENT") => void;
}) {
  const { t } = useLocale();
  return (
    <div>
      <span className="mb-2 block text-[11px] uppercase tracking-[0.15em] text-muted-foreground">
        {t("auth.roleLabel")}
      </span>
      <div role="radiogroup" aria-label={t("auth.roleLabel")} className="grid grid-cols-2 gap-2">
        {(["USER", "AGENT"] as const).map((r) => {
          const active = value === r;
          return (
            <button
              key={r}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => onChange(r)}
              className={`rounded-lg border px-4 py-3 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 ${
                active
                  ? "border-foreground bg-foreground text-background"
                  : "border-border text-foreground hover:border-foreground"
              }`}
            >
              {r === "USER" ? t("auth.roleUser") : t("auth.roleAgent")}
            </button>
          );
        })}
      </div>
      <p className="mt-2 text-xs text-muted-foreground">{t("auth.roleHint")}</p>
    </div>
  );
}

export default function RegisterPage() {
  const router = useRouter();
  const { register, googleSignIn, refreshSession } = useAuth();
  const { t } = useLocale();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<"USER" | "AGENT">("USER");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Post-Google "choose your role" step.
  const [chooseRole, setChooseRole] = useState(false);
  const [pendingRole, setPendingRole] = useState<"USER" | "AGENT">("USER");
  const [savingRole, setSavingRole] = useState(false);
  const googleBtnRef = useRef<HTMLDivElement>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFieldErrors({});
    setFormError(null);

    if (password.length < PASSWORD_MIN_LENGTH || password.length > PASSWORD_MAX_LENGTH) {
      setFieldErrors({ password: t("auth.passwordLength") });
      return;
    }

    setSubmitting(true);
    try {
      await register({ email, password, role });
      router.push("/");
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 409) setFieldErrors({ email: t("auth.emailInUse") });
        else if (err.fieldErrors) setFieldErrors(err.fieldErrors);
        else setFormError(err.message);
      } else {
        setFormError(t("auth.genericError"));
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleCredential = useCallback(
    async (res: GoogleCredentialResponse) => {
      setFormError(null);
      try {
        const result = await googleSignIn(res.credential);
        if (result.status === "authenticated") {
          // Signed in — now let them pick a role (self-service, USER/AGENT).
          setChooseRole(true);
        } else {
          // Email already has a local account — finish linking on the login page.
          router.push("/login");
        }
      } catch {
        setFormError(t("auth.googleFailed"));
      }
    },
    [googleSignIn, router, t],
  );

  useEffect(() => {
    if (!GOOGLE_CLIENT_ID || chooseRole) return;
    const scriptId = "google-identity-services";
    const renderBtn = () => {
      if (!window.google || !googleBtnRef.current) return;
      window.google.accounts.id.initialize({
        client_id: GOOGLE_CLIENT_ID,
        callback: (res) => void handleGoogleCredential(res),
      });
      window.google.accounts.id.renderButton(googleBtnRef.current, {
        theme: "outline",
        size: "large",
        width: 320,
        text: "signup_with",
      });
    };
    if (document.getElementById(scriptId)) {
      renderBtn();
      return;
    }
    const script = document.createElement("script");
    script.id = scriptId;
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    script.defer = true;
    script.onload = renderBtn;
    document.head.appendChild(script);
  }, [handleGoogleCredential, chooseRole]);

  const confirmRole = async () => {
    setSavingRole(true);
    setFormError(null);
    try {
      await usersApi.changeRole(pendingRole);
      await refreshSession(); // refresh token so the new role takes effect immediately
      router.push("/");
    } catch {
      setFormError(t("auth.roleSaveError"));
    } finally {
      setSavingRole(false);
    }
  };

  // ── Post-Google role step ──────────────────────────────────────────────
  if (chooseRole) {
    return (
      <div className="mx-auto flex min-h-[calc(100vh-3.5rem)] max-w-md flex-col justify-center px-6 py-12">
        <Eyebrow>{t("auth.chooseRoleTitle")}</Eyebrow>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight">{t("auth.roleLabel")}</h1>
        <p className="mt-2 text-sm text-muted-foreground">{t("auth.chooseRoleSubtitle")}</p>

        <div className="mt-8 space-y-6">
          <RoleSelect value={pendingRole} onChange={setPendingRole} />
          {formError ? <Notice tone="error" className="text-red-600">{formError}</Notice> : null}
          <Button onClick={confirmRole} disabled={savingRole} className="w-full">
            {savingRole ? <Spinner className="border-white/40 border-t-white" /> : t("auth.continue")}
          </Button>
        </div>
      </div>
    );
  }

  // ── Registration form ──────────────────────────────────────────────────
  return (
    <div className="mx-auto flex min-h-[calc(100vh-3.5rem)] max-w-md flex-col justify-center px-6 py-12">
      <Eyebrow>{t("auth.registerTitle")}</Eyebrow>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight">{t("auth.register")}</h1>
      <p className="mt-2 text-sm text-muted-foreground">{t("auth.registerSubtitle")}</p>

      <form onSubmit={submit} className="mt-8 space-y-6" noValidate>
        <div>
          <FieldLabel htmlFor="email">{t("auth.email")}</FieldLabel>
          <TextInput
            id="email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
          {fieldErrors.email ? (
            <p className="mt-1 text-xs text-red-600">{fieldErrors.email}</p>
          ) : null}
        </div>

        <div>
          <FieldLabel htmlFor="password">{t("auth.password")}</FieldLabel>
          <TextInput
            id="password"
            type="password"
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
          <p className="mt-1 text-xs text-muted-foreground">{t("auth.passwordHint")}</p>
          {fieldErrors.password ? (
            <p className="mt-1 text-xs text-red-600">{fieldErrors.password}</p>
          ) : null}
        </div>

        <RoleSelect value={role} onChange={setRole} />

        {formError ? <Notice tone="error" className="text-red-600">{formError}</Notice> : null}

        <Button type="submit" disabled={submitting} className="w-full">
          {submitting ? <Spinner className="border-white/40 border-t-white" /> : t("auth.register")}
        </Button>
      </form>

      {/* Google sign-up */}
      {GOOGLE_CLIENT_ID ? (
        <div className="mt-8">
          <div className="mb-4 flex items-center gap-4">
            <span className="h-px flex-1 bg-foreground/10" />
            <span className="text-[11px] uppercase tracking-[0.15em] text-muted-foreground">
              {t("auth.or")}
            </span>
            <span className="h-px flex-1 bg-foreground/10" />
          </div>
          <div ref={googleBtnRef} className="flex justify-center" />
        </div>
      ) : null}

      <p className="mt-6 text-center text-xs text-muted-foreground">
        {t("auth.haveAccount")}{" "}
        <Link href="/login" className="text-foreground underline underline-offset-4">
          {t("auth.signIn")}
        </Link>
      </p>
    </div>
  );
}
