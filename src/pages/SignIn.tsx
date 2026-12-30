import { useState, type FormEvent } from "react";
import { Field, FormError } from "../components/Fields";
import { Background } from "../components/Background";
import { Wordmark } from "../components/Wordmark";
import { signIn } from "../lib/api-client";
import { DEFAULT_THEME, getTheme } from "../lib/theme";

export function SignIn({ onDone }: { onDone: () => void }): JSX.Element {
  const [passcode, setPasscode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSending, setIsSending] = useState(false);

  const submit = async (event: FormEvent): Promise<void> => {
    event.preventDefault();
    setIsSending(true);
    setError(null);
    try {
      await signIn(passcode);
      onDone();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Try again.");
      setPasscode("");
    } finally {
      setIsSending(false);
    }
  };

  return (
    <main className="gate">
      <Background theme={getTheme(DEFAULT_THEME)} />
      <form className="panel card stack" data-tone="link" onSubmit={(event) => void submit(event)}>
        <Wordmark />
        <Field label="Passcode" type="password" autoComplete="current-password" required autoFocus value={passcode} onChange={setPasscode} />
        {error && <FormError>{error}</FormError>}
        <button type="submit" className="button solid wide" disabled={isSending}>Open</button>
      </form>
    </main>
  );
}
