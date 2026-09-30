"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { usersApi } from "@/lib/api";
import { ApiError } from "@/lib/api-client";
import { useAuth } from "@/lib/auth-context";
import { useLocale } from "@/lib/locale-context";
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH, type UserProfile } from "@/lib/types";
import { PreferencesSection } from "@/components/preferences-section";
import { Dialog } from "@/components/ui/dialog";
import {
  Badge,
  Button,
  Eyebrow,
  FieldLabel,
  GhostButton,
  Notice,
  Spinner,
  TextInput,
} from "@/components/ui/atoms";

export default function AccountPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { isAuthenticated, loading: authLoading, logout } = useAuth();
  const { t: tt } = useLocale();

  useEffect(() => {
    if (!authLoading && !isAuthenticated) router.replace("/login");
  }, [authLoading, isAuthenticated, router]);

  const { data, isLoading, error } = useQuery<UserProfile>({
    queryKey: ["me"],
    queryFn: ({ signal }) => usersApi.me(signal),
    enabled: isAuthenticated,
  });

  if (authLoading || (isAuthenticated && isLoading)) {
    return (
      <div className="flex justify-center py-24">
        <Spinner />
      </div>
    );
  }

  if (!isAuthenticated) return null;

  if (error || !data) {
    return (
      <div className="mx-auto max-w-2xl px-6 py-16">
        <Notice>Could not load your profile.</Notice>
      </div>
    );
  }

  const hasGoogle = data.linkedProviders.includes("google");

  return (
    <div className="mx-auto max-w-2xl px-6 py-10">
      <header className="mb-8">
        <Eyebrow>{tt("account.eyebrow")}</Eyebrow>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight text-foreground">
          {tt("account.title")}
        </h1>
      </header>

      <section className="mb-10 border border-border p-5">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm text-muted-foreground">{tt("account.signedInAs")}</p>
            <p className="text-lg text-foreground">{data.email}</p>
          </div>
          <div className="flex flex-col items-end gap-2">
            <Badge>{data.role}</Badge>
            <span className="text-[11px] uppercase tracking-wide text-muted-foreground">
              {data.status}
            </span>
          </div>
        </div>
        <dl className="mt-4 flex flex-wrap gap-x-8 gap-y-2 text-xs text-muted-foreground">
          <div>
            <dt className="uppercase tracking-wide">{tt("account.memberSince")}</dt>
            <dd className="mt-0.5 text-foreground">
              {new Date(data.createdAt).toLocaleDateString()}
            </dd>
          </div>
          <div>
            <dt className="uppercase tracking-wide">{tt("account.signInMethods")}</dt>
            <dd className="mt-0.5 text-foreground">
              {[data.hasPassword ? "password" : null, ...data.linkedProviders]
                .filter(Boolean)
                .join(", ") || "—"}
            </dd>
          </div>
        </dl>
      </section>

      <EmailSection
        currentEmail={data.email}
        onUpdated={() => queryClient.invalidateQueries({ queryKey: ["me"] })}
      />

      <PasswordSection
        onChanged={async () => {
          await logout();
          router.push("/login");
        }}
      />

      <GoogleSection
        hasGoogle={hasGoogle}
        onUnlinked={() => queryClient.invalidateQueries({ queryKey: ["me"] })}
      />

      <RoleSection
        currentRole={data.role}
        onChanged={() => queryClient.invalidateQueries({ queryKey: ["me"] })}
      />

      <PreferencesSection />

      <DangerZone
        email={data.email}
        onDeleted={async () => {
          await logout();
          router.push("/");
        }}
      />
    </div>
  );
}

function EmailSection({ currentEmail, onUpdated }: { currentEmail: string; onUpdated: () => void }) {
  const [email, setEmail] = useState(currentEmail);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: () => usersApi.updateEmail({ email }),
    onSuccess: () => {
      setMsg("Email updated.");
      setErr(null);
      onUpdated();
    },
    onError: (e) => {
      setMsg(null);
      if (e instanceof ApiError && e.status === 409) setErr("That email is already in use.");
      else if (e instanceof ApiError && e.fieldErrors?.email) setErr(e.fieldErrors.email);
      else setErr("Could not update email.");
    },
  });

  return (
    <section className="mb-10">
      <Eyebrow>Email</Eyebrow>
      <form
        className="mt-3 flex items-end gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          mutation.mutate();
        }}
      >
        <div className="flex-1">
          <FieldLabel htmlFor="email">Email address</FieldLabel>
          <TextInput
            id="email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
        </div>
        <Button type="submit" disabled={mutation.isPending || email === currentEmail}>
          {mutation.isPending ? "Saving…" : "Save"}
        </Button>
      </form>
      {msg ? <p className="mt-2 text-xs text-green-700">{msg}</p> : null}
      {err ? <p className="mt-2 text-xs text-red-600">{err}</p> : null}
    </section>
  );
}

function PasswordSection({ onChanged }: { onChanged: () => void }) {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [err, setErr] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: () => usersApi.changePassword({ currentPassword, newPassword }),
    onSuccess: onChanged,
    onError: (e) => {
      if (e instanceof ApiError && e.fieldErrors?.newPassword) setErr(e.fieldErrors.newPassword);
      else if (e instanceof ApiError && e.status === 422) setErr("Current password is incorrect.");
      else setErr("Could not change password.");
    },
  });

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    if (newPassword.length < PASSWORD_MIN_LENGTH || newPassword.length > PASSWORD_MAX_LENGTH) {
      setErr(`New password must be ${PASSWORD_MIN_LENGTH}–${PASSWORD_MAX_LENGTH} characters.`);
      return;
    }
    mutation.mutate();
  };

  return (
    <section className="mb-10 border-t border-border pt-8">
      <Eyebrow>Password</Eyebrow>
      <p className="mt-2 text-xs text-muted-foreground">
        Changing your password signs out all sessions — you&apos;ll need to sign in again.
      </p>
      <form onSubmit={submit} className="mt-4 space-y-4">
        <div>
          <FieldLabel htmlFor="currentPassword">Current password</FieldLabel>
          <TextInput
            id="currentPassword"
            type="password"
            autoComplete="current-password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            required
          />
        </div>
        <div>
          <FieldLabel htmlFor="newPassword">New password</FieldLabel>
          <TextInput
            id="newPassword"
            type="password"
            autoComplete="new-password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            required
          />
        </div>
        {err ? <p className="text-xs text-red-600">{err}</p> : null}
        <Button type="submit" disabled={mutation.isPending}>
          {mutation.isPending ? "Changing…" : "Change password"}
        </Button>
      </form>
    </section>
  );
}

function GoogleSection({ hasGoogle, onUnlinked }: { hasGoogle: boolean; onUnlinked: () => void }) {
  const [err, setErr] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: () => usersApi.unlinkGoogle(),
    onSuccess: onUnlinked,
    onError: (e) => {
      if (e instanceof ApiError && e.status === 409)
        setErr("Can't unlink — it's your only sign-in method. Set a password first.");
      else if (e instanceof ApiError && e.status === 404) setErr("No Google identity linked.");
      else setErr("Could not unlink Google.");
    },
  });

  return (
    <section className="border-t border-border pt-8">
      <Eyebrow>Google</Eyebrow>
      <div className="mt-3 flex items-center justify-between">
        <p className="text-sm text-muted-foreground">
          {hasGoogle ? "A Google account is linked." : "No Google account linked."}
        </p>
        {hasGoogle ? (
          <GhostButton onClick={() => mutation.mutate()} disabled={mutation.isPending}>
            {mutation.isPending ? "Unlinking…" : "Unlink Google"}
          </GhostButton>
        ) : null}
      </div>
      {err ? <p className="mt-2 text-xs text-red-600">{err}</p> : null}
    </section>
  );
}

function RoleSection({
  currentRole,
  onChanged,
}: {
  currentRole: string;
  onChanged: () => void;
}) {
  const { t } = useLocale();
  const { refreshSession } = useAuth();
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const target: "USER" | "AGENT" = currentRole === "AGENT" ? "USER" : "AGENT";

  const mutation = useMutation({
    mutationFn: () => usersApi.changeRole(target),
    onSuccess: async () => {
      await refreshSession();
      setErr(null);
      setMsg(t("account.roleChanged"));
      onChanged();
    },
    onError: () => {
      setMsg(null);
      setErr(t("auth.roleSaveError"));
    },
  });

  // Admins manage their role via admin tooling, not this self-service section.
  if (currentRole === "ADMIN") return null;

  return (
    <section className="mt-10 border-t border-border pt-8">
      <Eyebrow>{t("account.roleSection")}</Eyebrow>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-md text-sm text-muted-foreground">
          {t("account.currentRole")}: <span className="text-foreground">{currentRole}</span>
          <br />
          <span className="text-xs">{t("auth.roleHint")}</span>
        </p>
        <GhostButton onClick={() => mutation.mutate()} disabled={mutation.isPending}>
          {mutation.isPending
            ? t("account.saving")
            : target === "AGENT"
              ? t("account.becomeAgent")
              : t("account.becomeUser")}
        </GhostButton>
      </div>
      {msg ? (
        <p role="status" aria-live="polite" className="mt-2 text-xs text-green-700">
          {msg}
        </p>
      ) : null}
      {err ? (
        <p role="alert" aria-live="assertive" className="mt-2 text-xs text-red-600">
          {err}
        </p>
      ) : null}
    </section>
  );
}

function DangerZone({ email, onDeleted }: { email: string; onDeleted: () => void }) {
  const [open, setOpen] = useState(false);
  const [confirmText, setConfirmText] = useState("");
  const [err, setErr] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: () => usersApi.deleteMe(),
    onSuccess: onDeleted,
    onError: () => setErr("Could not delete your account. Please try again."),
  });

  const close = () => {
    if (mutation.isPending) return;
    setOpen(false);
    setConfirmText("");
    setErr(null);
  };

  const confirmed = confirmText.trim().toLowerCase() === email.trim().toLowerCase();

  return (
    <section className="mt-10 border-t border-red-500/30 pt-8">
      <Eyebrow className="text-red-600">Danger zone</Eyebrow>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-md text-sm text-muted-foreground">
          Deleting your account revokes all sessions immediately. Your personal data is
          anonymized after a 30-day window; this cannot be undone once completed.
        </p>
        <GhostButton
          onClick={() => setOpen(true)}
          className="border-red-300 text-red-600 hover:border-red-500"
        >
          Delete account
        </GhostButton>
      </div>

      <Dialog open={open} onClose={close} title="Delete your account?">
        <p className="mt-2 text-sm text-muted-foreground">
          This schedules your account for deletion and signs you out everywhere. To confirm,
          type your email <strong className="text-foreground">{email}</strong> below.
        </p>
        <div className="mt-4">
          <FieldLabel htmlFor="delete-confirm">Confirm email</FieldLabel>
          <TextInput
            id="delete-confirm"
            value={confirmText}
            onChange={(e) => setConfirmText(e.target.value)}
            placeholder={email}
            autoComplete="off"
          />
        </div>
        {err ? (
          <p role="alert" aria-live="assertive" className="mt-2 text-xs text-red-600">
            {err}
          </p>
        ) : null}
        <div className="mt-5 flex gap-2">
          <Button
            onClick={() => mutation.mutate()}
            disabled={!confirmed || mutation.isPending}
            className="bg-red-600 text-white"
          >
            {mutation.isPending ? "Deleting…" : "Delete account"}
          </Button>
          <GhostButton onClick={close} disabled={mutation.isPending}>
            Cancel
          </GhostButton>
        </div>
      </Dialog>
    </section>
  );
}
