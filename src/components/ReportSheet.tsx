import { Sheet } from "./Sheet";

interface ReportSheetProps { text: string; onClose: () => void; onCopy: (text: string) => void; }

export function ReportSheet({ text, onClose, onCopy }: ReportSheetProps): JSX.Element {
  return (
    <Sheet title="Short pay report" onClose={onClose}>
      <div className="stack">
        <pre className="report">{text}</pre>
        <div className="sheet-foot no-print">
          <button type="button" className="button" onClick={() => window.print()}>Print</button>
          <button type="button" className="button solid" onClick={() => onCopy(text)}>Copy report</button>
        </div>
      </div>
    </Sheet>
  );
}
