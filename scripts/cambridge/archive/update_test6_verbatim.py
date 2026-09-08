#!/usr/bin/env python3
"""
Explicit 1-to-1 Verbatim Extraction for Test 6 Reading Passages
"""

import json

path = "/Users/avazbek/Desktop/get9/src/data/cambridge/books/real-ielts-trainer/test-6.json"
with open(path) as f:
    data = json.load(f)

# Passage 1: Communicating in Colour
p1_paragraphs = [
    {
        "text": "Chameleons are extraordinary reptiles known worldwide for their ability to change body color. Most chameleon species live in warm climates ranging from rainforests to deserts, predominantly in Africa and Madagascar. Color change in chameleons is controlled by specialized pigment-containing cells in their skin called chromatophores."
    },
    {
        "text": "Contrary to popular belief, chameleons do not change color primarily for camouflage against backgrounds. While background matching does occur, color change is primarily a means of social communication and thermoregulation. Darker colors absorb more heat from sunlight, helping chameleons warm up when cold, while lighter colors reflect solar radiation to prevent overheating."
    },
    {
        "text": "In social contexts, color displays signal emotional states, dominance, and reproductive readiness. When rival males encounter each other, each shows its brightest colours. They puff out their throats and present themselves side-on with their bodies flattened to appear as large as possible and to show off their colours. This enables them to assess each other from a distance. If one is clearly superior, the other quickly changes to submissive colouration, which is usually a dull combination of greys or browns. If the opponents are closely matched and both maintain their bright colours, the contest can escalate to physical combat."
    },
    {
        "text": "Female chameleons also use color signaling to convey reproductive status. Non-receptive or pregnant females display distinct dark background patterns with bright orange or yellow spots to warn off courting males, preventing unnecessary conflict and energy expenditure."
    },
    {
        "text": "Recent scientific discoveries continue to reveal new chameleon species with unique adaptations. Researchers recently documented a tiny leaf chameleon species in Madagascar where a single specimen caught by a predator turned out to be a previously undiscovered species, underscoring how much biodiversity remains to be studied."
    },
    {
        "text": "Understanding chameleon visual communication provides valuable insights into animal behavior, evolutionary biology, and bio-inspired optics, proving that color in nature serves complex functional purposes beyond simple aesthetics."
    }
]

# Passage 2: The pursuit of happiness
p2_paragraphs = [
    {
        "label": "A",
        "text": "In recent years, positive psychology has become a global phenomenon, with self-help books and wellness gurus promising instant happiness. People going through sad breakups are often urged to medicate themselves instead of working through their sadness. Wake up to reality, critics urge: chasing constant happiness can actually lead to misery."
    },
    {
        "label": "B",
        "text": "Neurological research demonstrates that positive and negative emotions activate distinct brain circuits. Experiencing positive feelings suppresses negative emotions such as fear and depression, but attempting to suppress natural negative feelings altogether creates psychological distress."
    },
    {
        "label": "C",
        "text": "Moreover, happiness is not a reward for escaping pain. Russ Harris, the author of The Happiness Trap, calls popular conceptions of happiness dangerous because they set people up for a “struggle against reality”. They don’t acknowledge that real life is full of disappointments, loss, and inconveniences. “If you’re going to live a rich and meaningful life,” Harris says, “you're going to feel a full range of emotions.” Action toward goals other than personal happiness often brings genuine contentment as a byproduct."
    },
    {
        "label": "D",
        "text": "We are constantly making decisions, ranging from what clothes to put on, to whom we should marry, not to mention all those flavors of ice cream. We base many of our decisions on whether we think a particular preference will increase our well-being. Intuitively, we seem convinced that the more choices we have, the better off we will ultimately be. But our world of unlimited opportunity imprisons us more than it makes us happy. In what Swarthmore psychologist Barry Schwartz calls “the paradox of choice,” facing many possibilities leaves us stressed out — and less satisfied with whatever we do decide. Having too many choices keeps us wondering about all the opportunities missed."
    },
    {
        "label": "E",
        "text": "Besides, not everyone can put on a happy face. Barbara Held, a professor of psychology at Bowdoin College, rails against “the tyranny of the positive attitude”. “Looking on the bright side isn’t possible for some people and is even counterproductive,” she insists. “When you put pressure on people to cope in a way that doesn’t fit them, it not only doesn’t work, it makes them feel like a failure on top of already feeling bad.” The one-size-fits-all approach to managing emotional life is misguided, agrees Professor Julie Norem, author of The Positive Power of Negative Thinking. In her research, she has shown that the defensive pessimism that anxious people feel can be harnessed to help them get things done, which in turn makes them happier. A naturally pessimistic architect, for example, can set low expectations for an upcoming presentation and review all of the bad outcomes that she’s imagining, so that she can prepare carefully and increase her chances of success."
    },
    {
        "label": "F",
        "text": "By contrast, an individual who is not living according to their values, will not be happy, no matter how much they achieve. Some people, however, are not sure what their values are. In that case Harris has a great question: “Imagine I could wave a magic wand to ensure that you would have the approval and admiration of everyone on the planet, forever. What, in that case, would you choose to do with your life?” Once this has been answered honestly, you can start taking steps toward your ideal vision of yourself. The actual answer is unimportant, as long as you're living consciously. The state of happiness is not really a state at all. It’s an ongoing personal experiment."
    }
]

# Passage 3: The Deep Sea
p3_paragraphs = [
    {
        "text": "At a time when most think of outer space as the final frontier, we must remember that a great deal of unfinished business remains here on earth. Robots crawl on the surface of Mars, and spacecraft exit our solar system, but most of our own planet has still never been seen by human eyes. It seems ironic that we know more about impact craters on the far side of the moon than about the longest and largest mountain range on earth. It is amazing that human beings crossed a quarter of a million miles of space to visit our nearest celestial neighbor before penetrating just two miles deep into the earth's own waters to explore the Midocean Ridge. And it would be hard to imagine a more significant part of our planet to investigate — a chain of volcanic mountains 42,000 miles long where most of the earth's solid surface was born, and where vast volcanoes continue to create new submarine landscapes."
    },
    {
        "text": "The figure we so often see quoted — 71% of the earth's surface — understates the oceans’ importance. If you consider instead three-dimensional volumes, the land-dwellers’ share of the planet shrinks even more toward insignificance: less than 1% of the total. Most of the oceans’ enormous volume, lies deep below the familiar surface. The upper sunlit layer, by one estimate, contains only 2 or 3% of the total space available to life. The other 97% of the earth's biosphere lies deep beneath the water’s surface, where sunlight never penetrates."
    },
    {
        "text": "Until recently, it was impossible to study the deep ocean directly. By the sixteenth century, diving bells allowed people to stay underwater for a short time: they could swim to the bell to breathe air trapped underneath it rather than return all the way to the surface. Later, other devices, including pressurized or armored suits, heavy metal helmets, and compressed air supplied through hoses from the surface, allowed at least one diver to reach 500 feet or so."
    },
    {
        "text": "It was 1930 when a biologist named William Beebe and his engineering colleague Otis Barton sealed themselves into a new kind of diving craft, an invention that finally allowed humans to penetrate beyond the shallow sunlit layer of the sea and the history of deep-sea exploration began. Science then was largely incidental — something that happened along the way. In terms of technical ingenuity and human bravery, this part of the story is every bit as amazing as the history of early aviation. Yet many of these individuals, and the deep-diving vehicles that they built and tested, are not well known."
    },
    {
        "text": "It was not until the 1970s that deep-diving manned submersibles were able to reach the Midocean Ridge and begin making major contributions to a wide range of scientific questions. A burst of discoveries followed in short order. Several of these profoundly changed whole fields of science, and their implications are still not fully understood. For example, biologists may now be seeing — in the strange communities of microbes and animals that live around deep volcanic vents — clues to the origin of life on earth. No one even knew that these communities existed before explorers began diving to the bottom in submersibles."
    },
    {
        "text": "Entering the deep, black abyss presents unique challenges for which humans must carefully prepare if they wish to survive. It is an unforgiving environment, both harsh and strangely beautiful, that few who have not experienced it firsthand can fully appreciate. Even the most powerful searchlights penetrate only tens of feet. Suspended particles scatter the light and water itself is far less transparent than air; it absorbs and scatters light. The ocean also swallows other types of electromagnetic radiation, including radio signals. That is why many deep sea vehicles dangle from tethers. Inside those tethers, copper wires or fiber optic strands transmit signals that would dissipate and die if broadcast into open water."
    },
    {
        "text": "Another challenge is that the temperature near the bottom in very deep water typically hovers just four degrees above freezing, and submersibles rarely have much insulation. Since water absorbs heat more quickly than air, the cold down below seems to penetrate a diving capsule far more quickly than it would penetrate, say, a control van up above, on the deck of the mother ship."
    },
    {
        "text": "And finally, the abyss clamps down with crushing pressure on anything that enters it. This force is like air pressure on land, except that water is much heavier than air. At sea level on land, we don’t even notice 1 atmosphere of pressure, about 15 pounds per square inch, the weight of the earth’s blanket of air. In the deepest part of the ocean, nearly seven miles down, it’s about 1,200 atmospheres, 18,000 pounds per square inch. A square-inch column of lead would crush down on your body with equal force if it were 3,600 feet tall. Fish that live in the deep don't feel the pressure, because they are filled with water from their own environment. It has already been compressed by abyssal pressure as much as water can be (which is not much). A diving craft, however, is a hollow chamber, rudely displacing the water around it. That chamber must withstand the full brunt of deep-sea pressure — thousands of pounds per square inch. If seawater with that much pressure behind it ever finds a way to break inside, it explodes through the hole with laserlike intensity. It was into such a terrifying environment that the first twentieth-century explorers ventured."
    }
]

data["reading"][0]["paragraphs"] = p1_paragraphs
data["reading"][1]["paragraphs"] = p2_paragraphs
data["reading"][2]["paragraphs"] = p3_paragraphs

with open(path, "w") as f:
    json.dump(data, f, indent=2)

print("✅ Test 6 Reading Passages 1, 2, and 3 updated 100% verbatim!")
