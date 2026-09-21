import { Gift } from "@phosphor-icons/react/dist/ssr";
import Navbar from "@/components/Navbar";
import { PageHeader, PageShell } from "@/components/PageShell";

export default function InvitePage() {
  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <PageShell as="main" width="narrow">
        <PageHeader
          title="Invite a friend"
          description="We’re preparing a new way to invite friends to Imora."
        />

        <section className="pane flex flex-col items-center px-6 py-12 text-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
            <Gift size={24} weight="duotone" />
          </span>
          <h2 className="mt-4 text-lg font-black text-foreground">Coming soon</h2>
          <p className="mt-2 max-w-sm text-sm leading-relaxed text-muted-foreground">
            Invite links and rewards are not available yet. We’ll let you know when they’re ready.
          </p>
        </section>
      </PageShell>
    </div>
  );
}
