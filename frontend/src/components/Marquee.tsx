const ITEMS = [
  "IAP vaccine schedule",
  "Lab reports → live graphs",
  "Private AI buddy",
  "Safe-touch lessons",
  "Puberty, explained kindly",
  "Medicine reminders",
  "Emergency QR card",
  "Growth & vitals",
  "Family-history screening",
  "Own login at 14",
  "Yours at 18",
];

export function Marquee() {
  const row = [...ITEMS, ...ITEMS];
  return (
    <div className="relative overflow-hidden border-y hairline bg-white/[0.015] py-6 mask-fade-x">
      <div className="flex w-max animate-[marquee_45s_linear_infinite] gap-12 whitespace-nowrap text-[15px] text-white/45 hover:[animation-play-state:paused]">
        {row.map((t, i) => (
          <span key={i} className="flex items-center gap-12">
            {t}
            <span className="text-violet/60">✦</span>
          </span>
        ))}
      </div>
    </div>
  );
}
