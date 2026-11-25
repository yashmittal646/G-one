import { useState } from "react";
import { useForm } from "react-hook-form";
import { Link, useNavigate } from "react-router";
import { toast } from "sonner";
import { ApiError } from "../../api/client";
import { useAddChild } from "../../api/queries";
import { Button, cx, Field, Input, Modal, Segmented, Select } from "../../components/app/ui";
import { firstName, isoToday } from "../../lib/format";
import { tidyName } from "../../lib/theme";

export const EMOJIS = ["🦊", "🐼", "🦁", "🐯", "🐨", "🐸", "🦄", "🐬", "🦋", "🐣", "🌻", "🌈", "⭐", "🚀", "⚽", "🎨"];
export const BLOOD = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];
/** Home languages we have English-learning help for (translations of lesson and word-of-the-day words). */
export const LANGUAGES = [
  ["en", "English"],
  ["hi", "Hindi · हिन्दी"],
  ["kn", "Kannada · ಕನ್ನಡ"],
  ["ta", "Tamil · தமிழ்"],
  ["te", "Telugu · తెలుగు"],
  ["mr", "Marathi · मराठी"],
] as const;

type Form = { display_name: string; dob: string; sex?: "female" | "male" | "other"; blood_group: string; avatar: string; home_language: string; vaccines_up_to_date: boolean; consent: boolean };

/** Older than ~2 months: some vaccines are already in the past, so ask whether they were given. */
const hasPastVaccines = (dob: string) => !!dob && Date.now() - new Date(dob).getTime() > 60 * 864e5;

export function AddMemberModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const add = useAddChild();
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const { register, handleSubmit, watch, setValue, formState, reset } = useForm<Form>({
    defaultValues: { avatar: "🦊", blood_group: "", home_language: "en", vaccines_up_to_date: true },
  });
  const sex = watch("sex");
  const avatar = watch("avatar");
  const dob = watch("dob");

  const minDob = new Date();
  minDob.setFullYear(minDob.getFullYear() - 18);

  const onSubmit = handleSubmit(async ({ blood_group, sex, vaccines_up_to_date, consent: _, ...rest }) => {
    setError(null);
    if (!sex) return setError("Choose their sex so we can schedule the right check-ups.");
    try {
      const upToDate = hasPastVaccines(rest.dob) ? vaccines_up_to_date : true;
      const p = await add.mutateAsync({ ...rest, display_name: tidyName(rest.display_name), sex, blood_group: blood_group || null, vaccines_up_to_date: upToDate, guardian_consent: true });
      toast.success(`${firstName(p.display_name)} added`, {
        description: upToDate ? "Upcoming vaccines and check-ups are scheduled." : "Past vaccines are marked as due so you can catch up.",
      });
      reset();
      onClose();
      navigate(`/app/p/${p.id}`);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : String(e));
    }
  });

  return (
    <Modal open={open} onClose={onClose} title="Add a child">
      <form onSubmit={onSubmit} className="space-y-5" noValidate>
        <Field label="Pick an avatar">
          <div className="grid grid-cols-8 gap-1.5">
            {EMOJIS.map((e) => (
              <button
                type="button"
                key={e}
                onClick={() => setValue("avatar", e)}
                aria-label={`Avatar ${e}`}
                aria-pressed={avatar === e}
                className={cx(
                  "grid aspect-square place-items-center rounded-xl text-[22px] transition-all",
                  avatar === e ? "scale-105 bg-white/15 ring-2 ring-violet" : "bg-white/[0.04] hover:bg-white/[0.09]",
                )}
              >
                {e}
              </button>
            ))}
          </div>
        </Field>
        <Field label="Name" htmlFor="m-name" error={formState.errors.display_name?.message}>
          <Input id="m-name" placeholder="Anaya" invalid={!!formState.errors.display_name} {...register("display_name", { required: "What's their name?" })} />
        </Field>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Date of birth" htmlFor="m-dob" error={formState.errors.dob?.message}>
            <Input id="m-dob" type="date" min={minDob.toISOString().slice(0, 10)} max={isoToday()} invalid={!!formState.errors.dob}
              {...register("dob", { required: "Enter their date of birth" })} />
          </Field>
          <Field label="Blood group" htmlFor="m-blood" hint="Optional">
            <Select id="m-blood" {...register("blood_group")}>
              <option value="">Not sure</option>
              {BLOOD.map((b) => (
                <option key={b}>{b}</option>
              ))}
            </Select>
          </Field>
        </div>
        <Field label="Language spoken at home" htmlFor="m-lang" hint="If it isn't English, the child window helps them learn English with meanings in this language.">
          <Select id="m-lang" {...register("home_language")}>
            {LANGUAGES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </Select>
        </Field>
        <Field label="Sex">
          <Segmented name="m-sex" value={sex} onChange={(v) => setValue("sex", v)}
            options={[{ value: "female", label: "Girl" }, { value: "male", label: "Boy" }, { value: "other", label: "Other" }]} />
        </Field>
        {hasPastVaccines(dob) && (
          <label className="flex cursor-pointer items-start gap-3 rounded-2xl border hairline bg-white/[0.03] p-4">
            <input type="checkbox" className="mt-0.5 h-4.5 w-4.5 accent-violet" {...register("vaccines_up_to_date")} />
            <span className="text-[14px] leading-snug">
              <span className="font-medium">Their vaccines are up to date so far</span>
              <span className="block text-white/50">
                We'll mark past doses as done. Untick if you're not sure; we'll list them so you can catch up with the doctor.
              </span>
            </span>
          </label>
        )}
        <label className="flex cursor-pointer items-start gap-3 text-[13.5px] leading-snug text-white/60">
          <input type="checkbox" className="mt-0.5 h-4.5 w-4.5 shrink-0 accent-violet" {...register("consent", { required: "Please confirm this to add a child" })} />
          <span>I'm this child's parent or legal guardian, and I agree to their health data being kept as the <Link to="/privacy" target="_blank" rel="noopener" className="text-white underline underline-offset-4">privacy policy</Link> describes.</span>
        </label>
        {formState.errors.consent && <p role="alert" className="-mt-2 text-[13px] text-rose">{formState.errors.consent.message}</p>}
        {error && <p role="alert" className="rounded-2xl bg-rose/10 px-4 py-3 text-[13.5px] text-rose">{error}</p>}
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={add.isPending}>Add to family</Button>
        </div>
        <p className="text-[12.5px] text-white/40">You'll be their guardian. You can invite another parent later; all guardians have equal access.</p>
      </form>
    </Modal>
  );
}
