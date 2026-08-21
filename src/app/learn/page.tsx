import Link from "next/link";
import Navbar from "@/components/Navbar";
import NeuronField from "./neuron-field-lazy";
import "./learn.css";

export default function LearnPage() {
  return (
    <div className="min-h-screen bg-background">
      <Navbar />

      <main className="learn-doc">
        <header className="learn-hero">
          <div className="learn-hero-copy">
            <p className="learn-kicker">How to spend the hours</p>
            <h1>How learning actually works</h1>
            <p className="learn-dek">
              A short guide to getting more from the time you already spend —
              with the evidence, not the folklore.
            </p>
          </div>
          <figure className="learn-stage">
            <NeuronField />
            <figcaption>Click a cell. That’s retrieval.</figcaption>
          </figure>
        </header>

        <p>
          Most IELTS advice is a shopping list: more hours, more books, more
          highlighting. It feels serious. It is also how a lot of people spend a
          year and move half a band.
        </p>
        <p>
          Learning science is ruder than that. It says the brain keeps what it
          has to produce, not what it has merely seen. So the useful question is
          not “how long did I sit here?” It is “what did I make myself retrieve,
          after I’d almost forgotten it?”
        </p>
        <p>Rereading feels like work. Testing yourself is work.</p>

        <h2>The hours that don’t count</h2>
        <p>
          Sitting with a book is not the same as learning. We’ll show why “I
          studied all day” so often leaves nothing behind.
        </p>

        <h2>Pull it out, don’t pour it in</h2>
        <p>
          Rereading feels productive. Testing yourself is productive. The gap
          between those two is the whole game.
        </p>

        <h2>Leave it alone, then come back</h2>
        <p>
          Cramming works until Thursday. Spacing works until the exam — and
          after it.
        </p>

        <h2>Mix the skills on purpose</h2>
        <p>
          One question type for an hour feels clean. Mixing types is messier —
          and that’s why it sticks.
        </p>

        <h2>A little harder than comfortable</h2>
        <p>
          If it feels easy, you already knew it. The useful work lives one notch
          past that.
        </p>

        <h2>What we built from this</h2>
        <p>
          Imora is not a library with a timer. It’s these ideas, turned into a
          Tuesday.
        </p>

        <h2 className="plain">Meanwhile</h2>
        <p>
          You don’t need the finished essay to start practising the right way.
          Close the notes. Do a drill. Come back tomorrow and do it again.
        </p>
        <p>
          <Link href="/drills">Open drills</Link>
          {" · "}
          <Link href="/home">Today’s plan</Link>
        </p>
      </main>
    </div>
  );
}
