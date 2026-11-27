import { ArrowLeft, Bot, SunMoon, HeartPulse, KeyRound, Trash2, UserRound } from "lucide-react";
import { type FormEvent, useEffect, useState } from "react";
import { Link, Navigate, useNavigate } from "react-router";
import { toast } from "sonner";
import { ApiError } from "../../api/client";
import { useMe } from "../../api/queries";
import { useChangePassword, useDeleteAccount, useResendVerification, useServerInfo, useStartOwnProfile, useUpdateMe } from "../../api/queries6";
import { AccentCard, SectionTitle } from "../../components/app/fancy";
import { Button, Field, Input, Modal, PageHeader, PasswordInput, Segmented, Select, Skeleton } from "../../components/app/ui";
import { returnTo, useAuthActions, useSession } from "../../lib/auth";
import { isoToday } from "../../lib/format";
import { setTheme, useThemeChoice } from "../../lib/appearance";
import { type Lang, LANGUAGES, setLanguage, useLanguage } from "../../lib/i18n";
import { LegalLinks } from "../legal/LegalLinks";
import { ChangeEmail, DevicesSection, RemindersSection, TwoStepSection } from "./AccountSafety";

const errorText = (e: unknown) => (e instanceof ApiError ? e.message : String(e));

/** Teens with their own login live in the child window, which has no sidebar: the same settings on a page of their own. */
export function TeenSettingsPage() {
  const session = useSession();
  if (!session) return <Navigate to="/login" replace state={returnTo("/account")} />;
  if (session.kind === "child") return <Navigate to="/kid" replace />; // kid mode: the account belongs to the grown-up
  return (
    <div className="min-h-svh bg-[radial-gradient(ellipse_at_top,var(--color-glow),var(--color-ink-950)_60%)] px-5 pb-20 pt-6 text-white sm:px-8">
      <div className="mx-auto max-w-6xl">
        <Link to="/kid/me" className="mb-8 inline-flex items-center gap-2 py-2 text-[14.5px] text-white/60 hover:text-white"><ArrowLeft size={17} /> Back to my space</Link>
        <SettingsPage teen />
      </div>
    </div>
  );
}

export default function SettingsPage({ teen = false }: { teen?: boolean }) {
  const me = useMe();
  if (me.isLoading || !me.data) return <Skeleton className="h-96 rounded-[24px]" />;
  return (
    <div>
      <PageHeader title={<>Account <span className="font-serif font-normal italic">settings</span></>} subtitle={me.data.email} />
      <div className="grid gap-5 lg:grid-cols-2">
        <AccountSection name={me.data.full_name} email={me.data.email} unconfirmed={me.data.needs_email_check} teen={teen} />
        {!me.data.own_profile_id ? <TrackSelfSection /> : <AiSection />}
        <PasswordSection teen={teen} />
        <RemindersSection index={3} teen={teen} unconfirmed={me.data.needs_email_check} />
        <TwoStepSection index={4} on={me.data.two_step} />
        <DevicesSection index={5} teen={teen} />
        <AppearanceSection />
        {!me.data.own_profile_id && <AiSection />}
        <DeleteSection teen={teen} />
      </div>
      <LegalLinks className="mt-10" />
    </div>
  );
}

function AccountSection({ name, email, unconfirmed, teen }: { name: string; email: string; unconfirmed: boolean; teen: boolean }) {
  const resend = useResendVerification();
  const update = useUpdateMe();
  const [value, setValue] = useState(name);
  useEffect(() => setValue(name), [name]);
  return (
    <AccentCard index={0} className="p-6 sm:p-7">
      <SectionTitle icon={<UserRound size={16} />} title="Your account" />
      <div className="space-y-4">
        <Field label="Name" htmlFor="a-name">
          <div className="flex gap-2">
            <Input id="a-name" value={value} maxLength={120} onChange={(e) => setValue(e.target.value)} />
            <Button variant="secondary" disabled={!value.trim() || value.trim() === name} loading={update.isPending}
              onClick={() => update.mutate(value, { onSuccess: () => toast.success("Name saved"), onError: (e) => toast.error(errorText(e)) })}>Save</Button>
          </div>
        </Field>
        <Field label="Email" htmlFor="a-email" hint={teen ? "Used to sign in. Keep it to an inbox only you can open." : "Used to sign in. Other guardians add you with it."}>
          <Input id="a-email" value={email} disabled />
        </Field>
        <ChangeEmail />
        {unconfirmed && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border hairline bg-white/[0.03] p-4 text-[13.5px] text-white/60">
            <span>{teen ? "Your email isn't confirmed yet. Confirm it to get reminder emails." : "Your email isn't confirmed yet. Until it is, others can't add you as a guardian or share with you."}</span>
            <Button size="sm" variant="secondary" loading={resend.isPending}
              onClick={() => resend.mutate(undefined, { onSuccess: () => toast.success("Link sent", { description: "Check your inbox, and spam." }), onError: (e) => toast.error(errorText(e)) })}>Send the link</Button>
          </div>
        )}
      </div>
    </AccentCard>
  );
}

function TrackSelfSection() {
  const start = useStartOwnProfile();
  const [dob, setDob] = useState("");
  const [sex, setSex] = useState<"female" | "male" | "other">();
  return (
    <AccentCard index={1} className="p-6 sm:p-7">
      <SectionTitle icon={<HeartPulse size={16} />} title="Track your own health too" />
      <p className="-mt-1 mb-4 text-[13.5px] leading-relaxed text-white/50">Get your own records, reports, medicines and check-up reminders, alongside your family's.</p>
      <div className="space-y-4">
        <Field label="Date of birth" htmlFor="t-dob"><Input id="t-dob" type="date" max={isoToday()} value={dob} onChange={(e) => setDob(e.target.value)} /></Field>
        <Field label="Sex"><Segmented name="t-sex" value={sex} onChange={setSex} options={[{ value: "female", label: "Female" }, { value: "male", label: "Male" }, { value: "other", label: "Other" }]} /></Field>
        {start.isError && <p role="alert" className="text-[13.5px] text-rose">{errorText(start.error)}</p>}
        <Button disabled={!dob || !sex} loading={start.isPending} onClick={() => sex && start.mutate({ dob, sex }, { onSuccess: () => toast.success("Your health profile is ready") })}>Start tracking</Button>
      </div>
    </AccentCard>
  );
}

function PasswordSection({ teen }: { teen: boolean }) {
  const change = useChangePassword();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [again, setAgain] = useState("");
  const mismatch = !!again && next !== again;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    change.mutate({ current_password: current, new_password: next }, {
      onSuccess: () => { toast.success("Password changed", { description: "Other devices have been signed out." }); setCurrent(""); setNext(""); setAgain(""); },
    });
  };
  return (
    <AccentCard index={2} className="p-6 sm:p-7">
      <SectionTitle icon={<KeyRound size={16} />} title="Password" />
      <form onSubmit={submit} className="space-y-4">
        <Field label="Current password" htmlFor="p-cur"><PasswordInput id="p-cur" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} /></Field>
        <Field label="New password" htmlFor="p-new" hint={teen ? "At least 8 characters. Don't share it, even with family." : "At least 8 characters. This is also the password for leaving kid mode."}>
          <PasswordInput id="p-new" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} />
        </Field>
        <Field label="New password again" htmlFor="p-again" error={mismatch ? "The two passwords don't match" : undefined}>
          <PasswordInput id="p-again" autoComplete="new-password" value={again} invalid={mismatch} onChange={(e) => setAgain(e.target.value)} />
        </Field>
        {change.isError && <p role="alert" className="text-[13.5px] text-rose">{errorText(change.error)}</p>}
        <Button type="submit" disabled={!current || next.length < 8 || next !== again} loading={change.isPending}>Change password</Button>
      </form>
    </AccentCard>
  );
}

function AppearanceSection() {
  const choice = useThemeChoice();
  const lang = useLanguage();
  return (
    <AccentCard index={6} className="p-6 sm:p-7">
      <SectionTitle icon={<SunMoon size={16} />} title="Appearance" />
      <p className="-mt-1 mb-4 text-[13.5px] leading-relaxed text-white/50">Dark or light, and the language G-one speaks. Children's windows keep their own colours.</p>
      <div className="space-y-4">
      <Segmented name="theme" value={choice} onChange={(v) => setTheme(v)}
        options={[{ value: "dark", label: "Dark" }, { value: "light", label: "Light" }, { value: "system", label: "Match device" }]} />
      <Field label="Language" htmlFor="ui-lang" hint="Translations are new: tell us on the Help page if something reads oddly.">
        <Select id="ui-lang" value={lang} onChange={(e) => setLanguage(e.target.value as Lang)} data-no-translate>
          {LANGUAGES.map(([k, native, english]) => <option key={k} value={k}>{k === "en" ? native : `${native} · ${english}`}</option>)}
        </Select>
      </Field>
      </div>
    </AccentCard>
  );
}

function AiSection() {
  const info = useServerInfo();
  const provider = info.data?.ai_provider;
  return (
    <AccentCard index={4} className="p-6 sm:p-7">
      <SectionTitle icon={<Bot size={16} />} title="AI assistant" />
      {info.isLoading ? <Skeleton className="h-16" /> : (
        <p className="text-[14px] leading-relaxed text-white/60">
          {provider === "ollama"
            ? "Runs on your own computer (Ollama). Questions, reports and chats aren't sent to an AI company, and it's free. Saved chats and records are kept in your database."
            : provider === "cloudflare"
              ? "Uses an open model (Google's Gemma) run by Cloudflare. Questions and the parts of the record needed to answer them are sent there; Cloudflare says it doesn't keep them or train on them. Children's chats are still private from guardians."
              : "Uses Claude by Anthropic. Questions are sent to Anthropic to answer them; children's chats are still private from guardians."}
          <span className="mt-2 block text-[12.5px] text-white/40">The assistant can make mistakes and isn't a doctor. In an emergency call 112.</span>
        </p>
      )}
    </AccentCard>
  );
}

function DeleteSection({ teen }: { teen: boolean }) {
  const del = useDeleteAccount();
  const { signOut } = useAuthActions();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");
  return (
    <AccentCard index={5} className="p-6 sm:p-7 lg:col-span-2">
      <SectionTitle icon={<Trash2 size={16} />} title="Delete account" />
      <p className="-mt-1 mb-4 max-w-2xl text-[13.5px] leading-relaxed text-white/50">
        {teen
          ? "Deletes your login and everything private to you: chats, moods and period dates. Your health records stay with your guardians."
          : "Deletes your login and your own health records. Children's profiles stay with their other guardians. If you're a child's only guardian, add another guardian or delete that profile first."}
      </p>
      <Button variant="ghost" className="text-rose hover:bg-rose/10 hover:text-rose" icon={<Trash2 size={15} />} onClick={() => setOpen(true)}>Delete my account</Button>
      <Modal open={open} onClose={() => setOpen(false)} title="Delete your account?">
        <div className="space-y-5">
          <p className="text-[14px] text-white/60">{teen ? "This can't be undone." : "This can't be undone. Download your record from your profile's Settings tab first if you want a copy."}</p>
          <Field label="Your password" htmlFor="d-pw"><PasswordInput id="d-pw" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
          {del.isError && <p role="alert" className="text-[13.5px] text-rose">{errorText(del.error)}</p>}
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
            <Button variant="danger" disabled={!password} loading={del.isPending}
              onClick={() => del.mutate(password, { onSuccess: () => { signOut(); navigate("/", { replace: true }); toast.success("Your account was deleted") } })}>
              Delete forever
            </Button>
          </div>
        </div>
      </Modal>
    </AccentCard>
  );
}
