import { Bot, HeartPulse, KeyRound, LogOut, Trash2, UserRound } from "lucide-react";
import { type FormEvent, useEffect, useState } from "react";
import { useNavigate } from "react-router";
import { toast } from "sonner";
import { ApiError } from "../../api/client";
import { useMe } from "../../api/queries";
import { useChangePassword, useDeleteAccount, useLogoutEverywhere, useResendVerification, useServerInfo, useStartOwnProfile, useUpdateMe } from "../../api/queries6";
import { AccentCard, SectionTitle } from "../../components/app/fancy";
import { Button, Field, Input, Modal, PageHeader, PasswordInput, Segmented, Skeleton } from "../../components/app/ui";
import { useAuthActions } from "../../lib/auth";
import { isoToday } from "../../lib/format";

const errorText = (e: unknown) => (e instanceof ApiError ? e.message : String(e));

export default function SettingsPage() {
  const me = useMe();
  if (me.isLoading || !me.data) return <Skeleton className="h-96 rounded-[24px]" />;
  return (
    <div>
      <PageHeader title={<>Account <span className="font-serif font-normal italic">settings</span></>} subtitle={me.data.email} />
      <div className="grid gap-5 lg:grid-cols-2">
        <AccountSection name={me.data.full_name} email={me.data.email} unconfirmed={me.data.needs_email_check} />
        {!me.data.own_profile_id ? <TrackSelfSection /> : <AiSection />}
        <PasswordSection />
        <SessionsSection />
        {!me.data.own_profile_id && <AiSection />}
        <DeleteSection />
      </div>
    </div>
  );
}

function AccountSection({ name, email, unconfirmed }: { name: string; email: string; unconfirmed: boolean }) {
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
        <Field label="Email" htmlFor="a-email" hint="Used to sign in. Other guardians add you with it.">
          <Input id="a-email" value={email} disabled />
        </Field>
        {unconfirmed && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border hairline bg-white/[0.03] p-4 text-[13.5px] text-white/60">
            <span>Your email isn't confirmed yet. Until it is, others can't add you as a guardian or share with you.</span>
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

function PasswordSection() {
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
        <Field label="New password" htmlFor="p-new" hint="At least 8 characters. This is also the password for leaving kid mode.">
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

function SessionsSection() {
  const out = useLogoutEverywhere();
  const { signOut } = useAuthActions();
  const navigate = useNavigate();
  return (
    <AccentCard index={3} className="p-6 sm:p-7">
      <SectionTitle icon={<LogOut size={16} />} title="Devices" />
      <p className="-mt-1 mb-4 text-[13.5px] leading-relaxed text-white/50">
        Lost a phone, or signed in on someone else's computer? Sign out everywhere, including any kid mode left open. You'll need to sign in again here too.
      </p>
      <Button variant="secondary" loading={out.isPending} icon={<LogOut size={15} />}
        onClick={() => out.mutate(undefined, { onSuccess: () => { signOut(); navigate("/login", { replace: true }); toast.success("Signed out on every device") } })}>
        Sign out everywhere
      </Button>
    </AccentCard>
  );
}

function AiSection() {
  const info = useServerInfo();
  const local = info.data?.ai_provider === "ollama";
  return (
    <AccentCard index={4} className="p-6 sm:p-7">
      <SectionTitle icon={<Bot size={16} />} title="AI assistant" />
      {info.isLoading ? <Skeleton className="h-16" /> : (
        <p className="text-[14px] leading-relaxed text-white/60">
          {local
            ? "Runs on your own computer (Ollama). Questions, reports and children's chats never leave this machine, and it's free."
            : "Uses Claude by Anthropic. Questions are sent to Anthropic to answer them; children's chats are still private from guardians."}
          <span className="mt-2 block text-[12.5px] text-white/40">The assistant can make mistakes and isn't a doctor. In an emergency call 112.</span>
        </p>
      )}
    </AccentCard>
  );
}

function DeleteSection() {
  const del = useDeleteAccount();
  const { signOut } = useAuthActions();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");
  return (
    <AccentCard index={5} className="p-6 sm:p-7 lg:col-span-2">
      <SectionTitle icon={<Trash2 size={16} />} title="Delete account" />
      <p className="-mt-1 mb-4 max-w-2xl text-[13.5px] leading-relaxed text-white/50">
        Deletes your login and your own health records. Children's profiles stay with their other guardians. If you're a child's only guardian, add another guardian or delete that profile first.
      </p>
      <Button variant="ghost" className="text-rose hover:bg-rose/10 hover:text-rose" icon={<Trash2 size={15} />} onClick={() => setOpen(true)}>Delete my account</Button>
      <Modal open={open} onClose={() => setOpen(false)} title="Delete your account?">
        <div className="space-y-5">
          <p className="text-[14px] text-white/60">This can't be undone. Download your record from your profile's Settings tab first if you want a copy.</p>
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
