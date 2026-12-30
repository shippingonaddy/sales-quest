import { Flame } from "lucide-react";
import { formatDay, weekday } from "../lib/date";
import { formatMoney } from "../lib/format";
import { isRestDay, type DayMark, type Progress, type Stats, type WeekDay } from "../lib/progress";
import { CountUp } from "./CountUp";

const LONG_FIGURE = 7;
const LETTERS = ["S", "M", "T", "W", "T", "F", "S"];
const MONTH_GOAL = 10;
const MARKS: Record<DayMark, string> = { sold: "sold", rest: "rest day", today: "today", open: "no sale", ahead: "coming up" };

function Panel({ tone, label, value, format, hero }: {
  tone: string; label: string; value: number; format?: (value: number) => string; hero?: boolean;
}): JSX.Element {
  const isLong = (format ?? String)(value).length > LONG_FIGURE;
  return (
    <div className={hero ? "panel stat hero" : "panel stat"} data-tone={tone}>
      <dt>{label}</dt>
      <dd className="figure" data-long={isLong}><CountUp value={value} format={format} /></dd>
    </div>
  );
}

function streakNote({ streak }: Progress, today: string): string {
  if (streak.soldToday) return "Today is locked in";
  if (streak.current === 0) return "Sell today to start one";
  return isRestDay(today) ? "Rest day, streak is safe" : `Sell today to make it ${streak.current + 1}`;
}

function Week({ week, today }: { week: WeekDay[]; today: string }): JSX.Element {
  return (
    <ol className="week">
      {week.map(({ day, mark }) => (
        <li key={day} data-mark={mark}>
          <span aria-hidden="true">{LETTERS[weekday(day)]}</span>
          <span className="visually-hidden">{formatDay(day, today)}: {MARKS[mark]}</span>
        </li>
      ))}
    </ol>
  );
}

/** Ten marks, one for each sale toward the Ten in a Month badge. */
function MonthPanel({ sales }: { sales: number }): JSX.Element {
  const left = MONTH_GOAL - sales;
  return (
    <div className="panel stat" data-tone="sales">
      <dt>Sales this month</dt>
      <dd className="figure"><CountUp value={sales} /></dd>
      <dd aria-hidden="true"><ol className="pips">{Array.from({ length: MONTH_GOAL }, (_, index) => <li key={index} data-on={index < sales} />)}</ol></dd>
      <dd className="note">{left > 0 ? `${left} more for Ten in a Month` : "Ten in a Month done"}</dd>
    </div>
  );
}

/** The only numbers on the home screen. */
export function StatPanels({ stats, progress, today }: { stats: Stats; progress: Progress; today: string }): JSX.Element {
  const { current } = progress.streak;
  return (
    <dl className="stats">
      <Panel hero tone="pay" label="Commission this month" value={stats.payMonth} format={formatMoney} />
      <MonthPanel sales={stats.salesMonth} />
      <div className="panel stat streak" data-tone="streak" data-lit={current > 0}>
        <dt>Streak <Flame size={18} aria-hidden="true" /></dt>
        <dd className="figure"><CountUp value={current} /><span className="unit"> {current === 1 ? "day" : "days"}</span></dd>
        <dd><Week week={progress.week} today={today} /></dd>
        <dd className="note">{streakNote(progress, today)}</dd>
      </div>
      <Panel tone="payAll" label="Commission all time" value={stats.payAll} format={formatMoney} />
      <Panel tone="salesAll" label="Sales all time" value={stats.salesAll} />
    </dl>
  );
}
