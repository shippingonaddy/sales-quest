import { useId, type InputHTMLAttributes, type ReactNode } from "react";

/** Reads "$1,234.50" as 1234.5. Blank is 0. Anything else is NaN. */
export function parseMoney(text: string): number {
  const clean = text.replace(/[$,\s]/g, "");
  if (clean === "") return 0;
  return /^-?\d*\.?\d{0,2}$/.test(clean) && /\d/.test(clean) ? Number(clean) : Number.NaN;
}
export const moneyText = (value: number): string => (value === 0 ? "" : String(value));

interface FieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "onChange" | "value"> {
  label: string;
  value: string;
  onChange: (value: string) => void;
  hint?: string;
  sign?: "$" | "%";
}

export function Field({ label, value, onChange, hint, sign, ...rest }: FieldProps): JSX.Element {
  const id = useId();
  const input = (
    <input id={id} className="input" value={value} onChange={(e) => onChange(e.target.value)}
      aria-describedby={hint ? `${id}-hint` : undefined} autoComplete="off"
      inputMode={sign && rest.type === undefined ? "decimal" : undefined} {...rest} />
  );
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {sign ? <div className="with-sign" data-sign={sign}><span aria-hidden="true">{sign}</span>{input}</div> : input}
      {hint && <p id={`${id}-hint`} className="hint">{hint}</p>}
    </div>
  );
}

interface ChoicesProps<T extends string> {
  legend: string;
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  tall?: boolean;
  hideLegend?: boolean;
}

export function Choices<T extends string>({ legend, options, value, onChange, tall, hideLegend }: ChoicesProps<T>): JSX.Element {
  const name = useId();
  return (
    <fieldset className="field">
      <legend className={hideLegend ? "visually-hidden" : "legend"}>{legend}</legend>
      <div className={tall ? "choices tall" : "choices"}>
        {options.map((option) => (
          <label key={option.value} className="choice">
            <input type="radio" name={name} checked={value === option.value} onChange={() => onChange(option.value)} />
            <span>{option.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function FormError({ children }: { children: ReactNode }): JSX.Element {
  return <p role="alert" className="alert">{children}</p>;
}
