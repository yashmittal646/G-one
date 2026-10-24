import { BuddyDemo } from "../components/BuddyDemo";
import { Features } from "../components/Features";
import { CallToAction, Footer } from "../components/Finale";
import { Hero } from "../components/Hero";
import { Journey } from "../components/Journey";
import { LocalAI } from "../components/LocalAI";
import { Marquee } from "../components/Marquee";
import { Nav } from "../components/Nav";
import { Privacy } from "../components/Privacy";
import { ShaderBackground } from "../components/ShaderBackground";
import { TwoWindows } from "../components/TwoWindows";
import { useSmoothScroll } from "../lib/useSmoothScroll";

export default function Landing() {
  useSmoothScroll();
  return (
    <div className="grain relative overflow-x-clip">
      <ShaderBackground />
      <Nav />
      <main>
        <Hero />
        <Marquee />
        <TwoWindows />
        <Journey />
        <BuddyDemo />
        <Privacy />
        <Features />
        <LocalAI />
        <CallToAction />
      </main>
      <Footer />
    </div>
  );
}
