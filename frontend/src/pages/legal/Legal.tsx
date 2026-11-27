/** Public pages: privacy policy, terms, and help. Plain words, and only what the app really does. */
import { ChevronDown } from "lucide-react";
import { type FormEvent, type ReactNode, useState } from "react";
import { Link } from "react-router";
import { ApiError } from "../../api/client";
import { useServerInfo } from "../../api/queries6";
import { useSupport } from "../../api/queries7";
import { Wordmark } from "../../components/Logo";
import { LegalLinks } from "./LegalLinks";
import { ThemeToggle } from "../../components/ThemeToggle";
import { LanguageMenu } from "../../components/LanguageMenu";
import { Button, Field, Input, Select } from "../../components/app/ui";

const UPDATED = "25 November 2026";

function Page({ kicker, title, intro, children }: { kicker: string; title: ReactNode; intro: string; children: ReactNode }) {
  return (
    <div className="min-h-svh bg-[radial-gradient(ellipse_at_top,var(--color-glow),var(--color-ink-950)_60%)] px-5 pb-20 pt-8 text-white">
      <div className="mx-auto max-w-3xl">
        <div className="flex items-center justify-between">
          <Link to="/" className="inline-flex items-center gap-2.5 font-semibold"><Wordmark /></Link>
          <div className="flex gap-1"><LanguageMenu /><ThemeToggle /></div>
        </div>
        <p className="label mt-16">{kicker}</p>
        <h1 className="mt-3 text-[clamp(2.2rem,6vw,3.4rem)] font-semibold leading-[1.04] tracking-[-0.04em]">{title}</h1>
        <p className="mt-5 max-w-2xl text-[16px] leading-relaxed text-white/60">{intro}</p>
        <main className="mt-12 space-y-10">{children}</main>
        <LegalLinks className="mt-16 border-t hairline pt-6" />
      </div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="border-t hairline pt-7">
      <h2 className="text-[20px] font-semibold tracking-[-0.02em]">{title}</h2>
      <div className="mt-3 space-y-3 text-[15px] leading-relaxed text-white/65 [&_b]:font-medium [&_b]:text-white/90 [&_li]:ml-5 [&_li]:list-disc [&_ul]:space-y-1.5">{children}</div>
    </section>
  );
}

function Contact({ what }: { what: string }) {
  const info = useServerInfo();
  const email = info.data?.contact_email;
  return (
    <>
      {what}: {email ? <a className="text-white underline underline-offset-4" href={`mailto:${email}`}>{email}</a> : <Link className="text-white underline underline-offset-4" to="/help#contact">use the form on the help page</Link>}.
    </>
  );
}

export function PrivacyPage() {
  const info = useServerInfo();
  const provider = info.data?.ai_provider;
  const who = info.data?.operator_name || "the person who runs this site";
  return (
    <Page kicker={`Updated ${UPDATED}`} title={<>Privacy <span className="font-serif font-normal italic">policy</span></>}
      intro="G-one keeps health records for families. This page says what it keeps, who can see it, and how to take it back.">
      <Section title="Who is responsible"><p>G-one is run by {who}. <Contact what="Questions, complaints or requests about your data" /></p></Section>
      <Section title="What we keep">
        <ul>
          <li><b>Your account:</b> name, email, and your password in a form nobody can read back.</li>
          <li><b>Health records you add:</b> illnesses, allergies, medicines, vaccines, reports, measurements, symptoms, family history, doctors.</li>
          <li><b>Private entries:</b> AI chats, moods and period dates.</li>
          <li><b>A child's progress:</b> lessons, games, words learned, and their choices for how their space looks.</li>
          <li><b>For safety:</b> when guardians or people you share with open a record, the type of device you're signed in on, and when you agreed to these terms.</li>
        </ul>
        <p>We don't show adverts, sell data, or use tracking or analytics.</p>
      </Section>
      <Section title="Children">
        <p>A parent or guardian adds a child, and confirms they have the right to. Until 18, every guardian of that child has the same access to the child's health record.</p>
        <p><b>Guardians can't read</b> a child's AI chats. Moods and period dates are also private unless the child chooses to share them. From 14, a child can have their own login; before that, a guardian opens the child's space for them.</p>
        <p>If a child's message suggests danger, the app shows that child helplines. It doesn't alert guardians or anyone else. At 18, guardian access ends.</p>
      </Section>
      <Section title="Who else handles the data">
        <ul>
          <li><b>Database:</b> records and uploaded files are stored with a cloud database provider.</li>
          <li><b>AI:</b> {provider === "ollama" ? "questions and reports are read by an AI running on the operator's own computer, not an outside AI company." : provider === "cloudflare" ? "questions, the parts of the record needed to answer them, and reports you ask it to read are sent to Cloudflare, which runs the AI model. Cloudflare says it doesn't keep this after answering, or use it to train AI." : "questions, the parts of the record needed to answer them, and reports you ask it to read are sent to an outside AI company."}</li>
          <li><b>Email and notifications:</b> passed on by a mail provider and your browser's push service. Reminders never contain health details.</li>
          <li><b>Voice (off unless a guardian turns it on):</b> speech goes to your browser's speech service, for example Google in Chrome.</li>
          <li><b>Emergency card:</b> if you create a link or QR code, anyone who has it can see that card, until you turn it off.</li>
        </ul>
      </Section>
      <Section title="How it's protected">
        <p>Connections are encrypted when the site is served over https. Access is checked on every request, and you can add two-step login and sign out lost devices in Settings. Backups made with our backup tool are encrypted. No system is perfectly safe; if we find a breach affecting you, we'll tell you as soon as we can.</p>
      </Section>
      <Section title="How long, and your choices">
        <ul>
          <li><b>See and copy:</b> download a person's record from their Settings tab.</li>
          <li><b>Correct:</b> edit or delete any entry.</li>
          <li><b>Delete:</b> delete a child's profile, or your account, from Settings. It leaves the live database straight away, and old backups as they're replaced.</li>
          <li><b>Withdraw:</b> turn off sharing, voice, reminders or the emergency link at any time.</li>
        </ul>
        <p>Records stay until you delete them.</p>
      </Section>
      <Section title="Changes"><p>If this policy changes in a way that matters, we'll say so in the app before it takes effect.</p></Section>
    </Page>
  );
}

export function TermsPage() {
  return (
    <Page kicker={`Updated ${UPDATED}`} title={<>Terms of <span className="font-serif font-normal italic">use</span></>} intro="Short and in plain words. By creating an account you agree to these.">
      <Section title="Not medical care">
        <p>G-one organises records and gives general information. <b>It isn't a doctor, and it can be wrong</b>, including its AI answers, reminders and flags on results. Always check with a qualified professional before acting. In an emergency call <a className="text-white underline underline-offset-4" href="tel:112">112</a>. Children can call Childline <a className="text-white underline underline-offset-4" href="tel:1098">1098</a>.</p>
        <p>Vaccine and check-up dates follow published schedules and may not suit every child. Don't rely on reminders for life-saving medicines.</p>
      </Section>
      <Section title="Your account">
        <p>You must be 18 or over, or be 14 or over and use a code from your guardian. Keep your password private and tell us if you think someone else has it.</p>
      </Section>
      <Section title="Adding other people">
        <p>Add a child only if you're their parent or legal guardian, or have that person's permission. Invite another guardian only if they should have full access to the child's record. Upload only documents you have the right to use.</p>
      </Section>
      <Section title="Fair use"><p>Don't try to reach other people's data, overload the service, upload harmful files, or use the assistant to harm anyone. Accounts that do may be closed.</p></Section>
      <Section title="The service"><p>G-one is free and provided as it is. It may change, pause or stop. Keep your own copy of anything important: you can download it at any time.</p></Section>
      <Section title="Your content"><p>Your records are yours. We only use them to run the app for you, as described in the <Link to="/privacy" className="text-white underline underline-offset-4">privacy policy</Link>.</p></Section>
      <Section title="Contact"><p><Contact what="Questions about these terms" /> These terms follow the laws of India, and nothing in them takes away rights the law gives you.</p></Section>
    </Page>
  );
}

const FAQ: [string, string][] = [
  ["Can I see my child's chats?", "No. A child's chats are private to them, so they can ask honest questions. If a message suggests danger, the app shows them helplines such as Childline 1098."],
  ["How does my child use it?", "Open their page and choose kid mode. To leave it, type your own password. From 14 they can have their own login: create a code on their page."],
  ["How do I add my partner or a grandparent?", "Open the child's Settings tab, then Guardians, then Add. They need a G-one account, and will see the invitation on their home page."],
  ["I forgot my password", "Choose \"Forgot password?\" on the log-in page. The link works once, for an hour."],
  ["I lost the phone with my authenticator app", "Use one of your recovery codes in place of the 6-digit code. Then turn two-step login off and on again in Settings."],
  ["How do I get reminders on my phone?", "Open Settings, then Reminders. On an iPhone, first add G-one to your home screen from the Share menu."],
  ["The report was read wrongly", "Values the AI reads from a report wait for you to check, and nothing is added to the graphs until you confirm. Correct or delete any of them. For scanned PDFs, upload a photo instead."],
  ["How do I delete everything?", "Download a copy first if you want one. Then delete a child's profile from their Settings tab, or your account from Settings."],
];

export function HelpPage() {
  const send = useSupport();
  const [f, setF] = useState({ email: "", topic: "problem" as "problem" | "question" | "privacy" | "idea", message: "" });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    send.mutate({ ...f, email: f.email.trim() });
  };
  return (
    <Page kicker="Help" title={<>How can we <span className="font-serif font-normal italic">help?</span></>} intro="In an emergency call 112. This page isn't watched around the clock, and nobody here can give medical advice.">
      <div className="divide-y divide-white/[0.08] border-y hairline">
        {FAQ.map(([q, a]) => (
          <details key={q} className="group py-4">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-[16px] font-medium">{q}<ChevronDown size={17} className="shrink-0 text-white/40 transition-transform group-open:rotate-180" /></summary>
            <p className="mt-2.5 max-w-2xl text-[15px] leading-relaxed text-white/60">{a}</p>
          </details>
        ))}
      </div>
      <section id="contact" className="rounded-[24px] border hairline bg-white/[0.03] p-6 sm:p-8">
        <h2 className="text-[20px] font-semibold tracking-[-0.02em]">Report a problem or ask us something</h2>
        {send.isSuccess ? (
          <p role="status" className="mt-3 text-[15px] text-white/65">Thank you. Your message has been saved, and we'll reply by email if it needs an answer.</p>
        ) : (
          <form onSubmit={submit} className="mt-5 space-y-5">
            <div className="grid gap-5 sm:grid-cols-2">
              <Field label="Your email" htmlFor="s-email"><Input id="s-email" type="email" required autoComplete="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
              <Field label="About" htmlFor="s-topic">
                <Select id="s-topic" value={f.topic} onChange={(e) => setF({ ...f, topic: e.target.value as typeof f.topic })}>
                  <option value="problem">Something isn't working</option><option value="question">A question</option><option value="privacy">My data and privacy</option><option value="idea">An idea</option>
                </Select>
              </Field>
            </div>
            <Field label="Message" htmlFor="s-msg" hint="Please leave out health details and passwords.">
              <textarea id="s-msg" required minLength={5} maxLength={4000} rows={5} value={f.message} onChange={(e) => setF({ ...f, message: e.target.value })}
                className="w-full rounded-2xl border hairline bg-white/[0.04] px-4 py-3 text-[15px] outline-none focus:border-white/30" />
            </Field>
            {send.isError && <p role="alert" className="text-[13.5px] text-rose">{send.error instanceof ApiError ? send.error.message : "Couldn't send. Please try again."}</p>}
            <Button type="submit" loading={send.isPending} disabled={!f.email.includes("@") || f.message.trim().length < 5}>Send</Button>
          </form>
        )}
      </section>
    </Page>
  );
}
