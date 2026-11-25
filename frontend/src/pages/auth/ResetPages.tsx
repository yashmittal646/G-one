import { ArrowRight, MailCheck } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { Link, useNavigate } from "react-router";
import { toast } from "sonner";
import { api, ApiError, call } from "../../api/client";
import { Button, Field, Input, PasswordInput } from "../../components/app/ui";
import { useAuthActions } from "../../lib/auth";
import { AuthLayout } from "./AuthLayout";
import { EMAIL, FormError } from "./AuthPages";

const backToLogin = <Link to="/login" className="text-white underline-offset-4 hover:underline">Back to log in</Link>;

export function ForgotPasswordPage() {
  const [error, setError] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const { register, handleSubmit, formState } = useForm<{ email: string }>();

  const onSubmit = handleSubmit(async ({ email }) => {
    setError(null);
    try {
      await call(api.POST("/auth/forgot-password", { body: { email: email.trim() } }));
      setSentTo(email.trim());
    } catch (e) {
      setError(e instanceof ApiError ? e.message : String(e));
    }
  });

  if (sentTo)
    return (
      <AuthLayout title="Check your email" subtitle={`If ${sentTo} has a Lifelong account, a reset link is on its way.`} footer={backToLogin}>
        <div className="flex items-start gap-3 rounded-2xl border hairline bg-white/[0.03] p-4 text-[14px] leading-relaxed text-white/60">
          <MailCheck size={18} className="mt-0.5 shrink-0 text-teal" />
          <span>The link works once, for one hour. Nothing after a few minutes? Look in spam, or check the address for typos.</span>
        </div>
      </AuthLayout>
    );

  return (
    <AuthLayout title="Forgot your password?" subtitle="Enter your email and we'll send you a link to choose a new one." footer={backToLogin}>
      <form onSubmit={onSubmit} className="space-y-5" noValidate>
        <Field label="Email" htmlFor="email" error={formState.errors.email?.message}>
          <Input id="email" type="email" autoComplete="email" placeholder="you@example.com" invalid={!!formState.errors.email}
            {...register("email", { required: "Enter your email", pattern: { value: EMAIL, message: "That doesn't look like an email" } })} />
        </Field>
        <FormError message={error} />
        <Button type="submit" size="lg" className="w-full" loading={formState.isSubmitting}>Send reset link <ArrowRight size={17} /></Button>
      </form>
    </AuthLayout>
  );
}

/** Secrets in emailed links sit after the #, which browsers never send to servers. Taken out of the address bar too. */
function useLinkToken() {
  const [token] = useState(() => new URLSearchParams(window.location.hash.slice(1)).get("token") ?? "");
  useEffect(() => {
    if (window.location.hash) window.history.replaceState(window.history.state, "", window.location.pathname);
  }, []);
  return token;
}

export function UnsubscribePage() {
  const token = useLinkToken();
  const [state, setState] = useState<"ask" | "done" | string>("ask");
  const go = () =>
    call(api.POST("/reminders/unsubscribe", { body: { token } }))
      .then(() => setState("done"))
      .catch((e) => setState(e instanceof ApiError ? e.message : String(e)));
  if (state === "done") return <AuthLayout title="Emails stopped" subtitle="You won't get reminder emails any more. You can turn them on again in Settings." footer={null}>{null}</AuthLayout>;
  return (
    <AuthLayout title="Stop reminder emails?" subtitle={state === "ask" ? "You'll still see reminders inside Lifelong." : state} footer={null}>
      {state === "ask" && <Button size="lg" className="w-full" onClick={go}>Stop emails</Button>}
    </AuthLayout>
  );
}

export function VerifyEmailPage() {
  const token = useLinkToken();
  const started = useRef(false);
  const [result, setResult] = useState<"checking" | "done" | string>("checking");
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    call(api.POST("/auth/verify-email", { body: { token } }))
      .then(() => setResult("done"))
      .catch((e) => setResult(e instanceof ApiError ? e.message : String(e)));
  }, [token]);
  const home = <Link to="/app" className="text-white underline-offset-4 hover:underline">Continue to Lifelong</Link>;
  if (result === "checking") return <AuthLayout title="Confirming your email" subtitle="One moment." footer={home}>{null}</AuthLayout>;
  if (result === "done") return <AuthLayout title="Email confirmed" subtitle="You're all set." footer={null}>{home}</AuthLayout>;
  return <AuthLayout title="That didn't work" subtitle={result} footer={home}>{null}</AuthLayout>;
}

export function ResetPasswordPage() {
  const token = useLinkToken();
  const { signIn } = useAuthActions();
  const [needsCode, setNeedsCode] = useState(false);
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const { register, handleSubmit, formState } = useForm<{ password: string; again: string; code?: string }>();

  const onSubmit = handleSubmit(async ({ password, code }) => {
    setError(null);
    try {
      const { access_token } = await call(api.POST("/auth/reset-password", { body: { token, new_password: password, code: code || null } }));
      signIn(access_token);
      toast.success("Password changed", { description: "Other devices have been signed out." });
      navigate("/app", { replace: true });
    } catch (e) {
      if (e instanceof ApiError && e.status === 428) return setNeedsCode(true); // two-step login
      setError(e instanceof ApiError ? e.message : String(e));
    }
  });

  const askAgain = <Link to="/forgot-password" className="text-white underline-offset-4 hover:underline">Ask for a new link</Link>;
  if (token.length < 20)
    return <AuthLayout title="This link is incomplete" subtitle="Open the link from your email again, or ask for a new one." footer={backToLogin}>{askAgain}</AuthLayout>;

  return (
    <AuthLayout title="Choose a new password" subtitle="You'll be signed in here, and signed out everywhere else." footer={askAgain}>
      <form onSubmit={onSubmit} className="space-y-5" noValidate>
        <Field label="New password" htmlFor="password" error={formState.errors.password?.message} hint="At least 8 characters">
          <PasswordInput id="password" autoComplete="new-password" invalid={!!formState.errors.password}
            {...register("password", { required: "Choose a password", minLength: { value: 8, message: "At least 8 characters" } })} />
        </Field>
        <Field label="New password again" htmlFor="again" error={formState.errors.again?.message}>
          <PasswordInput id="again" autoComplete="new-password" invalid={!!formState.errors.again}
            {...register("again", { validate: (v, f) => v === f.password || "The two passwords don't match" })} />
        </Field>
        {needsCode && (
          <Field label="Code from your authenticator app" htmlFor="code" hint="Lost your phone? Use a recovery code.">
            <Input id="code" autoFocus autoComplete="one-time-code" maxLength={20} {...register("code", { required: true })} />
          </Field>
        )}
        <FormError message={error} />
        <Button type="submit" size="lg" className="w-full" loading={formState.isSubmitting}>Save password <ArrowRight size={17} /></Button>
      </form>
    </AuthLayout>
  );
}
