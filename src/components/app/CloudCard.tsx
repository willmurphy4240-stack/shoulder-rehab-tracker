import { useState, type FormEvent } from "react";
import { Link } from "react-router";
import { Button, Card, Field } from "@/components/app/ui";
import { changePassword, signIn, signOut, signUp, syncNow, useCloud, type CloudState } from "@/lib/cloud";

const STATUS: Partial<Record<CloudState["status"], string>> = {
  saving: "Saving…",
  offline: "You're offline. Your changes are on this device and will save when you're back online.",
  error: "Couldn't reach the backup. Your changes are on this device, and it will keep trying.",
  update: "This app is out of date. Close it and open it again to keep backing up.",
};

export function CloudCard() {
  const cloud = useCloud();
  if (cloud.status === "off" || cloud.status === "loading") return null;
  if (cloud.status === "signedOut")
    return (
      <Card title="Cloud backup" label="Cloud backup">
        <p className="mb-4 text-sm text-muted-foreground">Sign in to save every change automatically. Workouts already on this device are kept and combined with your account.</p>
        <SignIn />
      </Card>
    );
  return (
    <Card title="Cloud backup" label="Cloud backup">
      <p role="status" className="text-sm">
        {STATUS[cloud.status] ?? `Saved ${cloud.savedAt ? new Date(cloud.savedAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) : ""}`}
      </p>
      <p className="mt-1 text-sm break-words text-muted-foreground">Signed in as {cloud.email}</p>
      <div className="mt-3 flex gap-2">
        <Button onClick={() => void syncNow()}>Save now</Button>
        <Button onClick={() => window.confirm("Sign out? Your data stays on this device, but new changes won't be backed up.") && void signOut()}>Sign out</Button>
      </div>
      <NewPassword />
    </Card>
  );
}

/** For signing in on another device when the password is lost. */
function NewPassword() {
  const { email } = useCloud();
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [code, setCode] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const ready = password.length >= 8 && (code === null || code.trim() !== "") && !busy;

  async function save() {
    setBusy(true);
    setMessage(null);
    try {
      const result = await changePassword(password, code?.trim() || undefined);
      if (result.status === "changed") {
        setOpen(false);
        setPassword("");
        setCode(null);
        setMessage("Password changed. Use it to sign in on your other devices.");
      } else {
        if (result.status === "code") setCode("");
        setMessage(result.message);
      }
    } catch {
      setMessage("Couldn't connect. Try again.");
    }
    setBusy(false);
  }

  return (
    <div className="mt-3">
      {open ? (
        <form
          className="space-y-4"
          onSubmit={(e: FormEvent) => {
            e.preventDefault();
            if (ready) void save();
          }}
        >
          <input type="email" autoComplete="username" value={email ?? ""} readOnly hidden />
          {/* Shown as typed, so it can be written down and used on another device. */}
          <Field label="New password (8 characters or more)">
            <input className="field" type="text" autoComplete="new-password" autoCapitalize="none" autoCorrect="off" spellCheck={false} value={password} onChange={(e) => setPassword(e.target.value)} />
          </Field>
          {code !== null && (
            <Field label="Code from the email">
              <input className="field" inputMode="numeric" autoComplete="one-time-code" value={code} onChange={(e) => setCode(e.target.value)} />
            </Field>
          )}
          <div className="flex gap-2">
            <Button type="submit" variant="primary" className="flex-1" disabled={!ready}>
              Save new password
            </Button>
            <Button type="button" onClick={() => setOpen(false)}>
              Cancel
            </Button>
          </div>
        </form>
      ) : (
        <button type="button" className="min-h-11 text-sm underline underline-offset-4" onClick={() => { setMessage(null); setOpen(true); }}>
          Forgot your password? Set a new one
        </button>
      )}
      {message && <p role="alert" className="mt-2 text-sm">{message}</p>}
    </div>
  );
}

function SignIn() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const ready = email.includes("@") && password.length >= 8 && !busy;

  async function run(action: typeof signIn) {
    setBusy(true);
    setMessage(null);
    try {
      setMessage(await action(email.trim(), password));
    } catch {
      setMessage("Couldn't connect. Try again.");
    }
    setBusy(false);
  }
  return (
    <form
      className="space-y-4"
      onSubmit={(e: FormEvent) => {
        e.preventDefault();
        if (ready) void run(signIn);
      }}
    >
      <Field label="Email">
        <input className="field" type="email" autoComplete="email" autoCapitalize="none" value={email} onChange={(e) => setEmail(e.target.value)} />
      </Field>
      <Field label="Password (8 characters or more)">
        <input className="field" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
      </Field>
      {message && <p role="alert" className="text-sm">{message}</p>}
      <div className="flex gap-2">
        <Button type="submit" variant="primary" className="flex-1" disabled={!ready}>
          Sign in
        </Button>
        <Button type="button" className="flex-1" disabled={!ready} onClick={() => void run(signUp)}>
          Create account
        </Button>
      </div>
    </form>
  );
}

/** One line on every page when changes aren't reaching the cloud. */
export function BackupNotice() {
  const { status } = useCloud();
  if (status === "signedOut")
    return (
      <Link to="/settings" className="mb-3 block border-b border-border pb-3 text-sm text-destructive underline underline-offset-4">
        Not backed up. Sign in to protect your data.
      </Link>
    );
  if (status === "error" || status === "update")
    return (
      <Link to="/settings" className="mb-3 block border-b border-border pb-3 text-sm text-destructive underline underline-offset-4">
        Latest changes aren't backed up yet.
      </Link>
    );
  return null;
}
