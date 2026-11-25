import { useAnswerInvite, useInvites } from "../../api/queries7";
import { motion } from "motion/react";
import { ArrowUpRight, BellRing, BookOpen, CalendarCheck2, CalendarDays, Check, PartyPopper, Pill, Plus, Stethoscope, Syringe, X } from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "react-router";
import { toast } from "sonner";
import type { Appointment, DashboardCard, Profile } from "../../api/client";
import { useDashboard, useMarkNotificationRead, useMe, useNotifications } from "../../api/queries";
import { useUpdateAppointment } from "../../api/queries3";
import { AccentCard, CardEmpty, CountUp, DateBlock, relativeHint } from "../../components/app/fancy";
import { Avatar, Button, cx, EmptyState, Skeleton } from "../../components/app/ui";
import { Eyebrow } from "../../components/ui/motion";
import { firstName, isoToday, shortDate } from "../../lib/format";
import { useOpenAddMember } from "./AppLayout";

const EASE = [0.16, 1, 0.3, 1] as const;

function hello() {
  const h = new Date().getHours();
  return h < 5 ? "Good night" : h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : h < 21 ? "Good evening" : "Good night";
}

function Greeting({ name, summary }: { name: string; summary: string }) {
  return (
    <motion.header initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.9, ease: EASE }} className="mb-12 max-w-3xl">
      <Eyebrow>{new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" })}</Eyebrow>
      <h1 className="text-[clamp(2.4rem,5.4vw,4rem)] font-semibold leading-[1.02] tracking-[-0.04em]">
        {hello()}, <span className="font-serif font-normal italic text-gradient">{name || "…"}</span>.
      </h1>
      <p className="mt-5 max-w-xl text-[17px] leading-relaxed text-white/55">{summary}</p>
    </motion.header>
  );
}

/** One hairline-divided strip, like the landing page's stats. Non-zero counts get their meaning colour. */
function StatStrip({ items }: { items: { value: number; label: string; tone: string }[] }) {
  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.2, duration: 0.8 }}
      className="grid grid-cols-2 gap-y-8 lg:grid-cols-4">
      {items.map((s) => (
        <div key={s.label} className="border-l hairline pl-5">
          <CountUp value={s.value} className={cx("text-[40px] font-semibold leading-none tracking-tight", s.value ? s.tone : "text-white/30")} />
          <div className="mt-2 text-[13.5px] text-white/50">{s.label}</div>
        </div>
      ))}
    </motion.div>
  );
}

function Pending({ icon, children, tone }: { icon: ReactNode; children: ReactNode; tone: string }) {
  return (
    <span className={cx("inline-flex items-center gap-1.5 text-[13px]", tone)}>
      {icon}
      <span className="text-white/70">{children}</span>
    </span>
  );
}

function PersonCard({ card, index }: { card: DashboardCard; index: number }) {
  const p = card.profile;
  const next = card.upcoming[0];
  const today = isoToday();
  const n = (k: number, one: string) => `${k} ${one}${k > 1 ? "s" : ""}`;
  const items = [
    card.doses_pending_today > 0 && <Pending key="d" icon={<Pill size={14} />} tone="text-violet">{n(card.doses_pending_today, "dose")} today</Pending>,
    card.vaccines_due > 0 && <Pending key="v" icon={<Syringe size={14} />} tone="text-apricot">{n(card.vaccines_due, "vaccine")} due</Pending>,
    card.labs_to_review > 0 && <Pending key="l" icon={<Stethoscope size={14} />} tone="text-rose">{n(card.labs_to_review, "value")} to check</Pending>,
  ].filter(Boolean);
  return (
    <motion.div initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 + index * 0.07, duration: 0.8, ease: EASE }}>
      <Link to={`/app/p/${p.id}`} className="accent-card group flex h-full flex-col rounded-[24px] p-6 hover:bg-white/[0.05]">
        <div className="flex items-start justify-between">
          <Avatar name={p.display_name} emoji={p.avatar} size={52} />
          <span className="grid h-9 w-9 place-items-center rounded-full border hairline text-white/40 transition-all duration-300 group-hover:border-white/25 group-hover:text-white">
            <ArrowUpRight size={16} className="transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
          </span>
        </div>
        <div className="mt-5 text-[20px] font-semibold tracking-[-0.02em]">{p.display_name}</div>
        <div className="mt-0.5 text-[13.5px] text-white/45">
          {p.age} {p.age === 1 ? "year" : "years"} · {p.role === "self" ? "you" : p.window === "child" ? (p.has_own_login ? "has own login" : "child") : "adult"}
        </div>
        <div className="mt-4 flex min-h-[22px] flex-wrap gap-x-4 gap-y-1.5">
          {items.length ? items : <Pending icon={<Check size={14} />} tone="text-teal">All caught up</Pending>}
        </div>
        <div className="mt-auto pt-5">
          <div className="flex items-center justify-between gap-3 border-t hairline pt-4 text-[13px]">
            {next ? (
              <>
                <span className="truncate text-white/60">{next.title}</span>
                <span className={cx("shrink-0 tabular-nums", next.due_on < today ? "text-rose" : "text-white/45")}>{shortDate(next.due_on)}</span>
              </>
            ) : (
              <span className="text-white/35">Nothing scheduled this month</span>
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
  const tone = a.due_on < today ? "overdue" : a.due_on <= soon ? "soon" : "neutral";
  return (
    <motion.li initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 + index * 0.04, duration: 0.6, ease: EASE }}
      className="flex items-center gap-4 py-3.5">
      <DateBlock
        value={a.due_on}
        tone={tone}
        editable={editable}
        label={`Change date for ${a.title}`}
        onChange={(due_on) => update.mutateAsync({ appointmentId: a.id, body: { due_on } }).then(() => toast.success(`${a.title} moved to ${shortDate(due_on)}`))}
      />
      <Link to={`/app/p/${who.id}/schedule`} className="group min-w-0 flex-1">
        <div className="truncate text-[15px] font-medium transition-colors group-hover:text-white">{a.title}</div>
        <div className="mt-0.5 text-[13px] text-white/45">
          {firstName(who.display_name)} · <span className={cx(tone === "overdue" && "text-rose", tone === "soon" && "text-apricot")}>{relativeHint(a.due_on)}</span>
        </div>
      </Link>
      <Avatar name={who.display_name} emoji={who.avatar} size={30} />
    </motion.li>
  );
}

const NOTE_ICON: Record<string, ReactNode> = {
  appointment: <CalendarDays size={15} />,
  vaccine: <Syringe size={15} />,
  medication: <Pill size={15} />,
  milestone: <PartyPopper size={15} />,
  module: <BookOpen size={15} />,
};

function Panel({ title, meta, index, children }: { title: ReactNode; meta?: ReactNode; index: number; children: ReactNode }) {
  return (
    <AccentCard index={index} className="p-6 sm:p-7">
      <div className="mb-2 flex items-baseline justify-between gap-3">
        <h2 className="text-[19px] font-semibold tracking-[-0.02em]">{title}</h2>
        {meta}
      </div>
      {children}
    </AccentCard>
  );
}

/** Someone asked you to be a guardian: nothing is shared until you accept. */
function Invites() {
  const invites = useInvites();
  const answer = useAnswerInvite();
  const reply = (id: string, accept: boolean, child: string) =>
    answer.mutate({ id, accept }, {
      onSuccess: () => toast.success(accept ? `You're now ${child}'s guardian` : "Invitation declined"),
      onError: (e) => toast.error(e.message),
    });
  return invites.data?.map((i) => (
    <AccentCard key={i.id} className="mb-5 p-6 sm:p-7">
      <div className="flex flex-wrap items-center gap-5">
        <div className="min-w-0 flex-1 basis-72">
          <h2 className="text-[19px] font-semibold tracking-[-0.02em]">{i.invited_by} invited you to be {i.child}'s guardian ({i.relation})</h2>
          <p className="mt-1.5 text-[14px] leading-relaxed text-white/55">You'll be able to see and change {i.child}'s health records. Accept only if you know them, and you're the child's parent, guardian or carer. By accepting you agree to this data being kept in Lifelong.</p>
        </div>
        <div className="flex gap-2">
          <Button variant="ghost" disabled={answer.isPending} onClick={() => reply(i.id, false, i.child)}>Decline</Button>
          <Button loading={answer.isPending} onClick={() => reply(i.id, true, i.child)}>Accept</Button>
        </div>
      </div>
    </AccentCard>
  ));
}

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
  const summary =
    cards.length === 0
      ? "Let's set up your family."
      : attention === 0
        ? "Everyone is on track. Nothing needs your attention right now."
        : `${attention} thing${attention > 1 ? "s" : ""} need${attention > 1 ? "" : "s"} your attention this week. Everything else is taken care of.`;

  return (
    <div>
      <Greeting name={me.data ? firstName(me.data.full_name) : ""} summary={dash.isLoading ? " " : summary} />

      <Invites />
      {dash.isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-56 rounded-[24px]" />)}</div>
      ) : dash.isError ? (
        <EmptyState icon={<BellRing size={22} />} title="Couldn't load your family" body={dash.error.message} action={<Button variant="secondary" onClick={() => dash.refetch()}>Try again</Button>} />
      ) : (
        <>
          {children.length === 0 && (
            <AccentCard className="mb-12 p-7 sm:p-9">
              <div className="flex flex-wrap items-center gap-6">
                <div className="min-w-0 flex-1">
                  <h2 className="text-[clamp(1.5rem,3vw,2rem)] font-semibold tracking-[-0.03em]">
                    Add your <span className="font-serif font-normal italic text-gradient">first child</span>
                  </h2>
                  <p className="mt-2 max-w-xl text-[15px] leading-relaxed text-white/55">Their IAP vaccines, check-ups and age-right lessons are set up instantly. Old reports can be uploaded any time.</p>
                </div>
                <Button size="lg" onClick={openAdd} icon={<Plus size={18} />}>Add a child</Button>
              </div>
            </AccentCard>
          )}

          <StatStrip
            items={[
              { value: dueThisWeek, label: "due this week", tone: "text-apricot" },
              { value: sum("doses_pending_today"), label: "doses left today", tone: "text-violet" },
              { value: sum("vaccines_due"), label: "vaccines due", tone: "text-apricot" },
              { value: sum("labs_to_review"), label: "report values to check", tone: "text-rose" },
            ]}
          />

          <div className="mt-16 flex items-end justify-between gap-4">
            <div>
              <div className="label">Family</div>
              <h2 className="mt-2 text-[clamp(1.6rem,3vw,2.2rem)] font-semibold tracking-[-0.035em]">
                The people you <span className="font-serif font-normal italic">look after</span>
              </h2>
            </div>
            <Button variant="secondary" size="sm" className="shrink-0 whitespace-nowrap" onClick={openAdd} icon={<Plus size={15} />}>Add child</Button>
          </div>
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {cards.map((c, i) => <PersonCard key={c.profile.id} card={c} index={i} />)}
          </div>

          <div className="mt-16 grid gap-5 lg:grid-cols-[1.45fr_1fr]">
            <Panel index={4} title="Coming up" meta={<span className="text-[12.5px] text-white/35">Tap a date to change it</span>}>
              {upcoming.length === 0 ? (
                <CardEmpty icon={<CalendarCheck2 size={18} />} text="Nothing in the next 30 days. Check-ups and tests appear here as they come due." />
              ) : (
                <ul className="divide-y divide-white/[0.06]">
                  {upcoming.slice(0, 8).map(({ a, who }, i) => <UpcomingRow key={a.id} a={a} who={who} index={i} />)}
                </ul>
              )}
            </Panel>

            <Panel
              index={5}
              title="Notifications"
              meta={!!dash.data?.unread_notifications && <span className="text-[12.5px] tabular-nums text-white/45">{dash.data.unread_notifications} unread</span>}
            >
              {notes.data?.length ? (
                <ul className="divide-y divide-white/[0.06]">
                  {notes.data.slice(0, 6).map((n, i) => (
                    <motion.li key={n.id} layout initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04 }}
                      className="group flex items-start gap-3.5 py-3.5">
                      <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-full border hairline text-white/55">{NOTE_ICON[n.kind] ?? <BellRing size={15} />}</span>
                      <p className="flex-1 pt-1 text-[14px] leading-snug text-white/75">{n.message}</p>
                      <button aria-label="Dismiss" onClick={() => markRead.mutate(n.id)} className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-white/30 transition-colors hover:bg-white/10 hover:text-white">
                        <X size={14} />
                      </button>
                    </motion.li>
                  ))}
                </ul>
              ) : (
                <CardEmpty icon={<BellRing size={18} />} text="You're all caught up. Reminders for check-ups, vaccines and medicines show up here." />
              )}
            </Panel>
          </div>
        </>
      )}
    </div>
  );
}
