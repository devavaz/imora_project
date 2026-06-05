import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import LandingNavbar from "@/components/LandingNavbar";
import Hero from "@/components/Hero";
import Categories from "@/components/Categories";
import Features from "@/components/Features";
import FAQ from "@/components/FAQ";
import Testimonials from "@/components/Testimonials";
import FinalCTA from "@/components/FinalCTA";
import Footer from "@/components/Footer";
import { GridPattern } from "@/components/ui/grid-pattern";

export default async function Home() {
  const cookieStore = await cookies();
  const session = cookieStore.get("__session")?.value;

  if (session) {
    redirect("/home");
  }

  return (
    <div className="relative bg-background text-foreground overflow-hidden w-screen min-[901px]:-ml-[184px]">
      {/* First viewport: nav + hero + categories all visible */}
      <div className="relative flex h-screen max-md:h-auto max-md:min-h-screen flex-col">
        <GridPattern
          width={48}
          height={48}
          className="absolute inset-0 z-0 h-full w-full fill-primary/8 stroke-primary/15 [mask-image:linear-gradient(to_bottom,white_60%,transparent)]"
        />
        {/* Soft ambient glow behind hero */}
        <div className="absolute top-[20%] left-1/2 -translate-x-1/2 w-[800px] h-[400px] bg-primary/6 rounded-full blur-[120px] pointer-events-none max-md:w-[400px] max-md:h-[200px]" />
        <LandingNavbar />
        <Hero />
        <Categories />
      </div>

      <Features />
      <Testimonials />
      <FAQ />
      <FinalCTA />
      <Footer />
    </div>
  );
}
