import { AnimatePresence, motion } from "motion/react";
import { ArrowRight, KeyRound } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Link, useLocation, useNavigate } from "react-router";
import { api, ApiError, call } from "../../api/client";
import { Button, Field, Input, PasswordInput, Segmented } from "../../components/app/ui";
import { useAuthActions } from "../../lib/auth";
import { tidyName } from "../../lib/theme";
import { AuthLayout } from "./AuthLayout";

export const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const today = () => new Date().toISOString().slice(0, 10);

export function FormError({ message }: { message: string | null }) {
  return (
    <AnimatePresence>
      {message && (
        <motion.p
          role="alert"
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: "auto" }}
          exit={{ opacity: 0, height: 0 }}
          className="overflow-hidden rounded-2xl bg-rose/10 px-4 py-3 text-[13.5px] text-rose"
        >
          {message}
        </motion.p>
      )}
    </AnimatePresence>
  );
}

// ---------------------------------------------------------------- Login

type LoginForm = { email: string; password: string; code?: string };

export function LoginPage() {
  const { signIn } = useAuthActions();
  const interrupted = !!(useLocation().state as { from?: string } | null)?.from;
  const [error, setError] = useState<string | null>(null);
  const [needsCode, setNeedsCode] = useState(false);
  const { register, handleSubmit, formState } = useForm<LoginForm>();

  const onSubmit = handleSubmit(async (values) => {
    setError(null);
    try {
      const { access_token } = await call(api.POST("/auth/login", { body: values }));
      signIn(access_token); // GuestOnly then sends them to where they were going
    } catch (e) {
      if (e instanceof ApiError && e.status === 428) return setNeedsCode(true); // two-step login
      setError(e instanceof ApiError ? e.message : String(e));
    }
  });

  return (
    <AuthLayout
      title="Welcome back"
      subtitle={interrupted ? "Please log in to continue where you left off." : "Log in to your family's health space."}
      footer={
        <>
          New here? <Link to="/signup" className="text-white underline-offset-4 hover:underline">Create an account</Link>
          <div className="mt-3">
            Teen with a code from your parent? <Link to="/claim" className="text-white underline-offset-4 hover:underline">Set up your login</Link>
          </div>
        </>
      }
    >
      <form onSubmit={onSubmit} className="space-y-5" noValidate>
        <Field label="Email" htmlFor="email" error={formState.errors.email?.message}>
          <Input id="email" type="email" autoComplete="email" placeholder="you@example.com" invalid={!!formState.errors.email}
            {...register("email", { required: "Enter your email", pattern: { value: EMAIL, message: "That doesn't look like an email" } })} />
        </Field>
        <Field label="Password" htmlFor="password" error={formState.errors.password?.message}>
          <PasswordInput id="password" autoComplete="current-password" invalid={!!formState.errors.password}
            {...register("password", { required: "Enter your password" })} />
        </Field>
        {needsCode && (
          <Field label="Code from your authenticator app" htmlFor="code" hint="Lost your phone? Use a recovery code.">
            <Input id="code" autoFocus autoComplete="one-time-code" maxLength={20} {...register("code", { required: true })} />
          </Field>
        )}
        <div className="-mt-2 text-right">
          <Link to="/forgot-password" className="text-[13.5px] text-white/50 underline-offset-4 hover:text-white hover:underline">Forgot password?</Link>
        </div>
        <FormError message={error} />
        <Button type="submit" size="lg" className="w-full" loading={formState.isSubmitting}>
          Log in <ArrowRight size={17} />
        </Button>
      </form>
    </AuthLayout>
  );
}

// ---------------------------------------------------------------- Signup

type SignupForm = { full_name: string; email: string; password: string; trackSelf: boolean; terms: boolean; dob: string; sex?: "female" | "male" | "other" };

export function SignupPage() {
  const { signIn } = useAuthActions();
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const { register, handleSubmit, formState, watch, setValue } = useForm<SignupForm>({ defaultValues: { trackSelf: true } });
  const trackSelf = watch("trackSelf");
  const sex = watch("sex");

  const onSubmit = handleSubmit(async ({ trackSelf, dob, sex, terms: _, ...rest }) => {
    setError(null);
    if (trackSelf && !sex) return setError("Choose your sex for age-right health check-ups, or untick \"track my own health\".");
    try {
      const named = { ...rest, full_name: tidyName(rest.full_name), accept_terms: true as const };
      const body = trackSelf ? { ...named, dob, sex } : named;
      const { access_token } = await call(api.POST("/auth/signup", { body }));
      signIn(access_token);
      navigate("/app?welcome=1", { replace: true });
    } catch (e) {
      setError(e instanceof ApiError ? e.message : String(e));
    }
  });

  return (
    <AuthLayout
      title="Create your family space"
      subtitle="Free, private, and ready in a minute."
      footer={<>Already have an account? <Link to="/login" className="text-white underline-offset-4 hover:underline">Log in</Link></>}
    >
      <form onSubmit={onSubmit} className="space-y-5" noValidate>
        <Field label="Your name" htmlFor="full_name" error={formState.errors.full_name?.message}>
          <Input id="full_name" autoComplete="name" placeholder="Priya Sharma" invalid={!!formState.errors.full_name}
            {...register("full_name", { required: "What should we call you?" })} />
        </Field>
        <Field label="Email" htmlFor="email" error={formState.errors.email?.message}>
          <Input id="email" type="email" autoComplete="email" placeholder="you@example.com" invalid={!!formState.errors.email}
            {...register("email", { required: "Enter your email", pattern: { value: EMAIL, message: "That doesn't look like an email" } })} />
        </Field>
        <Field label="Password" htmlFor="password" error={formState.errors.password?.message} hint="At least 8 characters">
          <PasswordInput id="password" autoComplete="new-password" invalid={!!formState.errors.password}
            {...register("password", { required: "Choose a password", minLength: { value: 8, message: "At least 8 characters" } })} />
        </Field>

        <label className="flex cursor-pointer items-start gap-3 rounded-2xl border hairline bg-white/[0.03] p-4">
          <input type="checkbox" className="mt-0.5 h-4.5 w-4.5 accent-violet" {...register("trackSelf")} />
          <span className="text-[14px] leading-snug">
            <span className="font-medium">Track my own health too</span>
            <span className="block text-white/50">Get check-up reminders and your own AI health assistant.</span>
          </span>
        </label>

        <AnimatePresence initial={false}>
          {trackSelf && (
            <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="space-y-5 overflow-hidden">
              <Field label="Date of birth" htmlFor="dob" error={formState.errors.dob?.message}>
                <Input id="dob" type="date" max={today()} invalid={!!formState.errors.dob}
                  {...register("dob", { validate: (v, f) => !f.trackSelf || !!v || "Enter your date of birth" })} />
              </Field>
              <Field label="Sex">
                <Segmented name="sex" value={sex} onChange={(v) => setValue("sex", v)}
                  options={[{ value: "female", label: "Female" }, { value: "male", label: "Male" }, { value: "other", label: "Other" }]} />
              </Field>
            </motion.div>
          )}
        </AnimatePresence>

        <label className="flex cursor-pointer items-start gap-3 text-[13.5px] leading-snug text-white/60">
          <input type="checkbox" className="mt-0.5 h-4.5 w-4.5 shrink-0 accent-violet" {...register("terms", { required: "Please agree to the terms and privacy policy to continue" })} />
          <span>I agree to the <Link to="/terms" target="_blank" rel="noopener" className="text-white underline underline-offset-4">terms</Link> and <Link to="/privacy" target="_blank" rel="noopener" className="text-white underline underline-offset-4">privacy policy</Link>.</span>
        </label>
        {formState.errors.terms && <p role="alert" className="-mt-2 text-[13px] text-rose">{formState.errors.terms.message}</p>}
        <FormError message={error} />
        <Button type="submit" size="lg" className="w-full" loading={formState.isSubmitting}>
          Create account <ArrowRight size={17} />
        </Button>
      </form>
    </AuthLayout>
  );
}

// ---------------------------------------------------------------- Claim (teen sets up their own login)

type ClaimForm = { code: string; email: string; password: string; terms: boolean };

export function ClaimPage() {
  const { signIn } = useAuthActions();
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const { register, handleSubmit, formState } = useForm<ClaimForm>();

  const onSubmit = handleSubmit(async ({ terms: _, ...values }) => {
    setError(null);
    try {
      const { access_token } = await call(api.POST("/auth/claim", { body: { ...values, code: values.code.trim(), accept_terms: true } }));
      signIn(access_token);
      navigate("/app", { replace: true });
    } catch (e) {
      setError(e instanceof ApiError ? e.message : String(e));
    }
  });

  return (
    <AuthLayout
      title="Your own private login"
      subtitle="Your parent gave you a one-time code. Use it to create a login that's only yours."
      footer={<>Already set up? <Link to="/login" className="text-white underline-offset-4 hover:underline">Log in</Link></>}
    >
      <form onSubmit={onSubmit} className="space-y-5" noValidate>
        <Field label="One-time code" htmlFor="code" error={formState.errors.code?.message}>
          <div className="relative">
            <KeyRound size={17} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-violet" />
            <Input id="code" autoComplete="one-time-code" placeholder="e.g. 4f09ac7be21d" className="pl-11 font-mono tracking-widest" invalid={!!formState.errors.code}
              {...register("code", { required: "Enter the code from your parent" })} />
          </div>
        </Field>
        <Field label="Your email" htmlFor="email" error={formState.errors.email?.message}>
          <Input id="email" type="email" autoComplete="email" invalid={!!formState.errors.email}
            {...register("email", { required: "Enter your email", pattern: { value: EMAIL, message: "That doesn't look like an email" } })} />
        </Field>
        <Field label="Choose a password" htmlFor="password" error={formState.errors.password?.message} hint="At least 8 characters. Don't share it, even with family.">
          <PasswordInput id="password" autoComplete="new-password" invalid={!!formState.errors.password}
            {...register("password", { required: "Choose a password", minLength: { value: 8, message: "At least 8 characters" } })} />
        </Field>
        <label className="flex cursor-pointer items-start gap-3 text-[13.5px] leading-snug text-white/60">
          <input type="checkbox" className="mt-0.5 h-4.5 w-4.5 shrink-0 accent-violet" {...register("terms", { required: "Please agree to the terms and privacy policy to continue" })} />
          <span>I agree to the <Link to="/terms" target="_blank" rel="noopener" className="text-white underline underline-offset-4">terms</Link> and <Link to="/privacy" target="_blank" rel="noopener" className="text-white underline underline-offset-4">privacy policy</Link>.</span>
        </label>
        {formState.errors.terms && <p role="alert" className="-mt-2 text-[13px] text-rose">{formState.errors.terms.message}</p>}
        <FormError message={error} />
        <Button type="submit" size="lg" className="w-full" loading={formState.isSubmitting}>
          Create my login <ArrowRight size={17} />
        </Button>
        <p className="text-center text-[12.5px] text-white/40">🔒 Your chats, moods and period log become private to you.</p>
      </form>
    </AuthLayout>
  );
}
