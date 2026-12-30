import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { Deal, PayPlan } from "../types";
import { formatMonth, formatRecentDay } from "../lib/date";
import { DealRow } from "./DealRow";

interface DealLogProps { deals: Deal[]; plans: PayPlan[]; today: string; onOpen: (deal: Deal) => void; }

function groupByDay(deals: Deal[]): [string, Deal[]][] {
  const sorted = [...deals].sort((a, b) => b.date.localeCompare(a.date) || b.loggedAt.localeCompare(a.loggedAt));
  return [...new Set(sorted.map((deal) => deal.date))].map((day) => [day, sorted.filter((deal) => deal.date === day)]);
}

function MonthPicker({ months, month, today, onPick }: { months: string[]; month: string; today: string; onPick: (month: string) => void }): JSX.Element {
  const index = months.indexOf(month);
  const [newer, older] = [months[index - 1], months[index + 1]];
  return (
    <div className="log-head">
      <h2 aria-live="polite">{formatMonth(month, today)}</h2>
      {months.length > 1 && (
        <div className="log-nav">
          <button type="button" className="icon-button" aria-label="Earlier month" disabled={!older} onClick={() => older && onPick(older)}><ChevronLeft size={20} /></button>
          <button type="button" className="icon-button" aria-label="Later month" disabled={!newer} onClick={() => newer && onPick(newer)}><ChevronRight size={20} /></button>
        </div>
      )}
    </div>
  );
}

export function DealLog({ deals, plans, today, onOpen }: DealLogProps): JSX.Element {
  const thisMonth = today.slice(0, 7);
  const [picked, setPicked] = useState(thisMonth);
  const working = useMemo(() => groupByDay(deals.filter((deal) => deal.stage === "working")).flatMap(([, list]) => list), [deals]);
  const closed = useMemo(() => deals.filter((deal) => deal.stage !== "working"), [deals]);
  const months = useMemo(() => [...new Set([thisMonth, ...closed.map((deal) => deal.date.slice(0, 7))])].sort().reverse(), [closed, thisMonth]);
  const month = months.includes(picked) ? picked : thisMonth;
  const days = useMemo(() => groupByDay(closed.filter((deal) => deal.date.startsWith(month))), [closed, month]);
  const row = (deal: Deal): JSX.Element => <DealRow key={deal.id} deal={deal} plans={plans} today={today} onOpen={onOpen} />;

  return (
    <section className="log" aria-label="Your sales">
      <MonthPicker months={months} month={month} today={today} onPick={setPicked} />
      {working.length > 0 && <div><h3 className="day">Still working</h3><ul className="deals">{working.map(row)}</ul></div>}
      {days.map(([day, list]) => <div key={day}><h3 className="day">{formatRecentDay(day, today)}</h3><ul className="deals">{list.map(row)}</ul></div>)}
      {days.length === 0 && (
        <p className="empty">{closed.length === 0 ? "Log your first sale to earn 100 XP and your first badge." : "No sales here yet. The next one starts the month."}</p>
      )}
    </section>
  );
}
