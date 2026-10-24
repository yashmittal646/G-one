import { motion } from "motion/react";
import { Bell, CalendarClock, ChevronRight, FileSearch, Pill, Plus, Syringe, X } from "lucide-react";
import type { CSSProperties, ReactNode } from "react";
import { Link } from "react-router";
import { toast } from "sonner";
import type { Appointment, DashboardCard, Profile } from "../../api/client";
import { useDashboard, useMarkNotificationRead, useMe, useNotifications } from "../../api/queries";
import { useUpdateAppointment } from "../../api/queries3";
import { AccentCard, CardEmpty, CountUp, DateChip, IconTile, relativeHint } from "../../components/app/fancy";
import { Avatar, Button, cx, EmptyState, Skeleton } from "../../components/app/ui";
import { firstName, isoToday, shortDate } from "../../lib/format";
import { type Accent, ACCENTS, personAccent } from "../../lib/theme";
import { useOpenAddMember } from "./AppLayout";

const EASE = [0.16, 1, 0.3, 1] as const;

function timeOfDay() {
  const h = new Date().getHours();
  if (h < 5) return { hello: "Good night", scene: "🌙", sky: "from-indigo-600/40 via-violet-700/25 to-transparent" };
  if (h < 12) return { hello: "Good morning", scene: "🌤️", sky: "from-amber-400/35 via-rose-500/20 to-transparent" };
  if (h < 17) return { hello: "Good afternoon", scene: "☀️", sky: "from-sky-400/35 via-cyan-500/15 to-transparent" };
  if (h < 20) return { hello: "Good evening", scene: "🌇", sky: "from-orange-500/35 via-fuchsia-600/20 to-transparent" };
  return { hello: "Good night", scene: "🌙", sky: "from-indigo-600/40 via-violet-700/25 to-transparent" };
}

function Greeting({ name, summary }: { name: string; summary: string }) {
  const t = timeOfDay();
  return (
    <motion.section
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.8, ease: EASE }}
      className="accent-card relative mb-6 overflow-hidden rounded-[32px] p-7 sm:p-9"
      style={{ "--accent-from": "#a78bfa", "--accent-to": "#5eead4" } as CSSProperties}
    >
      <div aria-hidden className={cx("pointer-events-none absolute inset-0 bg-gradient-to-br", t.sky)} />
      <motion.div
        aria-hidden
        className="pointer-events-none absolute -right-3 -top-4 text-[76px] leading-none opacity-80 sm:right-10 sm:-top-6 sm:text-[160px] sm:opacity-100"
        animate={{ y: [0, -12, 0], rotate: [0, 4, 0] }}
        transition={{ duration: 7, repeat: Infinity, ease: "easeInOut" }}
        style={{ filter: "drop-shadow(0 0 40px rgba(255,220,150,0.35))" }}
      >
        {t.scene}
      </motion.div>
      <div className="relative max-w-2xl">
        <p className="text-[13.5px] font-medium text-white/60">{new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" })}</p>
        <h1 className="mt-1 text-[clamp(2rem,4.6vw,3.3rem)] font-bold leading-[1.05] tracking-[-0.035em]">
          {t.hello}, <span className="font-serif font-normal italic text-gradient">{name || "…"}</span>
        </h1>
        <p className="mt-3 text-[15.5px] text-white/70">{summary}</p>
      </div>
    </motion.section>
  );
}

function Stat({ icon, value, label, accent, index }: { icon: ReactNode; value: number; label: string; accent: Accent; index: number }) {
  return (
    <AccentCard accent={accent} index={index} className="p-4 sm:p-5">
      <div className="flex items-center gap-3.5">
        <IconTile accent={accent} size={46}>{icon}</IconTile>
        <div>
          <CountUp value={value} className="text-[28px] font-bold leading-none" />
          <div className="mt-1 text-[12.5px] text-white/55">{label}</div>
        </div>
      </div>
    </AccentCard>
  );
}

function PersonCard({ card, index }: { card: DashboardCard; index: number }) {
  const p = card.profile;
  const a = ACCENTS[personAccent(p.id)];
  const next = card.upcoming[0];
  const today = isoToday();
  const chips = [
    card.doses_pending_today > 0 && ["💊", `${card.doses_pending_today} dose${card.doses_pending_today > 1 ? "s" : ""} today`, "bg-violet-500/20 text-violet-200"],
    card.vaccines_due > 0 && ["💉", `${card.vaccines_due} vaccine${card.vaccines_due > 1 ? "s" : ""} due`, "bg-amber-400/20 text-amber-200"],
    card.labs_to_review > 0 && ["🧪", `${card.labs_to_review} to review`, "bg-teal-400/20 text-teal-200"],
  ].filter(Boolean) as string[][];
  return (
    <motion.div initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 + index * 0.07, duration: 0.7, ease: EASE }} whileHover={{ y: -5 }}>
      <Link to={`/app/p/${p.id}`} className="accent-card group block h-full overflow-hidden rounded-[26px]" style={{ "--accent-from": a.from, "--accent-to": a.to } as CSSProperties}>
        {/* colour band */}
        <div className={cx("relative h-20 bg-gradient-to-br opacity-90", a.tile)}>
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_20%_20%,rgba(255,255,255,0.35),transparent_45%)]" />
          <div className="absolute right-4 top-2 text-[54px] leading-none opacity-30 transition-transform duration-500 group-hover:rotate-12 group-hover:scale-110">{p.avatar ?? ""}</div>
        </div>
        <div className="relative px-5 pb-5">
          <div className="-mt-9 flex items-end justify-between">
            <Avatar name={p.display_name} emoji={p.avatar} size={64} seed={p.id} glow />
            <span className="mb-1 flex items-center gap-0.5 text-[12.5px] text-white/45 transition-colors group-hover:text-white">
              Open <ChevronRight size={14} className="transition-transform group-hover:translate-x-1" />
            </span>
          </div>
          <div className="mt-3 text-[19px] font-bold tracking-tight">{p.display_name}</div>
          <div className="text-[13px] text-white/50">
            {p.age} {p.age === 1 ? "year" : "years"} · {p.role === "self" ? "you" : p.window === "child" ? (p.has_own_login ? "has own login" : "child") : "adult"}
          </div>
          <div className="mt-3.5 flex min-h-[26px] flex-wrap gap-1.5">
            {chips.length ? (
              chips.map(([e, t, c]) => <span key={t} className={cx("rounded-full px-2.5 py-0.5 text-[12px] font-medium", c)}>{e} {t}</span>)
            ) : (
              <span className="rounded-full bg-teal-400/15 px-2.5 py-0.5 text-[12px] font-medium text-teal-200">✓ All caught up</span>
            )}
          </div>
          <div className="mt-4 border-t border-white/[0.08] pt-3.5">
            {next ? (
              <div className="flex items-center justify-between gap-3">
                <span className="truncate text-[13.5px] text-white/75">{next.title}</span>
                <DateChip value={next.due_on} tone={next.due_on < today ? "overdue" : "neutral"} editable={false} />
              </div>
            ) : (
              <span className="text-[13px] text-white/40">Nothing scheduled this month</span>
            )}
          </div>
        </div>
      </Link>
    </motion.div>
  );
}

function UpcomingRow({ a, who, index }: { a: Appointment; who: Profile; index: number }) {
  const update = useUpdateAppointment(who.id);
  const today = isoToday();
  const soon = new Date(Date.now() + 7 * 864e5).toISOString().slice(0, 10);
  const editable = who.role === "guardian" || (who.role === "self" && who.window === "adult");
  return (
    <motion.li initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.1 + index * 0.04, ease: EASE }}
      className="flex flex-wrap items-center gap-3 rounded-2xl px-3 py-3 transition-colors hover:bg-white/[0.04]">
      <Link to={`/app/p/${who.id}/schedule`} className="flex min-w-0 flex-1 items-center gap-3">
        <Avatar name={who.display_name} emoji={who.avatar} size={38} seed={who.id} />
        <div className="min-w-0">
          <div className="truncate text-[14.5px] font-medium">{a.title}</div>
          <div className="text-[12.5px] text-white/45">{firstName(who.display_name)} · {relativeHint(a.due_on)}</div>
        </div>
      </Link>
      <DateChip
        value={a.due_on}
        tone={a.due_on < today ? "overdue" : a.due_on <= soon ? "soon" : "neutral"}
        editable={editable}
        label={`Change date for ${a.title}`}
        onChange={(due_on) => update.mutateAsync({ appointmentId: a.id, body: { due_on } }).then(() => toast.success(`${a.title} moved to ${shortDate(due_on)}`))}
      />
    </motion.li>
  );
}

const NOTE_STYLE: Record<string, [string, string]> = {
  appointment: ["🩺", "from-sky-400/20"],
  vaccine: ["💉", "from-amber-400/20"],
  medication: ["💊", "from-violet-500/20"],
  milestone: ["🎉", "from-fuchsia-500/20"],
  module: ["📚", "from-teal-400/20"],
};

export default function HomePage() {
  const me = useMe();
  const dash = useDashboard();
  const notes = useNotifications();
  const markRead = useMarkNotificationRead();
  const openAdd = useOpenAddMember();

  const cards = dash.data?.profiles ?? [];
  const children = cards.filter((c) => c.profile.role !== "self");
  const sum = (k: "doses_pending_today" | "vaccines_due" | "labs_to_review") => cards.reduce((a, c) => a + c[k], 0);
  const weekAhead = new Date(Date.now() + 7 * 864e5).toISOString().slice(0, 10);
  const upcoming = cards.flatMap((c) => c.upcoming.map((a) => ({ a, who: c.profile }))).sort((x, y) => x.a.due_on.localeCompare(y.a.due_on));
  const dueThisWeek = upcoming.filter((u) => u.a.due_on <= weekAhead).length;
  const attention = dueThisWeek + sum("vaccines_due") + sum("labs_to_review");
  const summary = cards.length === 0 ? "Let's set up your family." : attention === 0 ? "Everyone's on track. Nothing needs your attention right now ✨" : `${attention} thing${attention > 1 ? "s" : ""} need${attention > 1 ? "" : "s"} your attention this week.`;

  return (
    <div>
      <Greeting name={me.data ? firstName(me.data.full_name) : ""} summary={dash.isLoading ? "" : summary} />

      {dash.isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-56 rounded-[26px]" />)}</div>
      ) : dash.isError ? (
        <EmptyState icon="⚠️" title="Couldn't load your family" body={dash.error.message} action={<Button variant="secondary" onClick={() => dash.refetch()}>Try again</Button>} />
      ) : (
        <>
          {children.length === 0 && (
            <AccentCard accent="apricot" className="mb-6 p-7 sm:p-9">
              <div className="flex flex-wrap items-center gap-6">
                <motion.div className="text-6xl" animate={{ rotate: [0, -8, 8, 0] }} transition={{ duration: 4, repeat: Infinity }}>🌱</motion.div>
                <div className="min-w-0 flex-1">
                  <h2 className="text-[24px] font-bold tracking-tight">Add your first child</h2>
                  <p className="mt-1.5 max-w-xl text-[15px] text-white/65">Their IAP vaccines, check-ups and age-right lessons are set up instantly. Old reports can be uploaded any time.</p>
                </div>
                <Button size="lg" onClick={openAdd} icon={<Plus size={18} />}>Add a child</Button>
              </div>
            </AccentCard>
          )}

          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat icon={<CalendarClock size={22} />} accent="sky" value={dueThisWeek} label="due this week" index={0} />
            <Stat icon={<Pill size={22} />} accent="violet" value={sum("doses_pending_today")} label="doses left today" index={1} />
            <Stat icon={<Syringe size={22} />} accent="apricot" value={sum("vaccines_due")} label="vaccines due" index={2} />
            <Stat icon={<FileSearch size={22} />} accent="teal" value={sum("labs_to_review")} label="report values to check" index={3} />
          </div>

          <div className="mt-10 flex items-center justify-between">
            <h2 className="text-[21px] font-bold tracking-tight">Your family</h2>
            <Button variant="ghost" size="sm" onClick={openAdd} icon={<Plus size={15} />}>Add child</Button>
          </div>
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {cards.map((c, i) => <PersonCard key={c.profile.id} card={c} index={i} />)}
          </div>

          <div className="mt-10 grid gap-5 lg:grid-cols-[1.45fr_1fr]">
            <AccentCard accent="sky" index={4} className="p-5 sm:p-6">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="flex items-center gap-3 text-[17px] font-semibold"><IconTile accent="sky" size={38}><CalendarClock size={18} /></IconTile> Coming up</h2>
                <span className="text-[12px] text-white/40">Tap a date to change it</span>
              </div>
              {upcoming.length === 0 ? (
                <CardEmpty emoji="🗓️" text="Nothing in the next 30 days. Check-ups and tests appear here as they come due." />
              ) : (
                <ul className="-mx-1 divide-y divide-white/[0.05]">
                  {upcoming.slice(0, 8).map(({ a, who }, i) => <UpcomingRow key={a.id} a={a} who={who} index={i} />)}
                </ul>
              )}
            </AccentCard>

            <AccentCard accent="rose" index={5} className="p-5 sm:p-6">
              <h2 className="mb-4 flex items-center gap-3 text-[17px] font-semibold">
                <IconTile accent="rose" size={38}><Bell size={18} /></IconTile> Notifications
                {!!dash.data?.unread_notifications && <span className="rounded-full bg-rose-500 px-2 py-0.5 text-[12px] font-bold text-white">{dash.data.unread_notifications}</span>}
              </h2>
              {notes.data?.length ? (
                <ul className="space-y-2">
                  {notes.data.slice(0, 6).map((n, i) => {
                    const [emoji, grad] = NOTE_STYLE[n.kind] ?? ["🔔", "from-white/10"];
                    return (
                      <motion.li key={n.id} layout initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04 }}
                        className={cx("flex items-start gap-3 rounded-2xl bg-gradient-to-r to-transparent p-3", grad)}>
                        <span className="text-lg">{emoji}</span>
                        <p className="flex-1 text-[13.5px] leading-snug text-white/80">{n.message}</p>
                        <button aria-label="Dismiss" onClick={() => markRead.mutate(n.id)} className="grid h-7 w-7 shrink-0 place-items-center rounded-full text-white/40 hover:bg-white/10 hover:text-white">
                          <X size={14} />
                        </button>
                      </motion.li>
                    );
                  })}
                </ul>
              ) : (
                <CardEmpty emoji="🔔" text="You're all caught up. Reminders for check-ups, vaccines and medicines show up here." />
              )}
            </AccentCard>
          </div>
        </>
      )}
    </div>
  );
}
