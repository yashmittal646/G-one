import { motion } from "motion/react";
import { Bell, CalendarClock, ChevronRight, FileSearch, Pill, Plus, Syringe } from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "react-router";
import type { Appointment, DashboardCard } from "../../api/client";
import { useDashboard, useMarkNotificationRead, useMe, useNotifications } from "../../api/queries";
import { Avatar, Badge, Button, Card, EmptyState, Skeleton } from "../../components/app/ui";
import { dueLabel, firstName, greeting } from "../../lib/format";
import { useOpenAddMember } from "./AppLayout";

const EASE = [0.16, 1, 0.3, 1] as const;

function Stat({ icon, value, label, tone, delay }: { icon: ReactNode; value: number; label: string; tone: string; delay: number }) {
  return (
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay, duration: 0.6, ease: EASE }}>
      <Card className="flex items-center gap-3.5 p-4">
        <span className={`grid h-11 w-11 place-items-center rounded-2xl bg-white/[0.06] ${tone}`}>{icon}</span>
        <div>
          <div className="text-[24px] font-semibold leading-none tabular-nums">{value}</div>
          <div className="mt-1 text-[12.5px] text-white/50">{label}</div>
        </div>
      </Card>
    </motion.div>
  );
}

function PersonCard({ card, index }: { card: DashboardCard; index: number }) {
  const p = card.profile;
  const next = card.upcoming[0];
  const chips = [
    card.doses_pending_today > 0 && <Badge key="d" tone="violet"><Pill size={12} /> {card.doses_pending_today} doses today</Badge>,
    card.vaccines_due > 0 && <Badge key="v" tone="apricot"><Syringe size={12} /> {card.vaccines_due} vaccine{card.vaccines_due > 1 && "s"} due</Badge>,
    card.labs_to_review > 0 && <Badge key="l" tone="teal"><FileSearch size={12} /> {card.labs_to_review} to review</Badge>,
  ].filter(Boolean);
  return (
    <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 + index * 0.07, duration: 0.7, ease: EASE }}>
      <Link to={`/app/p/${p.id}`} className="group block h-full">
        <Card className="relative h-full overflow-hidden p-5 transition-transform duration-300 group-hover:-translate-y-1">
          <div className="absolute -right-10 -top-10 h-32 w-32 rounded-full bg-violet/10 blur-2xl transition-opacity group-hover:opacity-100" />
          <div className="relative flex items-center gap-3.5">
            <Avatar name={p.display_name} emoji={p.avatar} size={52} seed={p.id} />
            <div className="min-w-0 flex-1">
              <div className="truncate text-[17px] font-semibold">{p.display_name}</div>
              <div className="text-[13px] text-white/45">
                {p.age} {p.age === 1 ? "year" : "years"} · {p.role === "self" ? "you" : p.window === "child" ? (p.has_own_login ? "has own login" : "child") : "adult"}
              </div>
            </div>
            <ChevronRight size={18} className="text-white/25 transition-transform group-hover:translate-x-1 group-hover:text-white/60" />
          </div>
          <div className="relative mt-4 flex min-h-[24px] flex-wrap gap-1.5">{chips.length ? chips : <Badge tone="teal">All caught up ✓</Badge>}</div>
          <div className="relative mt-4 border-t hairline pt-3.5 text-[13.5px]">
            {next ? (
              <div className="flex items-center justify-between gap-3">
                <span className="truncate text-white/70">{next.title}</span>
                <span className={next.due_on < new Date().toISOString().slice(0, 10) ? "shrink-0 text-rose" : "shrink-0 text-white/45"}>{dueLabel(next.due_on)}</span>
              </div>
            ) : (
              <span className="text-white/40">Nothing scheduled this month</span>
            )}
          </div>
        </Card>
      </Link>
    </motion.div>
  );
}

function Welcome({ name }: { name: string }) {
  const openAdd = useOpenAddMember();
  return (
    <motion.div initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.8, ease: EASE }}>
      <Card className="relative overflow-hidden p-8 sm:p-10">
        <div className="absolute -right-20 -top-24 h-72 w-72 rounded-full bg-gradient-to-br from-apricot/30 to-violet/20 blur-3xl" />
        <div className="relative max-w-xl">
          <div className="text-4xl">🌱</div>
          <h2 className="mt-4 text-[28px] font-semibold leading-tight tracking-tight">Welcome, {name}. Let's add your family.</h2>
          <p className="mt-3 text-[15.5px] leading-relaxed text-white/60">
            Add a child and Lifelong instantly schedules their vaccines (IAP), check-ups and age-right lessons. You can upload old
            reports and prescriptions any time.
          </p>
          <Button className="mt-7" size="lg" onClick={openAdd} icon={<Plus size={18} />}>Add your first child</Button>
        </div>
      </Card>
    </motion.div>
  );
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
  const upcoming: (Appointment & { who: DashboardCard["profile"] })[] = cards
    .flatMap((c) => c.upcoming.map((a) => ({ ...a, who: c.profile })))
    .sort((a, b) => a.due_on.localeCompare(b.due_on));

  return (
    <div>
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7, ease: EASE }} className="mb-8">
        <p className="text-[14px] text-white/45">{new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" })}</p>
        <h1 className="mt-1 text-[clamp(1.9rem,3.6vw,2.8rem)] font-semibold leading-tight tracking-[-0.03em]">
          {greeting()}, <span className="font-serif font-normal italic text-gradient">{me.data ? firstName(me.data.full_name) : "…"}</span>
        </h1>
      </motion.div>

      {dash.isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2].map((i) => <Skeleton key={i} className="h-44" />)}
        </div>
      ) : dash.isError ? (
        <EmptyState icon="⚠️" title="Couldn't load your family" body={dash.error.message} action={<Button variant="secondary" onClick={() => dash.refetch()}>Try again</Button>} />
      ) : (
        <>
          {children.length === 0 && <Welcome name={me.data ? firstName(me.data.full_name) : ""} />}

          {cards.length > 0 && (
            <>
              <div className={`grid grid-cols-2 gap-3 lg:grid-cols-4 ${children.length === 0 ? "mt-6" : "mt-2"}`}>
                <Stat icon={<CalendarClock size={20} />} tone="text-violet" value={upcoming.filter((a) => a.due_on <= weekAhead).length} label="due this week" delay={0.05} />
                <Stat icon={<Pill size={20} />} tone="text-teal" value={sum("doses_pending_today")} label="doses left today" delay={0.1} />
                <Stat icon={<Syringe size={20} />} tone="text-apricot" value={sum("vaccines_due")} label="vaccines due" delay={0.15} />
                <Stat icon={<FileSearch size={20} />} tone="text-rose" value={sum("labs_to_review")} label="report values to check" delay={0.2} />
              </div>

              <div className="mt-10 flex items-center justify-between">
                <h2 className="text-[19px] font-semibold tracking-tight">Your family</h2>
                <Button variant="ghost" size="sm" onClick={openAdd} icon={<Plus size={15} />}>Add child</Button>
              </div>
              <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {cards.map((c, i) => <PersonCard key={c.profile.id} card={c} index={i} />)}
              </div>
            </>
          )}

          <div className="mt-10 grid gap-6 lg:grid-cols-[1.4fr_1fr]">
            <section>
              <h2 className="mb-4 text-[19px] font-semibold tracking-tight">Coming up</h2>
              {upcoming.length === 0 ? (
                <EmptyState icon="🗓️" title="Nothing in the next 30 days" body="Check-ups and tests will appear here as they come due." />
              ) : (
                <Card className="divide-y divide-white/[0.06]">
                  {upcoming.slice(0, 8).map((a) => (
                    <Link key={a.id} to={`/app/p/${a.who.id}`} className="flex items-center gap-3.5 px-4 py-3.5 transition-colors first:rounded-t-[24px] last:rounded-b-[24px] hover:bg-white/[0.03]">
                      <Avatar name={a.who.display_name} emoji={a.who.avatar} size={36} seed={a.who.id} />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[14.5px]">{a.title}</div>
                        <div className="text-[12.5px] text-white/45">{firstName(a.who.display_name)}{a.notes ? ` · ${a.notes}` : ""}</div>
                      </div>
                      <span className={a.due_on < new Date().toISOString().slice(0, 10) ? "text-[13px] text-rose" : "text-[13px] text-white/50"}>{dueLabel(a.due_on)}</span>
                    </Link>
                  ))}
                </Card>
              )}
            </section>

            <section>
              <h2 className="mb-4 flex items-center gap-2 text-[19px] font-semibold tracking-tight">
                Notifications {!!dash.data?.unread_notifications && <Badge tone="violet">{dash.data.unread_notifications}</Badge>}
              </h2>
              {notes.data?.length ? (
                <div className="space-y-2">
                  {notes.data.slice(0, 6).map((n) => (
                    <Card key={n.id} className="flex items-start gap-3 p-3.5">
                      <Bell size={16} className="mt-0.5 shrink-0 text-violet" />
                      <p className="flex-1 text-[13.5px] leading-snug text-white/75">{n.message}</p>
                      <button onClick={() => markRead.mutate(n.id)} className="shrink-0 text-[12px] text-white/40 hover:text-white">Dismiss</button>
                    </Card>
                  ))}
                </div>
              ) : (
                <EmptyState icon="🔔" title="You're all caught up" body="Reminders for check-ups, vaccines and medicines show up here." />
              )}
            </section>
          </div>
        </>
      )}
    </div>
  );
}
