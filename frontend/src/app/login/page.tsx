"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth-context";
import { ApiError, rateLimitMessage } from "@/lib/api-client";
import { Button, Eyebrow, FieldLabel, GhostButton, Notice, Spinner, TextInput } from "@/components/ui/atoms";

const GOOGLE_CLIENT_ID = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;

// Minimal shape of the Google Identity Services API we use.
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

export default function LoginPage() {
  const router = useRouter();
  const { login, googleSignIn, googleLinkConfirm } = useAuth();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Google link-challenge flow state.
  const [linkChallenge, setLinkChallenge] = useState<{ challenge: string; email: string } | null>(
    null,
  );
  const [linkPassword, setLinkPassword] = useState("");
  const [linkError, setLinkError] = useState<string | null>(null);
  const [linkSubmitting, setLinkSubmitting] = useState(false);

  const googleBtnRef = useRef<HTMLDivElement>(null);

  const handleGoogleCredential = useCallback(
    async (res: GoogleCredentialResponse) => {
      setFormError(null);
      try {
        const result = await googleSignIn(res.credential);
        if (result.status === "authenticated") {
          router.push("/");
        } else {
          // Email matches an existing local account — confirm to link.
          setLinkChallenge({ challenge: result.challenge, email: result.email });
        }
      } catch {
        setFormError("Google sign-in failed. Please try again.");
      }
    },
    [googleSignIn, router],
  );

  // Load the Google Identity Services script and render the button.
  useEffect(() => {
    if (!GOOGLE_CLIENT_ID) return;
    const scriptId = "google-identity-services";
    const render = () => {
      if (!window.google || !googleBtnRef.current) return;
      window.google.accounts.id.initialize({
        client_id: GOOGLE_CLIENT_ID,
        callback: (res) => void handleGoogleCredential(res),
      });
      window.google.accounts.id.renderButton(googleBtnRef.current, {
        theme: "outline",
        size: "large",
        width: 320,
        text: "signin_with",
      });
    };

    if (document.getElementById(scriptId)) {
      render();
      return;
    }
    const script = document.createElement("script");
    script.id = scriptId;
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    script.defer = true;
    script.onload = render;
    document.head.appendChild(script);
  }, [handleGoogleCredential]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSubmitting(true);
    try {
      await login({ email, password });
      router.push("/");
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setFormError("Incorrect email or password.");
      } else if (err instanceof ApiError && err.status === 429) {
        setFormError(rateLimitMessage(err));
      } else {
        setFormError("Something went wrong. Please try again.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  const confirmLink = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!linkChallenge) return;
    setLinkError(null);
    setLinkSubmitting(true);
    try {
      await googleLinkConfirm(linkChallenge.challenge, linkPassword);
      router.push("/");
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setLinkError("Incorrect password, or the link challenge expired.");
      } else {
        setLinkError("Could not link the account. Please try again.");
      }
    } finally {
      setLinkSubmitting(false);
    }
  };

  // Link-challenge confirmation view.
  if (linkChallenge) {
    return (
      <div className="mx-auto flex min-h-[calc(100vh-3.5rem)] max-w-md flex-col justify-center px-6 py-12">
        <Eyebrow>Link your account</Eyebrow>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight">Confirm password</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          An account already exists for <strong>{linkChallenge.email}</strong>. Enter its
          password to link your Google sign-in. The challenge expires in 10 minutes.
        </p>

        <form onSubmit={confirmLink} className="mt-8 space-y-6">
          <div>
            <FieldLabel htmlFor="linkPassword">Account password</FieldLabel>
            <TextInput
              id="linkPassword"
              type="password"
              autoComplete="current-password"
              value={linkPassword}
              onChange={(e) => setLinkPassword(e.target.value)}
              required
            />
          </div>

          {linkError ? <Notice className="text-red-600">{linkError}</Notice> : null}

          <Button type="submit" disabled={linkSubmitting} className="w-full">
            {linkSubmitting ? (
              <Spinner className="border-white/40 border-t-white" />
            ) : (
              "Link & sign in"
            )}
          </Button>
        </form>

        <button
          type="button"
          onClick={() => {
            setLinkChallenge(null);
            setLinkPassword("");
            setLinkError(null);
          }}
          className="mt-6 text-center text-xs text-muted-foreground underline underline-offset-4 hover:text-foreground"
        >
          Cancel
        </button>
      </div>
    );
  }

  return (
    <div className="mx-auto flex min-h-[calc(100vh-3.5rem)] max-w-md flex-col justify-center px-6 py-12">
      <Eyebrow>Welcome back</Eyebrow>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight">Sign in</h1>

      <form onSubmit={submit} className="mt-8 space-y-6">
        <div>
          <FieldLabel htmlFor="email">Email</FieldLabel>
          <TextInput
            id="email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
        </div>

        <div>
          <FieldLabel htmlFor="password">Password</FieldLabel>
          <TextInput
            id="password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
        </div>

        {formError ? <Notice className="text-red-600">{formError}</Notice> : null}

        <Button type="submit" disabled={submitting} className="w-full">
          {submitting ? <Spinner className="border-white/40 border-t-white" /> : "Sign in"}
        </Button>
      </form>

      {/* Google sign-in */}
      {GOOGLE_CLIENT_ID ? (
        <div className="mt-8">
          <div className="mb-4 flex items-center gap-4">
            <span className="h-px flex-1 bg-foreground/10" />
            <span className="text-[11px] uppercase tracking-[0.15em] text-muted-foreground">or</span>
            <span className="h-px flex-1 bg-foreground/10" />
          </div>
          <div ref={googleBtnRef} className="flex justify-center" />
        </div>
      ) : null}

      <p className="mt-6 text-center text-xs text-muted-foreground">
        No account?{" "}
        <Link href="/register" className="text-foreground underline underline-offset-4">
          Create one
        </Link>
      </p>
    </div>
  );
}
