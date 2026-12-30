export function Wordmark(): JSX.Element {
  return (
    <h1 className="wordmark">
      <svg viewBox="0 0 32 32" width="30" height="30" aria-hidden="true">
        <rect width="32" height="32" rx="9" fill="var(--accent)" />
        <g fill="none" stroke="var(--onAccent)" strokeWidth="2"><circle cx="16" cy="16" r="8.5" /><circle cx="16" cy="16" r="4.5" /></g>
        <circle cx="16" cy="16" r="1.6" fill="var(--onAccent)" />
      </svg>
      Sales Quest
    </h1>
  );
}
