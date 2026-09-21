import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/components/home/StatHoverCard", () => ({
  default: ({
    label,
    children,
    card,
  }: {
    label: string;
    children: React.ReactNode;
    card: React.ReactNode;
  }) => (
    <>
      <button type="button" aria-label={label}>
        {children}
      </button>
      <div>{card}</div>
    </>
  ),
}));

const { default: CoachStat } = await import("./coach-card");

const noop = () => {};

function render() {
  return renderToStaticMarkup(
    <CoachStat
      uid="u1"
      openId={null}
      openMode="closed"
      onOpen={noop}
      onClose={noop}
    />,
  );
}

describe("CoachStat", () => {
  it("shows the Coach pill with a coming-soon message", () => {
    const html = render();

    expect(html).toContain("Coach");
    expect(html).toContain('aria-label="Coach — coming soon"');
    expect(html).toContain("Your personal coach is coming soon.");
  });

  it("does not render unfinished coach actions", () => {
    const html = render();

    expect(html).not.toContain("<audio");
    expect(html).not.toContain("<a ");
    expect(html).not.toContain("Listen");
  });
});
