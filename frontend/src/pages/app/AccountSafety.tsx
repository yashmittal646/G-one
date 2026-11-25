/** Settings cards: reminders, two-step login, signed-in devices and changing the email address. */
import { formatDistanceToNow, parseISO } from "date-fns";
import { BellRing, Copy, LogOut, MonitorSmartphone, ShieldCheck } from "lucide-react";
import QRCode from "qrcode";
import { type FormEvent, type ReactNode, useEffect, useState } from "react";
import { useNavigate } from "react-router";
import { toast } from "sonner";
import { ApiError } from "../../api/client";
import { useLogoutEverywhere } from "../../api/queries6";
import {
  useAddPush, useChangeEmail, useEndSession, useReminders, useRemovePush, useSessions, useSetReminders, useTestPush, useTwoStepDisable, useTwoStepEnable, useTwoStepStart,
} from "../../api/queries7";
import { AccentCard, SectionTitle } from "../../components/app/fancy";
import { Button, cx, Field, Input, Modal, PasswordInput, Skeleton } from "../../components/app/ui";
import { useAuthActions } from "../../lib/auth";
import { currentSubscription, needsHomeScreen, pushSupported, subscribe } from "../../lib/push";

const errorText = (e: unknown) => (e instanceof ApiError || e instanceof Error ? e.message : String(e));
const Problem = ({ error }: { error: unknown }) => (error ? <p role="alert" className="text-[13.5px] text-rose">{errorText(error)}</p> : null);

function Switch({ on, disabled, label, hint, onChange }: { on: boolean; disabled?: boolean; label: string; hint: ReactNode; onChange: (v: boolean) => void }) {
  return (
    <div className="flex items-start justify-between gap-4 py-3.5">
      <div>
        <div className="text-[14.5px] font-medium">{label}</div>
        <div className="mt-0.5 text-[13px] leading-relaxed text-white/45">{hint}</div>
      </div>
      <button role="switch" aria-checked={on} aria-label={label} disabled={disabled} onClick={() => onChange(!on)}
        className={cx("relative mt-0.5 h-7 w-12 shrink-0 rounded-full border transition-colors disabled:opacity-40", on ? "border-transparent bg-white" : "border-white/15 bg-white/[0.06]")}>
        <span className={cx("absolute top-1/2 h-5 w-5 -translate-y-1/2 rounded-full transition-all", on ? "left-6 bg-ink-950" : "left-1 bg-white/60")} />
      </button>
    </div>
  );
}

// ---------------------------------------------------------------- reminders

export function RemindersSection({ index, unconfirmed, teen = false }: { index: number; unconfirmed: boolean; teen?: boolean }) {
  const prefs = useReminders();
  const setEmail = useSetReminders();
  const add = useAddPush();
  const remove = useRemovePush();
  const test = useTestPush();
  const [endpoint, setEndpoint] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    currentSubscription().then((s) => setEndpoint(s?.endpoint ?? null), () => undefined);
  }, []);

  const p = prefs.data;
  const here = !!p?.push && p.push_devices > 0 && !!endpoint;
  const can = !!p?.push_key && pushSupported() && !needsHomeScreen();

  const toggle = async (on: boolean) => {
    setBusy(true);
    try {
      if (on && p?.push_key) {
        const sub = await subscribe(p.push_key);
        await add.mutateAsync(sub);
        setEndpoint(sub.endpoint);
        toast.success("Notifications are on for this device");
      } else {
        const sub = await currentSubscription();
        if (sub) {
          await remove.mutateAsync(sub.endpoint);
          await sub.unsubscribe();
        }
        setEndpoint(null);
      }
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AccentCard index={index} className="p-6 sm:p-7">
      <SectionTitle icon={<BellRing size={16} />} title="Reminders" />
      <p className="-mt-1 mb-1 text-[13.5px] leading-relaxed text-white/50">
        At most one message a day, only when something is new: check-ups, vaccines, {teen ? "medicines that are ending, and new lessons" : "and medicines that are ending"}. Details stay inside the app.
      </p>
      {!p ? (prefs.isError ? <Problem error={prefs.error} /> : <Skeleton className="h-28" />) : (
        <div className="divide-y divide-white/[0.06]">
          <Switch label="Notifications on this device" on={here} disabled={busy || (!can && !here)} onChange={toggle}
            hint={!p.push_key ? "Not set up on this server yet."
              : needsHomeScreen() ? "On iPhone or iPad, first add Lifelong to your home screen (Share, then Add to Home Screen)."
              : !pushSupported() ? "This browser doesn't support notifications."
              : here && p.push_devices > 1 ? `On for ${p.push_devices} devices.` : "Works even when Lifelong is closed."} />
          <Switch label="Email" on={p.email} disabled={setEmail.isPending || !p.email_available || unconfirmed} onChange={(v) => setEmail.mutate(v, { onError: (e) => toast.error(errorText(e)) })}
            hint={!p.email_available ? "Not set up on this server yet." : unconfirmed ? "Confirm your email first." : "Sent to your account email."} />
        </div>
      )}
      {here && (
        <Button size="sm" variant="secondary" className="mt-3" loading={test.isPending}
          onClick={() => test.mutate(undefined, { onSuccess: (r) => (r.sent ? toast.success("Test sent. It should appear in a moment.") : toast.error("Couldn't reach this device. Turn notifications off and on again.")), onError: (e) => toast.error(errorText(e)) })}>
          Send a test
        </Button>
      )}
      <p className="mt-3 text-[12.5px] leading-relaxed text-white/35">Don't rely on these for life-saving medicines: set an alarm for those.</p>
    </AccentCard>
  );
}

// ---------------------------------------------------------------- two-step login

export function TwoStepSection({ on, index }: { on: boolean; index: number }) {
  // Which dialog is open is fixed when it opens: turning two-step on mustn't replace the recovery codes on screen.
  const [dialog, setDialog] = useState<"setup" | "off" | null>(null);
  const close = () => setDialog(null);
  return (
    <AccentCard index={index} className="p-6 sm:p-7">
      <SectionTitle icon={<ShieldCheck size={16} />} title="Two-step login" />
      <p className="-mt-1 mb-4 text-[13.5px] leading-relaxed text-white/50">
        {on ? "On. Logging in on a new device needs your password and a code from your authenticator app."
          : "Optional. Protects your records even if someone learns your password, using a free app such as Google Authenticator."}
      </p>
      <Button variant="secondary" onClick={() => setDialog(on ? "off" : "setup")}>{on ? "Turn off" : "Set up"}</Button>
      <Modal open={!!dialog} onClose={close} title={dialog === "off" ? "Turn off two-step login?" : "Set up two-step login"}>
        {dialog === "off" ? <TurnOff done={close} /> : dialog === "setup" ? <SetUp done={close} /> : null}
      </Modal>
    </AccentCard>
  );
}

function SetUp({ done }: { done: () => void }) {
  const start = useTwoStepStart();
  const enable = useTwoStepEnable();
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [qr, setQr] = useState("");
  const [codes, setCodes] = useState<string[] | null>(null);
  const uri = start.data?.uri;
  useEffect(() => {
    if (uri) QRCode.toDataURL(uri, { margin: 1, width: 320, color: { dark: "#06060c", light: "#ffffff" } }).then(setQr);
  }, [uri]);

  if (codes)
    return (
      <div className="space-y-5">
        <p className="text-[14px] leading-relaxed text-white/60">Two-step login is on. Save these recovery codes somewhere safe. Each works once if you lose your phone. <b className="text-white">They won't be shown again.</b></p>
        <div className="grid grid-cols-2 gap-x-6 gap-y-2 rounded-2xl border hairline bg-white/[0.03] p-4 font-mono text-[14px]">{codes.map((c) => <span key={c}>{c}</span>)}</div>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" icon={<Copy size={14} />} onClick={() => navigator.clipboard.writeText(codes.join("\n")).then(() => toast.success("Copied"), () => toast.error("Couldn't copy. Please write them down."))}>Copy</Button>
          <Button onClick={done}>I've saved them</Button>
        </div>
      </div>
    );
  if (start.data)
    return (
      <form className="space-y-5" onSubmit={(e: FormEvent) => { e.preventDefault(); enable.mutate(code, { onSuccess: (r) => setCodes(r.codes) }); }}>
        <p className="text-[14px] text-white/60">Scan this with your authenticator app, then type the 6-digit code it shows.</p>
        {qr && <img src={qr} alt="QR code for your authenticator app" className="mx-auto h-44 w-44 rounded-2xl" />}
        <p className="break-all text-center text-[12.5px] text-white/45">Can't scan? Enter this key: <span className="font-mono text-white/80">{start.data.secret}</span></p>
        <Field label="Code" htmlFor="ts-code"><Input id="ts-code" inputMode="numeric" autoComplete="one-time-code" maxLength={7} value={code} onChange={(e) => setCode(e.target.value)} /></Field>
        <Problem error={enable.error} />
        <div className="flex justify-end"><Button type="submit" disabled={code.replace(/\s/g, "").length !== 6} loading={enable.isPending}>Turn on</Button></div>
      </form>
    );
  return (
    <form className="space-y-5" onSubmit={(e: FormEvent) => { e.preventDefault(); start.mutate(password); }}>
      <Field label="Your password" htmlFor="ts-pw"><PasswordInput id="ts-pw" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
      <Problem error={start.error} />
      <div className="flex justify-end"><Button type="submit" disabled={!password} loading={start.isPending}>Continue</Button></div>
    </form>
  );
}

function TurnOff({ done }: { done: () => void }) {
  const off = useTwoStepDisable();
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  return (
    <form className="space-y-5" onSubmit={(e: FormEvent) => { e.preventDefault(); off.mutate({ password, code }, { onSuccess: () => { toast.success("Two-step login is off"); done(); } }); }}>
      <Field label="Your password" htmlFor="to-pw"><PasswordInput id="to-pw" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
      <Field label="Code from your app, or a recovery code" htmlFor="to-code"><Input id="to-code" autoComplete="one-time-code" maxLength={20} value={code} onChange={(e) => setCode(e.target.value)} /></Field>
      <Problem error={off.error} />
      <div className="flex justify-end"><Button type="submit" variant="danger" disabled={!password || code.length < 6} loading={off.isPending}>Turn off</Button></div>
    </form>
  );
}

// ---------------------------------------------------------------- devices

export function DevicesSection({ index, teen = false }: { index: number; teen?: boolean }) {
  const sessions = useSessions();
  const end = useEndSession();
  const out = useLogoutEverywhere();
  const { signOut } = useAuthActions();
  const navigate = useNavigate();
  return (
    <AccentCard index={index} className="p-6 sm:p-7">
      <SectionTitle icon={<MonitorSmartphone size={16} />} title="Devices" />
      <p className="-mt-1 mb-2 text-[13.5px] leading-relaxed text-white/50">Where you're signed in.{!teen && " Signing a device out also closes any kid mode left open on it."}</p>
      {sessions.isLoading ? <Skeleton className="h-20" /> : sessions.isError ? <Problem error={sessions.error} /> : (
        <ul className="mb-4 max-h-64 divide-y divide-white/[0.06] overflow-y-auto">
          {sessions.data?.map((s) => (
            <li key={s.id} className="flex items-center gap-3 py-3">
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[14.5px] font-medium">{s.device}{s.current && <span className="text-white/40"> (this device)</span>}</span>
                <span className="block text-[12.5px] text-white/40">{s.current ? "Active now" : `Last used ${formatDistanceToNow(parseISO(s.last_seen), { addSuffix: true })}`}</span>
              </span>
              {!s.current && (
                <Button size="sm" variant="ghost" aria-label={`Sign out ${s.device}`} disabled={end.isPending}
                  onClick={() => end.mutate(s.id, { onSuccess: () => toast.success("Signed out"), onError: (e) => toast.error(errorText(e)) })}>Sign out</Button>
              )}
            </li>
          ))}
        </ul>
      )}
      <Button variant="secondary" loading={out.isPending} icon={<LogOut size={15} />}
        onClick={() => out.mutate(undefined, { onSuccess: () => { signOut(); navigate("/login", { replace: true }); toast.success("Signed out on every device") }, onError: (e) => toast.error(errorText(e)) })}>
        Sign out everywhere
      </Button>
    </AccentCard>
  );
}

// ---------------------------------------------------------------- change email

export function ChangeEmail() {
  const change = useChangeEmail();
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const submit = (e: FormEvent) => {
    e.preventDefault();
    change.mutate({ new_email: email.trim(), password }, {
      onSuccess: (r) => {
        toast.success(r.changed ? "Email changed" : "Check your new inbox", r.changed ? undefined : { description: "Open the link we sent there to finish." });
        setOpen(false); setEmail(""); setPassword("");
      },
    });
  };
  return (
    <>
      <Button size="sm" variant="secondary" onClick={() => setOpen(true)}>Change email</Button>
      <Modal open={open} onClose={() => setOpen(false)} title="Change your email">
        <form onSubmit={submit} className="space-y-5">
          <Field label="New email" htmlFor="ce-email"><Input id="ce-email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
          <Field label="Your password" htmlFor="ce-pw"><PasswordInput id="ce-pw" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
          <Problem error={change.error} />
          <div className="flex justify-end"><Button type="submit" disabled={!email.includes("@") || !password} loading={change.isPending}>Change email</Button></div>
        </form>
      </Modal>
    </>
  );
}
