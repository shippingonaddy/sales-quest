import { QueryClientProvider, useQueryClient } from "@tanstack/react-query";
import { LEDGER_KEY, useLedgerQuery } from "./hooks/useSalesQueries";
import { ApiError, signOut } from "./lib/api-client";
import { queryClient } from "./lib/react-query";
import Home from "./pages/Home";
import { SignIn } from "./pages/SignIn";

function Gate(): JSX.Element {
  const client = useQueryClient();
  const { data, error, refetch, isFetching } = useLedgerQuery();
  const isSignedOut = error instanceof ApiError && error.status === 401;

  const leave = (): void => {
    void signOut().then(() => client.resetQueries({ queryKey: LEDGER_KEY }), () => refetch());
  };

  if (isSignedOut) return <SignIn onDone={() => void refetch()} />;
  if (data) return <Home ledger={data} onSignOut={leave} />;
  if (error) {
    return (
      <main className="gate">
        <div className="stack">
          <p role="alert">Your deals didn’t load. {error.message}</p>
          <button type="button" className="button solid" disabled={isFetching} onClick={() => void refetch()}>Try again</button>
        </div>
      </main>
    );
  }
  return <main className="gate"><p role="status">Loading</p></main>;
}

export default function App(): JSX.Element {
  return <QueryClientProvider client={queryClient}><Gate /></QueryClientProvider>;
}
