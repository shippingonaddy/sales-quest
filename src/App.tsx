import { useEffect, useState, type FC, type ReactNode } from "react";
import { QueryClientProvider } from "@tanstack/react-query";
import type { Session } from "@supabase/supabase-js";
import posthog from "posthog-js";
import SalesQuest from "./pages/SalesQuest";
import { queryClient } from "./lib/react-query";
import { supabase } from "./lib/supabase";
import { SessionContext, useSession } from "./lib/session";

export { useSession } from "./lib/session";

// ─── Auth provider ────────────────────────────────────────────────────────────

const AuthProvider: FC<{ children: ReactNode }> = ({ children }) => {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      const user = data.session?.user
      if (user?.email) {
        posthog.identify(user.id, { email_domain: user.email.split('@')[1] })
      }
      setSession(data.session);
      setLoading(false);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((event, s) => {
      if (event === 'SIGNED_IN' && s?.user?.email) {
        posthog.identify(s.user.id, { email_domain: s.user.email.split('@')[1] })
      }
      if (event === 'SIGNED_OUT') {
        posthog.reset()
      }
      setSession(s);
    });

    return () => listener.subscription.unsubscribe();
  }, []);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#0a0612] flex items-center justify-center">
        <p className="text-slate-400 text-sm">Loading…</p>
      </div>
    );
  }

  return (
    <SessionContext.Provider value={session}>
      {children}
    </SessionContext.Provider>
  );
};

// ─── Name capture prompt ──────────────────────────────────────────────────────

const NamePrompt: FC<{ onDone: () => void }> = ({ onDone }) => {
  const [name, setName] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setLoading(true);
    setError(null);
    const { error: err } = await supabase.auth.updateUser({ data: { full_name: name.trim() } });
    setLoading(false);
    if (err) { setError(err.message); return; }
    onDone();
  };

  return (
    <div className="min-h-screen bg-[#0a0612] flex items-center justify-center px-4">
      <div className="w-full max-w-sm rounded-2xl border border-white/10 bg-white/5 p-8 backdrop-blur-sm">
        <h1 className="mb-1 text-xl font-semibold text-slate-100">One quick thing</h1>
        <p className="mb-6 text-sm text-slate-400">What should we call you?</p>
        <form onSubmit={handleSubmit} className="flex flex-col gap-3">
          <input
            type="text"
            required
            autoFocus
            placeholder="Your name"
            value={name}
            onChange={e => setName(e.target.value)}
            className="w-full rounded-lg border border-white/10 bg-white/5 px-4 py-2.5 text-sm text-slate-100 placeholder-slate-500 outline-none focus:border-violet-500 focus:ring-1 focus:ring-violet-500"
          />
          {error && <p className="text-xs text-red-400">{error}</p>}
          <button
            type="submit"
            disabled={loading || !name.trim()}
            className="rounded-lg bg-violet-600 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-violet-500 disabled:opacity-50"
          >
            {loading ? "Saving…" : "Let's go"}
          </button>
        </form>
      </div>
    </div>
  );
};

// ─── Sign-in overlay ──────────────────────────────────────────────────────────

const SignInOverlay: FC = () => {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    const { error: err } = await supabase.auth.signInWithOtp({ email });
    setLoading(false);
    if (err) {
      setError(err.message);
    } else {
      posthog.capture('magic_link_requested', { email_domain: email.split('@')[1] })
      setSent(true);
    }
  };

  return (
    <div className="min-h-screen bg-[#0a0612] flex items-center justify-center px-4">
      <div className="w-full max-w-sm rounded-2xl border border-white/10 bg-white/5 p-8 backdrop-blur-sm">
        <h1 className="mb-1 text-xl font-semibold text-slate-100">Sales Quest</h1>
        <p className="mb-6 text-sm text-slate-400">Sign in to continue</p>

        {sent ? (
          <p className="text-sm text-emerald-400">
            Check your email — a magic link is on its way.
          </p>
        ) : (
          <form onSubmit={handleSubmit} className="flex flex-col gap-3">
            <input
              type="email"
              required
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-lg border border-white/10 bg-white/5 px-4 py-2.5 text-sm text-slate-100 placeholder-slate-500 outline-none focus:border-violet-500 focus:ring-1 focus:ring-violet-500"
            />
            {error && <p className="text-xs text-red-400">{error}</p>}
            <button
              type="submit"
              disabled={loading}
              className="rounded-lg bg-violet-600 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-violet-500 disabled:opacity-50"
            >
              {loading ? "Sending…" : "Send magic link"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
};

// ─── Root ─────────────────────────────────────────────────────────────────────

const AppShell: FC = () => {
  const session = useSession();
  const [nameSet, setNameSet] = useState(false);

  const hasName = Boolean(session?.user?.user_metadata?.full_name);

  // All hooks are above — session null check is safe here (no #310 risk)
  if (!session) return <SignInOverlay />;
  if (!hasName && !nameSet) return <NamePrompt onDone={() => setNameSet(true)} />;

  return (
    <div className="min-h-screen bg-[#0a0612]">
      <SalesQuest />
    </div>
  );
};

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <AppShell />
      </AuthProvider>
    </QueryClientProvider>
  );
}

export default App;
