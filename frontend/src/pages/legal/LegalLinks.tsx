import { Link } from "react-router";

export function LegalLinks({ className = "" }: { className?: string }) {
  return (
    <nav aria-label="Legal and help" className={`flex flex-wrap gap-x-6 gap-y-2 text-[13px] text-white/45 ${className}`}>
      <Link to="/privacy" className="hover:text-white">Privacy</Link>
      <Link to="/terms" className="hover:text-white">Terms</Link>
      <Link to="/help" className="hover:text-white">Help</Link>
    </nav>
  );
}
