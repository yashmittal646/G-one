/** The public emergency card behind a QR code: no login, built to be read in seconds and printed. */
import { useEffect } from "react";
import { useParams, useSearchParams } from "react-router";
import { Wordmark } from "../components/Logo";
import { usePublicEmergencyCard } from "../api/queries6";

export default function EmergencyPage() {
  const { token = "" } = useParams();
  const [params] = useSearchParams();
  const card = usePublicEmergencyCard(token);
  const c = card.data;

  useEffect(() => {
    if (c && params.get("print")) setTimeout(() => window.print(), 400);
  }, [c, params]);

  return (
    <div className="min-h-svh bg-white px-5 py-8 text-[#111] print:p-0">
      <div className="mx-auto max-w-xl">
        <div className="flex items-center justify-between border-b-4 border-[#c62828] pb-3">
          <h1 className="text-[26px] font-extrabold tracking-tight text-[#c62828]">EMERGENCY HEALTH CARD</h1>
          <a href="tel:112" className="shrink-0 whitespace-nowrap rounded-full bg-[#c62828] px-4 py-2 text-[15px] font-bold text-white print:hidden">Call 112</a>
        </div>
        {card.isLoading ? (
          <p className="mt-8 text-[16px]">Loading…</p>
        ) : !c ? (
          <p className="mt-8 text-[17px]">This card isn't available. The link may have been turned off by the family.</p>
        ) : (
          <>
            <div className="mt-5">
              <div className="text-[30px] font-extrabold leading-tight">{c.name}</div>
              <div className="text-[17px] text-[#444]">{c.age} {c.age === 1 ? "year" : "years"} · {c.sex}</div>
            </div>
            <div className="mt-5 grid grid-cols-2 gap-3">
              <Box label="Blood group" big>{c.blood_group ?? "Not known"}</Box>
              <Box label="Allergies" alert={c.allergies.length > 0} big>{c.allergies.join(", ") || "None known"}</Box>
            </div>
            <div className="mt-3 space-y-3">
              <Box label="Conditions">{c.conditions.join(", ") || "None recorded"}</Box>
              <Box label="Current medicines">{c.current_medications.join(", ") || "None"}</Box>
              <Box label="Call first">
                {c.emergency_contacts.length ? (
                  <ul className="space-y-1.5">
                    {c.emergency_contacts.map((x) => (
                      <li key={x.phone}>
                        <a href={`tel:${x.phone}`} className="font-bold underline underline-offset-2">{x.phone}</a> · {x.name}{x.relation ? ` (${x.relation})` : ""}
                      </li>
                    ))}
                  </ul>
                ) : "No contacts added"}
              </Box>
              {c.doctors.length > 0 && <Box label="Doctors">{c.doctors.join("; ")}</Box>}
            </div>
            <Wordmark mark="h-5 w-5" accent="#0f9d8a" className="mt-8 text-[14px]" />
            <p className="mt-2 text-[12.5px] text-[#666]">From the family's G-one record. Please confirm with the patient or family where you can.</p>
          </>
        )}
      </div>
    </div>
  );
}

function Box({ label, children, alert, big }: { label: string; children: React.ReactNode; alert?: boolean; big?: boolean }) {
  return (
    <div className={`rounded-xl border-2 p-3.5 ${alert ? "border-[#c62828] bg-[#fdecea]" : "border-[#ddd]"}`}>
      <div className={`text-[11.5px] font-bold uppercase tracking-[0.1em] ${alert ? "text-[#c62828]" : "text-[#666]"}`}>{label}</div>
      <div className={`mt-1 ${big ? "text-[22px] font-extrabold" : "text-[16px] font-semibold"} leading-snug`}>{children}</div>
    </div>
  );
}
