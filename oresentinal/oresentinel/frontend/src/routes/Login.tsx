import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowRight, Lock, ShieldCheck } from "lucide-react";
import { api, ApiError } from "../services/api";
import { useMe } from "../services/queries";
import { Badge, Button, Field, InlineStatus, TextInput } from "../components/ui";

const DEMO_ACCOUNTS = [
  { role: "Analyst", email: "analyst@oresentinel.local", note: "Upload, assess, review incidents" },
  { role: "Administrator", email: "admin@oresentinel.local", note: "Configuration, calibration, demo reset" },
  { role: "Viewer", email: "viewer@oresentinel.local", note: "Read-only access" },
];

export function Login() {
  const [email, setEmail] = useState("analyst@oresentinel.local");
  const [password, setPassword] = useState("Sentinel#2026");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const queryClient = useQueryClient();
  const me = useMe();

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError(null);
    try {
      await api.login(email.trim(), password);
      await queryClient.invalidateQueries({ queryKey: ["me"] });
      const next = params.get("next");
      navigate(next && next.startsWith("/") ? next : "/dashboard", { replace: true });
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "Sign-in failed. Try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="grid min-h-screen bg-void lg:grid-cols-[1.1fr_1fr]">
      <section className="relative hidden overflow-hidden border-r border-line/60 lg:block">
        <img
          src="/assets/industrial/ore-macro.jpg"
          alt="Macro photograph of raw iron ore surface used as the sign-in backdrop."
          className="absolute inset-0 h-full w-full object-cover opacity-60"
        />
        <div className="absolute inset-0 bg-gradient-to-tr from-void via-void/70 to-transparent" />
        <div className="relative flex h-full flex-col justify-between p-10">
          <Link to="/" className="flex items-center gap-2.5">
            <img src="/assets/brand/emblem.svg" alt="" className="h-9 w-9" />
            <div>
              <div className="text-[13px] font-semibold tracking-[0.2em] text-mineral">ORESENTINEL</div>
              <div className="text-[10px] uppercase tracking-[0.16em] text-muted/70">Research prototype</div>
            </div>
          </Link>
          <div className="max-w-[34ch]">
            <h1 className="display text-[44px] leading-[0.95] text-mineral">
              Built to see
              <br />
              what others miss.
            </h1>
            <p className="mt-4 text-[13px] leading-relaxed text-muted">
              Detection is only the start. This workspace keeps the measurement, the alert record, the human
              review and the recorded outcome in one traceable line.
            </p>
            <div className="mt-6 flex flex-wrap gap-2">
              <Badge tone="info">Demo environment</Badge>
              <Badge tone="warning">Not a certified safety system</Badge>
            </div>
          </div>
          <p className="text-[10.5px] leading-relaxed text-muted/60">
            Concept prototype for Tata Steel Women of Mettle 2026. No plant machinery is connected and no
            control commands are issued.
          </p>
        </div>
      </section>

      <section className="flex items-center justify-center px-5 py-10">
        <div className="w-full max-w-[380px]">
          <div className="mb-7 lg:hidden">
            <Link to="/" className="flex items-center gap-2">
              <img src="/assets/brand/emblem.svg" alt="" className="h-8 w-8" />
              <span className="text-[12px] font-semibold tracking-[0.2em]">ORESENTINEL</span>
            </Link>
          </div>

          <div className="mb-1 flex items-center gap-2 text-[10px] uppercase tracking-[0.18em] text-copper/80">
            <Lock size={11} /> Restricted workspace
          </div>
          <h2 className="display text-[28px] text-mineral">Sign in</h2>
          <p className="mt-1.5 text-[12px] text-muted">
            Use a demonstration account. Sessions are stored in a secure cookie and expire automatically.
          </p>

          {me.data ? (
            <div className="mt-4">
              <InlineStatus tone="healthy">
                You are already signed in as {me.data.user.email}.{" "}
                <Link to="/dashboard" className="underline">
                  Continue to the workspace
                </Link>
                .
              </InlineStatus>
            </div>
          ) : null}

          <form onSubmit={submit} className="mt-5 space-y-3.5">
            <Field label="Email" htmlFor="email">
              <TextInput
                id="email"
                type="email"
                autoComplete="username"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                required
              />
            </Field>
            <Field label="Password" htmlFor="password">
              <TextInput
                id="password"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
              />
            </Field>
            {error ? <InlineStatus tone="critical">{error}</InlineStatus> : null}
            <Button type="submit" variant="primary" size="lg" className="w-full" loading={loading}>
              Sign in <ArrowRight size={14} />
            </Button>
          </form>

          <div className="mt-6 border-t border-line/60 pt-4">
            <div className="mb-2 flex items-center gap-1.5 text-[10px] uppercase tracking-[0.14em] text-muted/70">
              <ShieldCheck size={11} /> Demonstration accounts
            </div>
            <ul className="space-y-1">
              {DEMO_ACCOUNTS.map((account) => (
                <li key={account.email}>
                  <button
                    type="button"
                    onClick={() => {
                      setEmail(account.email);
                      setPassword("Sentinel#2026");
                    }}
                    className="flex w-full items-center justify-between gap-2 border border-line/50 px-2.5 py-1.5 text-left transition-colors hover:border-copper/40 hover:bg-elevated/40"
                  >
                    <span>
                      <span className="block text-[11.5px] text-mineral/90">{account.email}</span>
                      <span className="block text-[10px] text-muted/60">{account.note}</span>
                    </span>
                    <span className="text-[9.5px] uppercase tracking-[0.1em] text-copper/70">{account.role}</span>
                  </button>
                </li>
              ))}
            </ul>
            <p className="mt-2 text-[10px] leading-snug text-muted/50">
              Demonstration password <span className="mono text-muted/80">Sentinel#2026</span>. Change it in{" "}
              <span className="mono">.env</span> before any shared deployment.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
