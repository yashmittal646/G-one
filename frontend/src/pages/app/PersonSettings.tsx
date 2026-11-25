import { format, parseISO } from "date-fns";
import { AnimatePresence, motion } from "motion/react";
import {
  Copy,
  Download,
  Eye,
  EyeOff,
  HeartPulse,
  KeyRound,
  Link2,
  Lock,
  Mic,
  Phone,
  Plus,
  Printer,
  QrCode,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import QRCode from "qrcode";
import { type ReactNode, useEffect, useState } from "react";
import { useNavigate } from "react-router";
import { toast } from "sonner";
import { ApiError, type Profile, type Schemas } from "../../api/client";
import { useMe, useUpdateProfile } from "../../api/queries";
import {
  downloadExport,
  useAccessLog,
  useAddGuardian,
  useCreateEmergencyLink,
  useDeleteProfile,
  useEmergencyCard,
  useEmergencyLink,
  useGuardians,
  useRemoveGuardian,
  useRevokeEmergencyLink,
  useRevokeShare,
  useShare,
  useShares,
} from "../../api/queries6";
import { useSetPreferences } from "../../api/queries5";
import { AccentCard, CardEmpty, SectionTitle } from "../../components/app/fancy";
import { Badge, Button, cx, EmptyState, Field, Input, Modal, Select, Skeleton } from "../../components/app/ui";
import { firstName } from "../../lib/format";
import { canEdit, usePerson } from "./Person";
import { ask } from "../../components/app/ask";

const errorText = (e: unknown) => (e instanceof ApiError ? e.message : String(e));

export default function PersonSettingsPage() {
  const p = usePerson();
  if (p.role === "grantee")
    return <EmptyState icon={<Lock size={22} />} title="Shared with you" body={`You can view ${firstName(p.display_name)}'s records. Only they can change who has access.`} />;

  const child = p.window === "child";
  let i = 0;
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <EmergencySection p={p} index={i++} />
      {child ? <GuardiansSection p={p} index={i++} /> : <SharingSection p={p} index={i++} />}
      {child ? <ChildPrivacySection p={p} index={i++} /> : <AccessLogSection p={p} index={i++} />}
      <DataSection p={p} index={i++} />
    </div>
  );
}

function Row({ children, className }: { children: ReactNode; className?: string }) {
  return <li className={cx("flex items-center gap-3 py-3", className)}>{children}</li>;
}

// ---------------------------------------------------------------- emergency card

function EmergencySection({ p, index }: { p: Profile; index: number }) {
  const card = useEmergencyCard(p.id);
  const writable = canEdit(p);
  const link = useEmergencyLink(p.id, writable);
  const create = useCreateEmergencyLink(p.id);
  const revoke = useRevokeEmergencyLink(p.id);
  const [contacts, setContacts] = useState(false);
  const [qr, setQr] = useState<string | null>(null);
  const url = link.data?.path ? `${window.location.origin}${link.data.path}` : null;

  useEffect(() => {
    if (!url) return setQr(null);
    QRCode.toDataURL(url, { margin: 1, width: 360, color: { dark: "#06060c", light: "#ffffff" } }).then(setQr);
  }, [url]);

  const c = card.data;
  return (
    <AccentCard index={index} className="p-6 sm:p-7 lg:col-span-2">
      <SectionTitle icon={<HeartPulse size={16} />} title="Emergency card"
        action={writable && <Button size="sm" variant="secondary" icon={<Phone size={14} />} onClick={() => setContacts(true)}>Emergency contacts</Button>} />
      <p className="-mt-1 mb-5 max-w-2xl text-[14px] leading-relaxed text-white/50">
        What a doctor or paramedic needs in the first minute. Turn on the QR code and anyone who scans it can see this card, with no login. Put it on the fridge, in a wallet or a school bag.
      </p>
      {card.isLoading || !c ? (
        <Skeleton className="h-40" />
      ) : (
        <div className="grid gap-6 md:grid-cols-[1fr_auto]">
          <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
            <Fact label="Name">{c.name} · {c.age} {c.age === 1 ? "year" : "years"} · {c.sex}</Fact>
            <Fact label="Blood group">{c.blood_group ?? <span className="text-white/35">Not recorded</span>}</Fact>
            <Fact label="Allergies" tone={c.allergies.length ? "text-apricot" : undefined}>{c.allergies.join(", ") || <span className="text-white/35">None recorded</span>}</Fact>
            <Fact label="Conditions">{c.conditions.join(", ") || <span className="text-white/35">None recorded</span>}</Fact>
            <Fact label="Current medicines">{c.current_medications.join(", ") || <span className="text-white/35">None</span>}</Fact>
            <Fact label="Doctors">{c.doctors.join("; ") || <span className="text-white/35">None added</span>}</Fact>
            <div className="sm:col-span-2">
              <Fact label="Emergency contacts">
                {c.emergency_contacts.length
                  ? c.emergency_contacts.map((x) => `${x.name}${x.relation ? ` (${x.relation})` : ""} ${x.phone}`).join(" · ")
                  : <span className="text-rose">None yet. Add at least one.</span>}
              </Fact>
            </div>
          </dl>
          {writable && (
            <div className="flex flex-col items-center gap-3 md:w-56">
              {link.isLoading ? (
                <Skeleton className="h-56 w-56" />
              ) : url && qr ? (
                <>
                  <img src={qr} alt={`QR code for ${firstName(p.display_name)}'s emergency card`} className="h-48 w-48 rounded-2xl bg-white p-2" />
                  <div className="flex flex-wrap justify-center gap-1.5">
                    <Button size="sm" variant="secondary" icon={<Printer size={14} />} onClick={() => window.open(`${link.data!.path}?print=1`, "_blank")}>Print</Button>
                    <Button size="sm" variant="ghost" icon={<Copy size={14} />} onClick={() => navigator.clipboard.writeText(url).then(() => toast.success("Link copied"))}>Copy</Button>
                  </div>
                  <button className="text-[12.5px] text-white/40 hover:text-rose" disabled={revoke.isPending}
                    onClick={() => revoke.mutate(undefined, { onSuccess: () => toast.success("QR code turned off. Old printouts stop working.") })}>
                    Turn off the QR code
                  </button>
                </>
              ) : (
                <div className="flex h-full flex-col items-center justify-center rounded-2xl border border-dashed border-white/15 p-5 text-center">
                  <QrCode size={26} className="text-white/40" />
                  <p className="mt-2 text-[13px] text-white/50">No QR code yet</p>
                  <Button size="sm" className="mt-3" loading={create.isPending} icon={<Link2 size={14} />} onClick={() => create.mutate()}>Turn on</Button>
                </div>
              )}
            </div>
          )}
        </div>
      )}
      {c && <ContactsModal p={p} open={contacts} onClose={() => setContacts(false)} initial={c.emergency_contacts} />}
    </AccentCard>
  );
}

function Fact({ label, children, tone }: { label: string; children: ReactNode; tone?: string }) {
  return (
    <div>
      <dt className="label">{label}</dt>
      <dd className={cx("mt-1 text-[14.5px] leading-snug", tone ?? "text-white/85")}>{children}</dd>
    </div>
  );
}

type Contact = Schemas["EmergencyContact"];

function ContactsModal({ p, open, onClose, initial }: { p: Profile; open: boolean; onClose: () => void; initial: Contact[] }) {
  const update = useUpdateProfile(p.id);
  const [list, setList] = useState<Contact[]>(initial);
  useEffect(() => { if (open) setList(initial.length ? initial : [{ name: "", phone: "", relation: "" }]); }, [open, initial]);
  const set = (i: number, patch: Partial<Contact>) => setList((l) => l.map((c, j) => (j === i ? { ...c, ...patch } : c)));
  const save = () => {
    const clean = list.filter((c) => c.name.trim() && c.phone.trim()).map((c) => ({ name: c.name.trim(), phone: c.phone.trim(), relation: c.relation?.trim() || null }));
    update.mutate({ emergency_contacts: clean }, { onSuccess: () => { toast.success("Emergency contacts saved"); onClose(); }, onError: (e) => toast.error(errorText(e)) });
  };
  return (
    <Modal open={open} onClose={onClose} title="Emergency contacts">
      <div className="space-y-4">
        <p className="text-[13.5px] text-white/50">Shown on the emergency card. Put the person most likely to pick up first.</p>
        {list.map((c, i) => (
          <div key={i} className="grid grid-cols-[1fr_1fr_auto] gap-2 sm:grid-cols-[1.2fr_1fr_0.9fr_auto]">
            <Input aria-label="Name" placeholder="Name" value={c.name} maxLength={120} onChange={(e) => set(i, { name: e.target.value })} />
            <Input aria-label="Phone" placeholder="Phone" type="tel" value={c.phone} maxLength={30} onChange={(e) => set(i, { phone: e.target.value })} />
            <Input aria-label="Relation" placeholder="Relation" className="hidden sm:block" value={c.relation ?? ""} maxLength={40} onChange={(e) => set(i, { relation: e.target.value })} />
            <button aria-label="Remove contact" onClick={() => setList((l) => l.filter((_, j) => j !== i))} className="grid h-12 w-10 place-items-center rounded-xl text-white/40 hover:text-rose"><X size={16} /></button>
          </div>
        ))}
        {list.length < 4 && <Button size="sm" variant="ghost" icon={<Plus size={14} />} onClick={() => setList((l) => [...l, { name: "", phone: "", relation: "" }])}>Add another</Button>}
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button loading={update.isPending} onClick={save}>Save</Button>
        </div>
      </div>
    </Modal>
  );
}

// ---------------------------------------------------------------- guardians (children)

function GuardiansSection({ p, index }: { p: Profile; index: number }) {
  const me = useMe();
  const guardians = useGuardians(p.id);
  const add = useAddGuardian(p.id);
  const remove = useRemoveGuardian(p.id);
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [relation, setRelation] = useState("parent");
  const list = guardians.data ?? [];
  const isGuardian = p.role === "guardian";

  const submit = () =>
    add.mutate({ email: email.trim(), relation }, {
      onSuccess: (g) => { toast.success(`Invited ${g.email}`, { description: "They can accept on their Lifelong home page." }); setOpen(false); setEmail(""); },
    });

  return (
    <AccentCard index={index} className="p-6 sm:p-7">
      <SectionTitle icon={<Users size={16} />} title="Guardians" action={isGuardian && <Button size="sm" variant="secondary" aria-label="Add a guardian" icon={<UserPlus size={14} />} onClick={() => setOpen(true)}>Add</Button>} />
      <p className="-mt-1 mb-2 text-[13.5px] leading-relaxed text-white/50">Every guardian has the same access until {firstName(p.display_name)} turns 18. Each one's AI chats stay private to them.</p>
      {guardians.isLoading ? <Skeleton className="h-20" /> : (
        <ul className="divide-y divide-white/[0.06]">
          {list.map((g) => (
            <Row key={g.user_id}>
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full border hairline text-[13px] font-medium text-white/70">{g.full_name.charAt(0).toUpperCase()}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[14.5px] font-medium">{g.full_name}{g.user_id === me.data?.id && <span className="text-white/40"> (you)</span>}</span>
                <span className="block truncate text-[12.5px] text-white/40">{g.pending ? `Invited · ${g.relation} · hasn't accepted yet` : `${g.email} · ${g.relation}`}</span>
              </span>
              {isGuardian && (g.pending || list.filter((x) => !x.pending).length > 1) && (
                <button aria-label={`Remove ${g.full_name}`} disabled={remove.isPending}
                  onClick={async () => {
                    if (!(await ask(g.pending ? `Withdraw the invitation to ${g.email}?` : g.user_id === me.data?.id ? `Leave ${firstName(p.display_name)}'s profile? You'll lose access.` : `Remove ${g.full_name} as a guardian?`))) return;
                    remove.mutate(g.user_id, { onSuccess: () => toast.success("Removed"), onError: (e) => toast.error(errorText(e)) });
                  }}
                  className="grid h-8 w-8 place-items-center rounded-full text-white/35 hover:bg-white/10 hover:text-rose"><Trash2 size={14} /></button>
              )}
            </Row>
          ))}
        </ul>
      )}
      <Modal open={open} onClose={() => setOpen(false)} title="Add a guardian">
        <div className="space-y-5">
          <p className="text-[14px] text-white/55">They need a Lifelong account first, and must accept. Then they'll see everything you see, and can add or change records.</p>
          <Field label="Their email" htmlFor="g-email"><Input id="g-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@example.com" /></Field>
          <Field label="Relation" htmlFor="g-rel">
            <Select id="g-rel" value={relation} onChange={(e) => setRelation(e.target.value)}>
              {["parent", "grandparent", "aunt / uncle", "sibling", "carer", "other"].map((r) => <option key={r}>{r}</option>)}
            </Select>
          </Field>
          {add.isError && <p role="alert" className="text-[13.5px] text-rose">{errorText(add.error)}</p>}
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
            <Button loading={add.isPending} disabled={!email.includes("@")} onClick={submit}>Send invitation</Button>
          </div>
        </div>
      </Modal>
    </AccentCard>
  );
}

// ---------------------------------------------------------------- what stays private (children)

function ChildPrivacySection({ p, index }: { p: Profile; index: number }) {
  const name = firstName(p.display_name);
  const ownLogin = p.has_own_login;
  const prefs = useSetPreferences(p.id);
  const speaks = p.age >= 3 && p.age <= 8; // the ages whose buddy has a talk button
  return (
    <AccentCard index={index} className="p-6 sm:p-7">
      <SectionTitle icon={<ShieldCheck size={16} />} title={`${name}'s privacy`} />
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-2xl border hairline p-4">
          <div className="flex items-center gap-2 text-[13px] font-medium text-white/80"><Eye size={14} className="text-white/40" /> You can see</div>
          <p className="mt-1.5 text-[13.5px] leading-relaxed text-white/50">Records, reports, medicines, vaccines, check-ups, growth, and which lessons they finished.</p>
        </div>
        <div className="rounded-2xl border hairline p-4">
          <div className="flex items-center gap-2 text-[13px] font-medium text-white/80"><EyeOff size={14} className="text-white/40" /> Private to {name}</div>
          <p className="mt-1.5 text-[13.5px] leading-relaxed text-white/50">Their chats with their buddy, moods and period dates (unless they choose to share), and quiz answers.</p>
        </div>
      </div>
      {speaks && p.role === "guardian" && (
        <button role="switch" aria-checked={p.voice_input} disabled={prefs.isPending} onClick={() => prefs.mutate({ voice_input: !p.voice_input }, { onError: (e) => toast.error(errorText(e)) })}
          className="mt-3 flex w-full items-center gap-4 rounded-2xl border hairline p-4 text-left transition-colors hover:bg-white/[0.03]">
          <Mic size={16} className="shrink-0 text-white/40" />
          <span className="flex-1">
            <span className="block text-[14px] font-medium">Let {name} talk to their buddy</span>
            <span className="mt-0.5 block text-[12.5px] leading-relaxed text-white/45">Uses the browser's speech service. In Chrome, what {name} says is sent to Google to turn into text.</span>
          </span>
          <span className={cx("relative h-6 w-11 shrink-0 rounded-full transition-colors", p.voice_input ? "bg-teal" : "bg-white/15")}>
            <span className={cx("absolute top-1 h-4 w-4 rounded-full bg-white transition-all", p.voice_input ? "left-6" : "left-1")} />
          </span>
        </button>
      )}
      <ul className="mt-4 space-y-2.5 text-[13.5px] text-white/55">
        <li className="flex gap-2.5"><Lock size={14} className="mt-0.5 shrink-0 text-white/35" /> If a chat raises a safety worry, {name} is shown helplines. You aren't told what they said.</li>
        <li className="flex gap-2.5"><KeyRound size={14} className="mt-0.5 shrink-0 text-white/35" />
          {p.age < 14 ? `From 14, ${name} can have their own login (use "Own login" at the top of the page).`
            : ownLogin ? `${name} has their own login, and can see when guardians open their records.`
              : `${name} can have their own login now: use "Own login" at the top of the page.`}
        </li>
        <li className="flex gap-2.5"><ShieldCheck size={14} className="mt-0.5 shrink-0 text-white/35" /> At 18, guardian access ends automatically. {name} can then choose to share again.</li>
      </ul>
    </AccentCard>
  );
}

// ---------------------------------------------------------------- sharing (your own profile)

const SCOPES = {
  view: { label: "Can view", scopes: ["records:read", "growth:read"] },
  edit: { label: "Can view and add", scopes: ["records:read", "records:write", "growth:read", "growth:write"] },
};

function SharingSection({ p, index }: { p: Profile; index: number }) {
  const shares = useShares(p.id);
  const share = useShare(p.id);
  const revoke = useRevokeShare(p.id);
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [level, setLevel] = useState<keyof typeof SCOPES>("view");

  return (
    <AccentCard index={index} className="p-6 sm:p-7">
      <SectionTitle icon={<Link2 size={16} />} title="Shared with" action={<Button size="sm" variant="secondary" aria-label="Share your records" icon={<UserPlus size={14} />} onClick={() => setOpen(true)}>Share</Button>} />
      <p className="-mt-1 mb-2 text-[13.5px] leading-relaxed text-white/50">Give your doctor or a family member access to your records. Your AI chats and private logs are never shared.</p>
      {shares.isLoading ? <Skeleton className="h-16" /> : !shares.data?.length ? (
        <CardEmpty icon={<Users size={18} />} text="Only you can see your records." />
      ) : (
        <ul className="divide-y divide-white/[0.06]">
          {shares.data.map((s) => (
            <Row key={s.user_id}>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[14.5px] font-medium">{s.full_name}</span>
                <span className="block truncate text-[12.5px] text-white/40">{s.email} · since {format(parseISO(s.since), "d MMM yyyy")}</span>
              </span>
              <Badge>{s.scopes.includes("records:write") ? "view & add" : "view"}</Badge>
              <button aria-label={`Stop sharing with ${s.full_name}`} disabled={revoke.isPending}
                onClick={async () => (await ask(`Stop sharing with ${s.full_name}?`)) && revoke.mutate(s.user_id, { onSuccess: () => toast.success("Access removed") })}
                className="grid h-8 w-8 place-items-center rounded-full text-white/35 hover:bg-white/10 hover:text-rose"><Trash2 size={14} /></button>
            </Row>
          ))}
        </ul>
      )}
      <Modal open={open} onClose={() => setOpen(false)} title="Share your records">
        <div className="space-y-5">
          <Field label="Their email" htmlFor="s-email" hint="They need a Lifelong account."><Input id="s-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="doctor@example.com" /></Field>
          <Field label="Access" htmlFor="s-level">
            <Select id="s-level" value={level} onChange={(e) => setLevel(e.target.value as keyof typeof SCOPES)}>
              {Object.entries(SCOPES).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
            </Select>
          </Field>
          {share.isError && <p role="alert" className="text-[13.5px] text-rose">{errorText(share.error)}</p>}
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
            <Button loading={share.isPending} disabled={!email.includes("@")}
              onClick={() => share.mutate({ email: email.trim(), scopes: SCOPES[level].scopes }, { onSuccess: () => { toast.success("Shared"); setOpen(false); setEmail(""); } })}>
              Share
            </Button>
          </div>
        </div>
      </Modal>
    </AccentCard>
  );
}

function AccessLogSection({ p, index }: { p: Profile; index: number }) {
  const log = useAccessLog(p.id);
  const [all, setAll] = useState(false);
  const rows = log.data ?? [];
  return (
    <AccentCard index={index} className="p-6 sm:p-7">
      <SectionTitle icon={<Eye size={16} />} title="Who looked at my records" />
      {log.isLoading ? <Skeleton className="h-20" /> : !rows.length ? (
        <CardEmpty icon={<Eye size={18} />} text="Nobody else has opened your records." />
      ) : (
        <>
          <ul className="divide-y divide-white/[0.06]">
            <AnimatePresence initial={false}>
              {rows.slice(0, all ? 50 : 6).map((r) => (
                <motion.li key={r.who + r.day} initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex items-start gap-3 py-3">
                  <span className="w-16 shrink-0 pt-0.5 text-[12.5px] tabular-nums text-white/40">{format(parseISO(r.day), "d MMM")}</span>
                  <span className="min-w-0 flex-1">
                    <span className="text-[14px] font-medium">{r.who}</span> <span className="text-[12.5px] text-white/40">· {r.relation}</span>
                    <span className="block text-[13px] text-white/50">Viewed {r.areas.join(", ")}</span>
                  </span>
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
          {rows.length > 6 && <button onClick={() => setAll((a) => !a)} className="mt-2 text-[13px] text-white/45 hover:text-white">{all ? "Show less" : `Show all ${rows.length}`}</button>}
        </>
      )}
    </AccentCard>
  );
}

// ---------------------------------------------------------------- export & delete

function DataSection({ p, index }: { p: Profile; index: number }) {
  const del = useDeleteProfile();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const name = firstName(p.display_name);
  const canDelete = p.role === "guardian" && !p.has_own_login;

  return (
    <AccentCard index={index} className={cx("p-6 sm:p-7", p.window !== "child" && "lg:col-span-2")}>
      <SectionTitle icon={<Download size={16} />} title="Your data" />
      <p className="-mt-1 mb-4 text-[13.5px] leading-relaxed text-white/50">
        Download everything as a file you can keep or give to a new doctor. {p.window === "child" && "It doesn't include their private chats, moods or periods."}
      </p>
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" icon={<Download size={15} />} loading={busy}
          onClick={async () => { setBusy(true); try { await downloadExport(p.id, p.display_name); } catch (e) { toast.error(errorText(e)); } finally { setBusy(false); } }}>
          Download {p.role === "self" ? "my" : `${name}'s`} record
        </Button>
        {canDelete && <Button variant="ghost" className="text-rose hover:bg-rose/10 hover:text-rose" icon={<Trash2 size={15} />} onClick={() => setConfirmOpen(true)}>Delete profile</Button>}
      </div>
      {p.role === "self" && <p className="mt-3 text-[12.5px] text-white/35">To delete your account and all your data, go to account settings.</p>}
      <Modal open={confirmOpen} onClose={() => setConfirmOpen(false)} title={`Delete ${name}'s profile?`}>
        <div className="space-y-5">
          <p className="text-[14px] leading-relaxed text-white/60">
            This permanently deletes every record, report, medicine, vaccine, lesson and chat for {name}, for every guardian. It can't be undone. Download the record first if you might need it.
          </p>
          <Field label={`Type ${name} to confirm`} htmlFor="del-name"><Input id="del-name" value={typed} onChange={(e) => setTyped(e.target.value)} /></Field>
          {del.isError && <p role="alert" className="text-[13.5px] text-rose">{errorText(del.error)}</p>}
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setConfirmOpen(false)}>Cancel</Button>
            <Button variant="danger" disabled={typed.trim().toLowerCase() !== name.toLowerCase()} loading={del.isPending}
              onClick={() => del.mutate(p.id, { onSuccess: () => { toast.success(`${name}'s profile was deleted`); navigate("/app", { replace: true }); } })}>
              Delete forever
            </Button>
          </div>
        </div>
      </Modal>
    </AccentCard>
  );
}
