#!/usr/bin/env python3
"""Rebuild Cambridge IELTS 11 tests 2–4 reading groups + listening MCQ options."""
from __future__ import annotations

import json
from copy import deepcopy
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
BOOK = ROOT / "src/data/cambridge/books/cambridge-11"


def opt(label: str, text: str) -> dict:
    return {"label": label, "text": text}


def choices(pairs: list[tuple[str, str]]) -> list[dict]:
    return [opt(l, t) for l, t in pairs]


def items_range(lo: int, hi: int, prompts: list[str] | None = None, options=None) -> list[dict]:
    out = []
    for i, n in enumerate(range(lo, hi + 1)):
        it: dict = {"number": n}
        if prompts is not None:
            it["prompt"] = prompts[i] if i < len(prompts) else f"Question {n}"
        else:
            it["prompt"] = f"Question {n}"
        if options is not None:
            it["options"] = deepcopy(options)
        out.append(it)
    return out


def para(text: str, label: str | None = None) -> dict:
    d: dict = {"text": text.strip()}
    if label:
        d["label"] = label
    return d


def save(n: int, data: dict) -> None:
    path = BOOK / f"test-{n}.json"
    path.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"wrote {path}")


def copy_choices_to_items(group: dict) -> None:
    ch = group.get("choices")
    if not ch:
        return
    for it in group.get("items", []):
        it["options"] = deepcopy(ch)


def load(n: int) -> dict:
    return json.loads((BOOK / f"test-{n}.json").read_text(encoding="utf-8"))


# ──────────────────────────── Test 2 ────────────────────────────

MARY_ROSE = [
    para(
        "On 19 July 1545, English and French fleets were engaged in a sea battle off the coast of "
        "southern England in the area of water called the Solent, between Portsmouth and the Isle of Wight. "
        "Among the English vessels was a warship by the name of Mary Rose. Built in Portsmouth some 35 years "
        "earlier, she had had a long and successful fighting career, and was a favourite of King Henry VIII. "
        "Accounts of what happened to the ship vary: while witnesses agree that she was not hit by the French, "
        "some maintain that she was outdated, overladen and sailing too low in the water, others that she was "
        "mishandled by undisciplined crew. What is undisputed, however, is that the Mary Rose sank into the "
        "Solent that day, taking at least 500 men with her. After the battle, attempts were made to recover the "
        "ship, but these failed."
    ),
    para(
        "The Mary Rose came to rest on the seabed, lying on her starboard (right) side at an angle of "
        "approximately 60 degrees. The hull (the body of the ship) acted as a trap for the sand and mud carried "
        "by Solent currents. As a result, the starboard side filled rapidly, leaving the exposed port (left) side "
        "to be eroded by marine organisms and mechanical degradation. Because of the way the ship sank, nearly "
        "all of the starboard half survived intact. During the seventeenth and eighteenth centuries, the entire "
        "site became covered with a layer of hard grey clay, which minimised further erosion."
    ),
    para(
        "Then, on 16 June 1836, some fishermen in the Solent found that their equipment was caught on an "
        "underwater obstruction, which turned out to be the Mary Rose. Diver John Deane happened to be exploring "
        "another sunken ship nearby, and the fishermen approached him, asking him to free their gear. Deane dived "
        "down, and found the equipment caught on a timber protruding slightly from the seabed. Exploring further, "
        "he uncovered several other timbers and a bronze gun. Deane continued diving on the site intermittently "
        "until 1840, recovering several more guns, two bows, various timbers, part of a pump and various other "
        "small finds. The Mary Rose then faded into obscurity for another hundred years."
    ),
    para(
        "But in 1965, military historian and amateur diver Alexander McKee, in conjunction with the British "
        "Sub-Aqua Club, initiated a project called 'Solent Ships'. While on paper this was a plan to examine a "
        "number of known wrecks in the Solent, what McKee really hoped for was to find the Mary Rose. Ordinary "
        "search techniques proved unsatisfactory, so McKee entered into collaboration with Harold E. Edgerton, "
        "professor of electrical engineering at the Massachusetts Institute of Technology. In 1967, Edgerton's "
        "side-scan sonar systems revealed a large, unusually shaped object, which McKee believed was the Mary Rose."
    ),
    para(
        "Further excavations revealed stray pieces of timber and an iron gun. But the climax to the operation came "
        "when, on 5 May 1971, part of the ship's frame was uncovered. McKee and his team now knew for certain that "
        "they had found the wreck, but were as yet unaware that it also housed a treasure trove of beautifully "
        "preserved artefacts. Interest in the project grew, and in 1979, The Mary Rose Trust was formed, with "
        "Prince Charles as its President and Dr Margaret Rule its Archaeological Director. The decision whether or "
        "not to salvage the wreck was not an easy one, although an excavation in 1978 had shown that it might be "
        "possible to raise the hull. While the original aim was to raise the hull if at all feasible, the operation "
        "was not given the go-ahead until January 1982, when all the necessary information was available."
    ),
    para(
        "An important factor in trying to salvage the Mary Rose was that the remaining hull was an open shell. This "
        "led to an important decision being taken: namely to carry out the lifting operation in three very distinct "
        "stages. The hull was attached to a lifting frame via a network of bolts and lifting wires. The problem of "
        "the hull being sucked back downwards into the mud was overcome by using 12 hydraulic jacks. These raised "
        "it a few centimetres over a period of several days, as the lifting frame rose slowly up its four legs. It "
        "was only when the hull was hanging freely from the lifting frame, clear of the seabed and the suction "
        "effect of the surrounding mud, that the salvage operation progressed to the second stage. In this stage, "
        "the lifting frame was fixed to a hook attached to a crane, and the hull was lifted completely clear of the "
        "seabed and transferred underwater into the lifting cradle. This required precise positioning to locate the "
        "legs into the 'stabbing guides' of the lifting cradle. The lifting cradle was designed to fit the hull using "
        "archaeological survey drawings, and was fitted with air bags to provide additional cushioning for the hull's "
        "delicate timber framework. The third and final stage was to lift the entire structure into the air, by which "
        "time the hull was also supported from below. Finally, on 11 October 1982, millions of people around the world "
        "held their breath as the timber skeleton of the Mary Rose was lifted clear of the water, ready to be returned "
        "home to Portsmouth."
    ),
]

EASTER = [
    para(
        "Easter Island, or Rapa Nui as it is known locally, is home to several hundred ancient human statues — the "
        "moai. After this remote Pacific island was settled by the Polynesians, it remained isolated for centuries. "
        "All the energy and resources that went into the moai — some of which are ten metres tall and weigh over "
        "7,000 kilos — came from the island itself. Yet when Dutch explorers landed in 1722, they met a Stone Age "
        "culture. The moai were carved with stone tools, then transported for many kilometres, without the use of "
        "animals or wheels, to massive stone platforms. The identity of the moai builders was in doubt until well into "
        "the twentieth century. Thor Heyerdahl, the Norwegian ethnographer and adventurer, thought the statues had "
        "been created by pre-Inca peoples from Peru. Bestselling Swiss author Erich von Daniken believed they were "
        "built by stranded extraterrestrials. Modern science — linguistic, archaeological and genetic evidence — has "
        "definitively proved the moai builders were Polynesians, but not how they moved their creations. Local folklore "
        "maintains that the statues walked, while researchers have tended to assume the ancestors dragged the statues "
        "somehow, using ropes and logs.",
        "A",
    ),
    para(
        "When the Europeans arrived, Rapa Nui was grassland, with only a few scrawny trees. In the 1970s and 1980s, "
        "though, researchers found pollen preserved in lake sediments, which proved the island had been covered in "
        "lush palm forests for thousands of years. Only after the Polynesians arrived did those forests disappear. "
        "US scientist Jared Diamond believes that the Rapanui people — descendants of Polynesian settlers — wrecked "
        "their own environment. They had unfortunately settled on an extremely fragile island — dry, cool, and too "
        "remote to be properly fertilised by windblown volcanic ash. When the islanders cleared the forests for "
        "firewood and farming, the forests didn't grow back. As trees became scarce and they could no longer construct "
        "wooden canoes for fishing, they ate birds. Soil erosion decreased their crop yields. Before Europeans arrived, "
        "the Rapanui had descended into civil war and cannibalism, he maintains. The collapse of their isolated "
        "civilisation, Diamond writes, is a 'worst-case scenario for what may lie ahead of us in our own future'.",
        "B",
    ),
    para(
        "The moai, he thinks, accelerated the self-destruction. Diamond interprets them as power displays by rival "
        "chieftains who, trapped on a remote little island, lacked other ways of asserting their dominance. They "
        "competed by building ever bigger figures. Diamond thinks they laid the moai on wooden sledges, hauled over "
        "log rails, but that required both a lot of wood and a lot of people. To feed the people, even more land had "
        "to be cleared. When the wood was gone and civil war began, the islanders began toppling the moai. By the "
        "nineteenth century none were standing.",
        "C",
    ),
    para(
        "Archaeologists Terry Hunt of the University of Hawaii and Carl Lipo of California State University agree that "
        "Easter Island lost its lush forests and that it was an 'ecological catastrophe' — but they believe the "
        "islanders themselves weren't to blame. And the moai certainly weren't. Archaeological excavations indicate "
        "that the Rapanui went to heroic efforts to protect the resources of their wind-lashed, infertile fields. They "
        "built thousands of circular stone windbreaks and gardened inside them, and used broken volcanic rocks to keep "
        "the soil moist. In short, Hunt and Lipo argue, the prehistoric Rapanui were pioneers of sustainable farming.",
        "D",
    ),
    para(
        "Hunt and Lipo contend that moai-building was an activity that helped keep the peace between islanders. They "
        "also believe that moving the moai required few people and no wood, because they were walked upright. On that "
        "issue, Hunt and Lipo say, archaeological evidence backs up Rapanui folklore. Recent experiments indicate that "
        "as few as 18 people could, with three strong ropes and a bit of practice, easily manoeuvre a 1,000 kg moai "
        "replica a few hundred metres. The figures' fat bellies tilted them forward, and a D-shaped base allowed "
        "handlers to roll and rock them side to side.",
        "E",
    ),
    para(
        "Moreover, Hunt and Lipo are convinced that the settlers were not wholly responsible for the loss of the "
        "island's trees. Archaeological finds of nuts from the extinct Easter Island palm show tiny grooves, made by "
        "the teeth of Polynesian rats. The rats arrived along with the settlers, and in just a few years, Hunt and "
        "Lipo calculate, they would have overrun the island. They would have prevented the reseeding of the "
        "slow-growing palm trees and thereby doomed Rapa Nui's forest, even without the settlers' campaign of "
        "deforestation. No doubt the rats ate birds' eggs too. Hunt and Lipo also see no evidence that Rapanui "
        "civilisation collapsed when the palm forest did. They think its population grew rapidly and then remained more "
        "or less stable until the arrival of the Europeans, who introduced deadly diseases to which islanders had no "
        "immunity. Then in the nineteenth century slave traders decimated the population, which shrivelled to 111 "
        "people by 1877.",
        "F",
    ),
    para(
        "Hunt and Lipo's vision, therefore, is one of an island populated by peaceful and ingenious moai builders and "
        "careful stewards of the land, rather than by reckless destroyers ruining their own environment and society. "
        "'Rather than a case of abject failure, Rapa Nui is an unlikely story of success', they claim. Whichever is "
        "the case, there are surely some valuable lessons which the world at large can learn from the story of Rapa Nui.",
        "G",
    ),
]

NEURO = [
    para(
        "An emerging discipline called neuroaesthetics is seeking to bring scientific objectivity to the study of art, "
        "and has already given us a better understanding of many masterpieces. The blurred imagery of Impressionist "
        "paintings seems to stimulate the brain's amygdala, for instance. Since the amygdala plays a crucial role in "
        "our feelings, that finding might explain why many people find these pieces so moving."
    ),
    para(
        "Could the same approach also shed light on abstract twentieth-century pieces, from Mondrian's geometrical "
        "blocks of colour, to Pollock's seemingly haphazard arrangements of splashed paint on canvas? Sceptics believe "
        "that people claim to like such works simply because they are famous. We certainly do have an inclination to "
        "follow the crowd. When asked to make simple perceptual decisions such as matching a shape to its rotated "
        "image, for example, people often choose a definitively wrong answer if they see others doing the same. It is "
        "easy to imagine that this mentality would have even more impact on a fuzzy concept like art appreciation, "
        "where there is no right or wrong answer."
    ),
    para(
        "Angelina Hawley-Dolan, of Boston College, Massachusetts, responded to this debate by asking volunteers to "
        "view pairs of paintings — either the creations of famous abstract artists or the doodles of infants, chimps "
        "and elephants. They then had to judge which they preferred. A third of the paintings were given no captions, "
        "while many were labelled incorrectly — volunteers might think they were viewing a chimp's messy brushstrokes "
        "when they were actually seeing an acclaimed masterpiece. In each set of trials, volunteers generally preferred "
        "the work of renowned artists, even when they believed it was by an animal or a child. It seems that the viewer "
        "can sense the artist's vision in paintings, even if they can't explain why."
    ),
    para(
        "Robert Pepperell, an artist based at Cardiff University, creates ambiguous works that are neither entirely "
        "abstract nor clearly representational. In one study, Pepperell and his collaborators asked volunteers to decide "
        "how 'powerful' they considered an artwork to be, and whether they saw anything familiar in the piece. The "
        "longer they took to answer these questions, the more highly they rated the piece under scrutiny, and the greater "
        "their neural activity. It would seem that the brain sees these images as puzzles, and the harder it is to "
        "decipher the meaning, the more rewarding is the moment of recognition."
    ),
    para(
        "And what about artists such as Mondrian, whose paintings consist exclusively of horizontal and vertical lines "
        "encasing blocks of colour? Mondrian's works are deceptively simple, but eye-tracking studies confirm that they "
        "are meticulously composed, and that simply rotating a piece radically changes the way we view it. With the "
        "originals, volunteers' eyes tended to stay longer on certain places in the image, but with the altered versions "
        "they would flit across a piece more rapidly. As a result, the volunteers considered the altered versions less "
        "pleasurable when they later rated the work."
    ),
    para(
        "In a similar study, Oshin Vartanian of Toronto University asked volunteers to compare original paintings with "
        "ones which he had altered by moving objects around within the frame. He found that almost everyone preferred "
        "the original, whether it was a Van Gogh still life or an abstract by Miro. Vartanian also found that changing "
        "the composition of the paintings reduced activation in those brain areas linked with meaning and interpretation."
    ),
    para(
        "In another experiment, Alex Forsythe of the University of Liverpool analysed the visual intricacy of different "
        "pieces of art, and her results suggest that many artists use a key level of detail to please the brain. Too "
        "little and the work is boring, but too much results in a kind of 'perceptual overload' according to Forsythe. "
        "What's more, appealing pieces both abstract and representational, show signs of 'fractals' — repeated motifs "
        "recurring in different scales. Fractals are common throughout nature, for example in the shapes of mountain "
        "peaks or the branches of trees. It is possible that our visual system, which evolved in the great outdoors, "
        "finds it easier to process such patterns."
    ),
    para(
        "It is also intriguing that the brain appears to process movement when we see a handwritten letter, as if we "
        "are replaying the writer's moment of creation. This has led some to wonder whether Pollock's works feel so "
        "dynamic because the brain reconstructs the energetic actions the artist used as he painted. This may be down "
        "to our brain's 'mirror neurons', which are known to mimic others' actions. The hypothesis will need to be "
        "thoroughly tested, however. It might even be the case that we could use neuroaesthetic studies to understand "
        "the longevity of some pieces of artwork. While the fashions of the time might shape what is currently popular, "
        "works that are best adapted to our visual system may be the most likely to linger once the trends of previous "
        "generations have been forgotten."
    ),
    para(
        "It's still early days for the field of neuroaesthetics — and these studies are probably only a taste of what "
        "is to come. It would, however, be foolish to reduce art appreciation to a set of scientific laws. We shouldn't "
        "underestimate the importance of the style of a particular artist, their place in history and the artistic "
        "environment of their time. Abstract art offers both a challenge and the freedom to play with different "
        "interpretations. In some ways, it's not so different to science, where we are constantly looking for systems "
        "and decoding meaning so that we can view and appreciate the world in a new way."
    ),
]


def rebuild_test2(t: dict) -> dict:
    date_choices = choices(
        [
            ("A", "1836"),
            ("B", "1840"),
            ("C", "1965"),
            ("D", "1967"),
            ("E", "1971"),
            ("F", "1979"),
            ("G", "1982"),
        ]
    )
    heading_choices = choices(
        [
            ("i", "Evidence of innovative environment management practices"),
            ("ii", "An undisputed answer to a question about the moai"),
            ("iii", "The future of the moai statues"),
            ("iv", "A theory which supports a local belief"),
            ("v", "The future of Easter Island"),
            ("vi", "Two opposing views about the Rapanui people"),
            ("vii", "Destruction outside the inhabitants' control"),
            ("viii", "How the statues made a situation worse"),
            ("ix", "Diminishing food resources"),
        ]
    )
    multi_25 = choices(
        [
            ("A", "the period when the moai were created"),
            ("B", "how the moai were transported"),
            ("C", "the impact of the moai on Rapanui society"),
            ("D", "how the moai were carved"),
            ("E", "the origins of the people who made the moai"),
        ]
    )
    art_bank = choices(
        [
            ("A", "interpretation"),
            ("B", "complexity"),
            ("C", "emotions"),
            ("D", "movements"),
            ("E", "skill"),
            ("F", "layout"),
            ("G", "concern"),
            ("H", "images"),
        ]
    )

    t["reading"] = [
        {
            "number": 1,
            "title": "Raising the Mary Rose",
            "paragraphs": MARY_ROSE,
            "questionRange": [1, 13],
            "groups": [
                {
                    "range": [1, 4],
                    "type": "true_false_not_given",
                    "instructions": (
                        "Questions 1–4\nDo the following statements agree with the information given in Reading Passage 1?\n"
                        "In boxes 1–4 on your answer sheet, write\nTRUE if the statement agrees with the information\n"
                        "FALSE if the statement contradicts the information\nNOT GIVEN if there is no information on this"
                    ),
                    "items": items_range(
                        1,
                        4,
                        [
                            "There is some doubt about what caused the Mary Rose to sink.",
                            "The Mary Rose was the only ship to sink in the battle of 19 July 1545.",
                            "Most of one side of the Mary Rose lay undamaged under the sea.",
                            "Alexander McKee knew that the wreck would contain many valuable historical objects.",
                        ],
                    ),
                },
                {
                    "range": [5, 8],
                    "type": "matching_features",
                    "instructions": (
                        "Questions 5–8\nLook at the following statements (Questions 5–8) and the list of dates below.\n"
                        "Match each statement with the correct date, A–G.\nWrite the correct letter, A–G, in boxes 5–8 on your answer sheet."
                    ),
                    "choices": date_choices,
                    "items": items_range(
                        5,
                        8,
                        [
                            "A search for the Mary Rose was launched.",
                            "One person's exploration of the Mary Rose site stopped.",
                            "It was agreed that the hull of the Mary Rose should be raised.",
                            "The site of the Mary Rose was found by chance.",
                        ],
                    ),
                },
                {
                    "range": [9, 13],
                    "type": "diagram_labeling",
                    "instructions": (
                        "Questions 9–13\nLabel the diagram below.\nChoose NO MORE THAN TWO WORDS from the passage for each answer.\n"
                        "Write your answers in boxes 9–13 on your answer sheet."
                    ),
                    "wordLimit": "NO MORE THAN TWO WORDS",
                    "context": (
                        "Raising the hull of the Mary Rose: Stages one and two\n\n"
                        "9_____ attached to legs / hull of ship\n"
                        "10_____ prevent hull being sucked into mud\n"
                        "legs are placed into 11_____\n"
                        "hull is lowered into 12_____\n"
                        "13_____ used as extra protection for the hull"
                    ),
                    "items": items_range(
                        9,
                        13,
                        [
                            "_____ attached to legs / hull of ship",
                            "_____ prevent hull being sucked into mud",
                            "legs are placed into _____",
                            "hull is lowered into _____",
                            "_____ used as extra protection for the hull",
                        ],
                    ),
                },
            ],
        },
        {
            "number": 2,
            "title": "What destroyed the civilisation of Easter Island?",
            "paragraphs": EASTER,
            "questionRange": [14, 26],
            "groups": [
                {
                    "range": [14, 20],
                    "type": "matching_headings",
                    "instructions": (
                        "Questions 14–20\nReading Passage 2 has seven paragraphs, A–G.\n"
                        "Choose the correct heading for each paragraph from the list of headings below.\n"
                        "Write the correct number, i–ix, in boxes 14–20 on your answer sheet."
                    ),
                    "choices": heading_choices,
                    "items": items_range(
                        14,
                        20,
                        [f"Paragraph {L}" for L in "ABCDEFG"],
                    ),
                },
                {
                    "range": [21, 24],
                    "type": "summary_completion",
                    "instructions": (
                        "Questions 21–24\nComplete the summary below.\nChoose ONE WORD ONLY from the passage for each answer.\n"
                        "Write your answers in boxes 21–24 on your answer sheet."
                    ),
                    "wordLimit": "ONE WORD ONLY",
                    "context": (
                        "Jared Diamond's View\n\n"
                        "Diamond believes that the Polynesian settlers on Rapa Nui destroyed its forests, cutting down "
                        "its trees for fuel and clearing land for 21_____. Twentieth-century discoveries of pollen prove "
                        "that Rapa Nui had once been covered in palm forests, which had turned into grassland by the time "
                        "the Europeans arrived on the island. When the islanders were no longer able to build the 22_____ "
                        "they needed to go fishing, they began using the island's 23_____ as a food source, according to "
                        "Diamond. Diamond also claims that the moai were built to show the power of the island's "
                        "chieftains, and that the methods of transporting the statues needed not only a great number of "
                        "people, but also a great deal of 24_____."
                    ),
                    "items": items_range(
                        21,
                        24,
                        [
                            "clearing land for 21_____",
                            "build the 22_____ they needed to go fishing",
                            "using the island's 23_____ as a food source",
                            "a great deal of 24_____",
                        ],
                    ),
                },
                {
                    "range": [25, 26],
                    "type": "multiple_choice_multi",
                    "instructions": (
                        "Questions 25 and 26\nChoose TWO letters, A–E.\n"
                        "Write the correct letters in boxes 25 and 26 on your answer sheet.\n\n"
                        "On what points do Hunt and Lipo disagree with Diamond?"
                    ),
                    "choices": multi_25,
                    "items": items_range(
                        25,
                        26,
                        [
                            "On what points do Hunt and Lipo disagree with Diamond? (first answer)",
                            "On what points do Hunt and Lipo disagree with Diamond? (second answer)",
                        ],
                        multi_25,
                    ),
                },
            ],
        },
        {
            "number": 3,
            "title": "Neuroaesthetics",
            "paragraphs": NEURO,
            "questionRange": [27, 40],
            "groups": [
                {
                    "range": [27, 30],
                    "type": "multiple_choice",
                    "instructions": (
                        "Questions 27–30\nChoose the correct letter, A, B, C or D.\n"
                        "Write the correct letter in boxes 27–30 on your answer sheet."
                    ),
                    "items": [
                        {
                            "number": 27,
                            "prompt": "In the second paragraph, the writer refers to a shape-matching test in order to illustrate",
                            "options": choices(
                                [
                                    ("A", "the subjective nature of art appreciation."),
                                    ("B", "the reliance of modern art on abstract forms."),
                                    ("C", "our tendency to be influenced by the opinions of others."),
                                    ("D", "a common problem encountered when processing visual data."),
                                ]
                            ),
                        },
                        {
                            "number": 28,
                            "prompt": "Angelina Hawley-Dolan's findings indicate that people",
                            "options": choices(
                                [
                                    ("A", "mostly favour works of art which they know well."),
                                    ("B", "hold fixed ideas about what makes a good work of art."),
                                    ("C", "are often misled by their initial expectations of a work of art."),
                                    ("D", "have the ability to perceive the intention behind works of art."),
                                ]
                            ),
                        },
                        {
                            "number": 29,
                            "prompt": "Results of studies involving Robert Pepperell's pieces suggest that people",
                            "options": choices(
                                [
                                    ("A", "can appreciate a painting without fully understanding it."),
                                    ("B", "find it satisfying to work out what a painting represents."),
                                    ("C", "vary widely in the time they spend looking at paintings."),
                                    ("D", "generally prefer representational art to abstract art."),
                                ]
                            ),
                        },
                        {
                            "number": 30,
                            "prompt": "What do the experiments described in the fifth paragraph suggest about the paintings of Mondrian?",
                            "options": choices(
                                [
                                    ("A", "They are more carefully put together than they appear."),
                                    ("B", "They can be interpreted in a number of different ways."),
                                    ("C", "They challenge our assumptions about shape and colour."),
                                    ("D", "They are easier to appreciate than many other abstract works."),
                                ]
                            ),
                        },
                    ],
                },
                {
                    "range": [31, 33],
                    "type": "summary_completion",
                    "instructions": (
                        "Questions 31–33\nComplete the summary using the list of words, A–H, below.\n"
                        "Write the correct letters, A–H, in boxes 31–33 on your answer sheet."
                    ),
                    "choices": art_bank,
                    "context": (
                        "Art and the Brain\n\n"
                        "The discipline of neuroaesthetics aims to bring scientific objectivity to the study of art. "
                        "Neurological studies of the brain, for example, demonstrate the impact which Impressionist "
                        "paintings have on our 31_____. Alex Forsythe of the University of Liverpool believes many "
                        "artists give their works the precise degree of 32_____ which most appeals to the viewer's brain. "
                        "She also observes that pleasing works of art often contain certain repeated 33_____ which occur "
                        "frequently in the natural world."
                    ),
                    "items": items_range(
                        31,
                        33,
                        [
                            "impact which Impressionist paintings have on our 31_____",
                            "precise degree of 32_____ which most appeals to the viewer's brain",
                            "certain repeated 33_____ which occur frequently in the natural world",
                        ],
                    ),
                },
                {
                    "range": [34, 39],
                    "type": "yes_no_not_given",
                    "instructions": (
                        "Questions 34–39\nDo the following statements agree with the views of the writer in Reading Passage 3?\n"
                        "In boxes 34–39 on your answer sheet, write\nYES if the statement agrees with the views of the writer\n"
                        "NO if the statement contradicts the views of the writer\nNOT GIVEN if there is no information on this"
                    ),
                    "items": items_range(
                        34,
                        39,
                        [
                            "Forsythe's findings contradicted previous beliefs on the function of 'fractals' in art.",
                            "Certain ideas regarding the link between 'mirror neurons' and art appreciation require further verification.",
                            "People's taste in paintings depends entirely on the current artistic trends of the period.",
                            "Scientists should seek to define the precise rules which govern people's reactions to works of art.",
                            "Art appreciation should always involve taking into consideration the cultural context in which an artist worked.",
                            "It is easier to find meaning in the field of science than in that of art.",
                        ],
                    ),
                },
                {
                    "range": [40, 40],
                    "type": "multiple_choice",
                    "instructions": (
                        "Question 40\nChoose the correct letter, A, B, C or D.\n"
                        "Write the correct letter in box 40 on your answer sheet."
                    ),
                    "items": [
                        {
                            "number": 40,
                            "prompt": "What would be the most appropriate subtitle for the article?",
                            "options": choices(
                                [
                                    ("A", "Some scientific insights into how the brain responds to abstract art"),
                                    ("B", "Recent studies focusing on the neural activity of abstract artists"),
                                    ("C", "A comparison of the neurological bases of abstract and representational art"),
                                    ("D", "How brain research has altered public opinion about abstract art"),
                                ]
                            ),
                        }
                    ],
                },
            ],
        },
    ]

    # Listening multi: copy choices → item options; add S3 MCQ options
    s2 = t["listening"][1]
    for g in s2["groups"]:
        if g["type"] == "multiple_choice_multi":
            # fix D text for Q11-12 if needed
            if g["range"] == [11, 12]:
                g["choices"] = choices(
                    [
                        ("A", "Some rooms now have a different use."),
                        ("B", "A different type of seating has been installed."),
                        ("C", "An elevator has been installed."),
                        ("D", "The outside of the building has been repaired."),
                        ("E", "Extra seats have been added."),
                    ]
                )
                g["items"] = items_range(
                    11,
                    12,
                    [
                        "Which TWO changes have been made so far during the refurbishment of the theatre? (first)",
                        "Which TWO changes have been made so far during the refurbishment of the theatre? (second)",
                    ],
                    g["choices"],
                )
            elif g["range"] == [13, 14]:
                g["choices"] = choices(
                    [
                        ("A", "rooms for hire"),
                        ("B", "backstage tours"),
                        ("C", "hire of costumes"),
                        ("D", "a bookshop"),
                        ("E", "a café"),
                    ]
                )
                g["items"] = items_range(
                    13,
                    14,
                    [
                        "Which TWO facilities does the theatre currently offer to the public? (first)",
                        "Which TWO facilities does the theatre currently offer to the public? (second)",
                    ],
                    g["choices"],
                )
            elif g["range"] == [15, 16]:
                g["choices"] = choices(
                    [
                        ("A", "sound"),
                        ("B", "acting"),
                        ("C", "making puppets"),
                        ("D", "make-up"),
                        ("E", "lighting"),
                    ]
                )
                g["items"] = items_range(
                    15,
                    16,
                    [
                        "Which TWO workshops does the theatre currently offer? (first)",
                        "Which TWO workshops does the theatre currently offer? (second)",
                    ],
                    g["choices"],
                )
            else:
                copy_choices_to_items(g)

    s3_mcq_opts = {
        21: choices(
            [
                ("A", "factors affecting where organisms live"),
                ("B", "the need to preserve endangered species"),
                ("C", "techniques for classifying different organisms"),
            ]
        ),
        22: choices(
            [
                ("A", "string"),
                ("B", "a compass"),
                ("C", "a ruler"),
            ]
        ),
        23: choices(
            [
                ("A", "the order in which information is given."),
                ("B", "the way the information is divided up."),
                ("C", "the amount of information provided."),
            ]
        ),
        24: choices(
            [
                ("A", "It provided accurate results."),
                ("B", "It was simple to carry out."),
                ("C", "It required special equipment."),
            ]
        ),
        25: choices(
            [
                ("A", "She chose the wrong scale."),
                ("B", "She stood in the wrong place."),
                ("C", "She did it at the wrong time."),
            ]
        ),
        26: choices(
            [
                ("A", "scan it onto a computer"),
                ("B", "check it using photographs"),
                ("C", "add information from the internet"),
            ]
        ),
    }
    s3_prompts = {
        21: "What do the students agree should be included in their aims?",
        22: "What equipment did they forget to take on the Field Trip?",
        23: "In Helen's procedure section, Colin suggests a change in",
        24: "What do they say about the method they used to measure wave speed?",
        25: "What mistake did Helen make when first drawing the map?",
        26: "What do they decide to do next with their map?",
    }
    for g in t["listening"][2]["groups"]:
        if g["type"] == "multiple_choice" and g["range"] == [21, 26]:
            g["instructions"] = (
                "Questions 21–26\nChoose the correct letter, A, B or C.\n\nRocky Bay field trip"
            )
            g["items"] = [
                {"number": n, "prompt": s3_prompts[n], "options": s3_mcq_opts[n]} for n in range(21, 27)
            ]
        elif g["type"] == "multiple_choice_multi":
            if g["range"] == [27, 28]:
                g["choices"] = choices(
                    [
                        ("A", "lack of water"),
                        ("B", "strong winds"),
                        ("C", "lack of food"),
                        ("D", "high temperatures"),
                        ("E", "large waves"),
                    ]
                )
                g["items"] = items_range(
                    27,
                    28,
                    [
                        "Which TWO problems affecting organisms in the splash zone are mentioned? (first)",
                        "Which TWO problems affecting organisms in the splash zone are mentioned? (second)",
                    ],
                    g["choices"],
                )
            elif g["range"] == [29, 30]:
                g["choices"] = choices(
                    [
                        ("A", "inaccurate records of the habitat of organisms"),
                        ("B", "influence on behaviour of organisms by observer"),
                        ("C", "incorrect identification of some organisms"),
                        ("D", "making generalisations from a small sample"),
                        ("E", "missing some organisms when counting"),
                    ]
                )
                g["items"] = items_range(
                    29,
                    30,
                    [
                        "Which TWO reasons for possible error will they include in their report? (first)",
                        "Which TWO reasons for possible error will they include in their report? (second)",
                    ],
                    g["choices"],
                )
            else:
                copy_choices_to_items(g)

    return t


# ──────────────────────────── Test 3 ────────────────────────────

SILK = [
    para(
        "Silk is a fine, smooth material produced from the cocoons – soft protective shells – that are made by "
        "mulberry silkworms (insect larvae). Legend has it that it was Lei Tzu, wife of the Yellow Emperor, ruler of "
        "China in about 3000 BC, who discovered silkworms. One account of the story goes that as she was taking a walk "
        "in her husband's gardens, she discovered that silkworms were responsible for the destruction of several "
        "mulberry trees. She collected a number of cocoons and sat down to have a rest. It just so happened that while "
        "she was sipping some tea, one of the cocoons that she had collected landed in the hot tea and started to "
        "unravel into a fine thread. Lei Tzu found that she could wind this thread around her fingers. Subsequently, "
        "she persuaded her husband to allow her to rear silkworms on a grove of mulberry trees. She also devised a "
        "special reel to draw the fibres from the cocoon into a single thread so that they would be strong enough to "
        "be woven into fabric. While it is unknown just how much of this is true, it is certainly known that silk "
        "cultivation has existed in China for several millennia."
    ),
    para(
        "Originally, silkworm farming was solely restricted to women, and it was they who were responsible for the "
        "growing, harvesting and weaving. Silk quickly grew into a symbol of status, and originally, only royalty were "
        "entitled to have clothes made of silk. The rules were gradually relaxed over the years until finally during "
        "the Qing Dynasty (1644–1911 AD), even peasants, the lowest caste, were also entitled to wear silk. Sometime "
        "during the Han Dynasty (206 BC–220 AD), silk was so prized that it was also used as a unit of currency. "
        "Government officials were paid their salary in silk, and farmers paid their taxes in grain and silk. Silk was "
        "also used as diplomatic gifts by the emperor. Fishing lines, bowstrings, musical instruments and paper were "
        "all made using silk. The earliest indication of silk paper being used was discovered in the tomb of a noble "
        "who is estimated to have died around 168 AD."
    ),
    para(
        "Demand for this exotic fabric eventually created the lucrative trade route now known as the Silk Road, taking "
        "silk westward and bringing gold, silver and wool to the East. It was named the Silk Road after its most "
        "precious commodity, which was considered to be worth more than gold. The Silk Road stretched over 6,000 "
        "kilometres from Eastern China to the Mediterranean Sea, following the Great Wall of China, climbing the Pamir "
        "mountain range, crossing modern-day Afghanistan and going on to the Middle East, with a major trading market "
        "in Damascus. From there, the merchandise was shipped across the Mediterranean Sea. Few merchants travelled "
        "the entire route; goods were handled mostly by a series of middlemen."
    ),
    para(
        "With the mulberry silkworm being native to China, the country was the world's sole producer of silk for many "
        "hundreds of years. The secret of silk-making eventually reached the rest of the world via the Byzantine "
        "Empire, which ruled over the Mediterranean region of southern Europe, North Africa and the Middle East during "
        "the period 330–1453 AD. According to another legend, monks working for the Byzantine emperor Justinian "
        "smuggled silkworm eggs to Constantinople (Istanbul in modern-day Turkey) in 550 AD, concealed inside hollow "
        "bamboo walking canes. The Byzantines were as secretive as the Chinese, however, and for many centuries the "
        "weaving and trading of silk fabric was a strict imperial monopoly. Then in the seventh century, the Arabs "
        "conquered Persia, capturing their magnificent silks in the process. Silk production thus spread through "
        "Africa, Sicily and Spain as the Arabs swept through these lands. Andalusia in southern Spain was Europe's "
        "main silk-producing centre in the tenth century. By the thirteenth century, however, Italy had become "
        "Europe's leader in silk production and export. Venetian merchants traded extensively in silk and encouraged "
        "silk growers to settle in Italy. Even now, silk processed in the province of Como in northern Italy enjoys "
        "an esteemed reputation."
    ),
    para(
        "The nineteenth century and industrialisation saw the downfall of the European silk industry. Cheaper Japanese "
        "silk, trade in which was greatly facilitated by the opening of the Suez Canal, was one of the many factors "
        "driving the trend. Then in the twentieth century, new manmade fibres, such as nylon, started to be used in "
        "what had traditionally been silk products, such as stockings and parachutes. The two world wars, which "
        "interrupted the supply of raw material from Japan, also stifled the European silk industry. After the Second "
        "World War, Japan's silk production was restored, with improved production and quality of raw silk. Japan was "
        "to remain the world's biggest producer of raw silk, and practically the only major exporter of raw silk, until "
        "the 1970s. However, in more recent decades, China has gradually recaptured its position as the world's biggest "
        "producer and exporter of raw silk and silk yarn. Today, around 125,000 metric tons of silk are produced in the "
        "world, and almost two thirds of that production takes place in China."
    ),
]

MIGRATIONS = [
    para(
        "Animal migration, however it is defined, is far more than just the movement of animals. It can loosely be "
        "described as travel that takes place at regular intervals – often in an annual cycle – that may involve many "
        "members of a species, and is rewarded only after a long journey. It suggests inherited instinct. The biologist "
        "Hugh Dingle has identified five characteristics that apply, in varying degrees and combinations, to all "
        "migrations. They are prolonged movements that carry animals outside familiar habitats; they tend to be linear, "
        "not zigzaggy; they involve special behaviours concerning preparation (such as overfeeding) and arrival; they "
        "demand special allocations of energy. And one more: migrating animals maintain an intense attentiveness to the "
        "greater mission, which keeps them undistracted by temptations and undeterred by challenges that would turn "
        "other animals aside."
    ),
    para(
        "An arctic tern, on its 20,000 km flight from the extreme south of South America to the Arctic circle, will "
        "take no notice of a nice smelly herring offered from a bird-watcher's boat along the way. While local gulls "
        "will dive voraciously for such handouts, the tern flies on. Why? The arctic tern resists distraction because "
        "it is driven at that moment by an instinctive sense of something we humans find admirable: larger purpose. "
        "In other words, it is determined to reach its destination. The bird senses that it can eat, rest and mate "
        "later. Right now it is totally focused on the journey; its undivided intent is arrival. Reaching some gravelly "
        "coastline in the Arctic, upon which other arctic terns have converged, will serve its larger purpose as shaped "
        "by evolution: finding a place, a time, and a set of circumstances in which it can successfully hatch and rear "
        "offspring."
    ),
    para(
        "But migration is a complex issue, and biologists define it differently, depending in part on what sorts of "
        "animals they study. Joel Berger, of the University of Montana, who works on the American pronghorn and other "
        "large terrestrial mammals, prefers what he calls a simple, practical definition suited to his beasts: "
        "'movements from a seasonal home area away to another home area and back again'. Generally the reason for such "
        "seasonal back-and-forth movement is to seek resources that aren't available within a single area year-round."
    ),
    para(
        "But daily vertical movements by zooplankton in the ocean – upward by night to seek food, downward by day to "
        "escape predators – can also be considered migration. So can the movement of aphids when, having depleted the "
        "young leaves on one food plant, their offspring then fly onward to a different host plant, with no one aphid "
        "ever returning to where it started."
    ),
    para(
        "Dingle is an evolutionary biologist who studies insects. His definition is more intricate than Berger's, "
        "citing those five features that distinguish migration from other forms of movement. They allow for the fact "
        "that, for example, aphids will become sensitive to blue light (from the sky) when it's time for takeoff on "
        "their big journey, and sensitive to yellow light (reflected from tender young leaves) when it's appropriate "
        "to land. Birds will fatten themselves with heavy feeding in advance of a long migrational flight. The value "
        "of his definition, Dingle argues, is that it focuses attention on what the phenomenon of wildebeest migration "
        "shares with the phenomenon of the aphids, and therefore helps guide researchers towards understanding how "
        "evolution has produced them all."
    ),
    para(
        "Human behaviour, however, is having a detrimental impact on animal migration. The pronghorn, which resembles "
        "an antelope, though they are unrelated, is the fastest land mammal of the New World. One population, which "
        "spends the summer in the mountainous Grand Teton National Park of the western USA, follows a narrow route from "
        "its summer range in the mountains, across a river, and down onto the plains. Here they wait out the frozen "
        "months, feeding mainly on sagebrush blown clear of snow. These pronghorn are notable for the invariance of "
        "their migration route and the severity of its constriction at three bottlenecks. If they can't pass through "
        "each of the three during their spring migration, they can't reach their bounty of summer grazing; if they "
        "can't pass through again in autumn, escaping south onto those windblown plains, they are likely to die trying "
        "to overwinter in the deep snow. Pronghorn, dependent on distance vision and speed to keep safe from predators, "
        "traverse high, open shoulders of land, where they can see and run. At one of the bottlenecks, forested hills "
        "rise to form a V, leaving a corridor of open ground only about 150 metres wide, filled with private homes. "
        "Increasing development is leading toward a crisis for the pronghorn, threatening to choke off their passageway."
    ),
    para(
        "Conservation scientists, along with some biologists and land managers within the USA's National Park Service "
        "and other agencies, are now working to preserve migrational behaviours, not just species and habitats. A "
        "National Forest has recognised the path of the pronghorn, much of which passes across its land, as a protected "
        "migration corridor. But neither the Forest Service nor the Park Service can control what happens on private "
        "land at a bottleneck. And with certain other migrating species, the challenge is complicated further – by "
        "vastly greater distances traversed, more jurisdictions, more borders, more dangers along the way. We will "
        "require wisdom and resoluteness to ensure that migrating species can continue their journeying a while longer."
    ),
]

PREFACE = [
    para(
        "Occasionally, in some difficult musical compositions, there are beautiful, but easy parts – parts so simple a "
        "beginner could play them. So it is with mathematics as well. There are some discoveries in advanced mathematics "
        "that do not depend on specialized knowledge, not even on algebra, geometry, or trigonometry. Instead they may "
        "involve, at most, a little arithmetic, such as 'the sum of two odd numbers is even', and common sense. Each of "
        "the eight chapters in this book illustrates this phenomenon. Anyone can understand every step in the reasoning. "
        "The thinking in each chapter uses at most only elementary arithmetic, and sometimes not even that. Thus all "
        "readers will have the chance to participate in a mathematical experience, to appreciate the beauty of "
        "mathematics, and to become familiar with its logical, yet intuitive, style of thinking.",
        "A",
    ),
    para(
        "One of my purposes in writing this book is to give readers who haven't had the opportunity to see and enjoy "
        "real mathematics the chance to appreciate the mathematical way of thinking. I want to reveal not only some of "
        "the fascinating discoveries, but, more importantly, the reasoning behind them. In that respect, this book "
        "differs from most books on mathematics written for the general public. Some present the lives of colorful "
        "mathematicians. Others describe important applications of mathematics. Yet others go into mathematical "
        "procedures, but assume that the reader is adept in using algebra.",
        "B",
    ),
    para(
        "I hope this book will help bridge that notorious gap that separates the two cultures: the humanities and the "
        "sciences, or should I say the right brain (intuitive) and the left brain (analytical, numerical). As the "
        "chapters will illustrate, mathematics is not restricted to the analytical and numerical; intuition plays a "
        "significant role. The alleged gap can be narrowed or completely overcome by anyone, in part because each of us "
        "is far from using the full capacity of either side of the brain. To illustrate our human potential, I cite a "
        "structural engineer who is an artist, an electrical engineer who is an opera singer, an opera singer who "
        "published mathematical research, and a mathematician who publishes short stories.",
        "C",
    ),
    para(
        "Other scientists have written books to explain their fields to non-scientists, but have necessarily had to "
        "omit the mathematics, although it provides the foundation of their theories. The reader must remain a "
        "tantalized spectator rather than an involved participant, since the appropriate language for describing the "
        "details in much of science is mathematics, whether the subject is expanding universe, subatomic particles, or "
        "chromosomes. Though the broad outline of a scientific theory can be sketched intuitively, when a part of the "
        "physical universe is finally understood, its description often looks like a page in a mathematics text.",
        "D",
    ),
    para(
        "Still, the non-mathematical reader can go far in understanding mathematical reasoning. This book presents the "
        "details that illustrate the mathematical style of thinking, which involves sustained, step-by-step analysis, "
        "experiments, and insights. You will turn these pages much more slowly than when reading a novel or a newspaper. "
        "It may help to have a pencil and paper ready to check claims and carry out experiments.",
        "E",
    ),
    para(
        "As I wrote, I kept in mind two types of readers: those who enjoyed mathematics until they were turned off by "
        "an unpleasant episode, usually around fifth grade, and mathematics aficionados, who will find much that is new "
        "throughout the book. This book also serves readers who simply want to sharpen their analytical skills. Many "
        "careers, such as law and medicine, require extended, precise analysis. Each chapter offers practice in following "
        "a sustained and closely argued line of thought. That mathematics can develop this skill is shown by these two "
        "testimonials:",
        "F",
    ),
    para(
        "A physician wrote, 'The discipline of analytical thought processes [in mathematics] prepared me extremely well "
        "for medical school. In medicine one is faced with a problem which must be thoroughly analyzed before a solution "
        "can be found. The process is similar to doing mathematics.' A lawyer made the same point, 'Although I had no "
        "background in law – not even one political science course – I did well at one of the best law schools. I "
        "attribute much of my success there to having learned, through the study of mathematics, and, in particular, "
        "theorems, how to analyze complicated principles. Lawyers who have studied mathematics can master the legal "
        "principles in a way that most others cannot.' I hope you will share my delight in watching as simple, even "
        "naive, questions lead to remarkable solutions and purely theoretical discoveries find unanticipated applications.",
        "G",
    ),
]


def rebuild_test3(t: dict) -> dict:
    endings = choices(
        [
            ("A", "be discouraged by difficulties."),
            ("B", "travel on open land where they can look out for predators."),
            ("C", "eat more than they need for immediate purposes."),
            ("D", "be repeated daily."),
            ("E", "ignore distractions."),
            ("F", "be governed by the availability of water."),
            ("G", "follow a straight line."),
        ]
    )
    t["reading"] = [
        {
            "number": 1,
            "title": "THE STORY OF SILK",
            "paragraphs": SILK,
            "questionRange": [1, 13],
            "groups": [
                {
                    "range": [1, 9],
                    "type": "note_completion",
                    "instructions": (
                        "Questions 1–9\nComplete the notes below.\nChoose ONE WORD ONLY from the passage for each answer.\n"
                        "Write your answers in boxes 1–9 on your answer sheet."
                    ),
                    "wordLimit": "ONE WORD ONLY",
                    "context": (
                        "THE STORY OF SILK\n\n"
                        "Early silk production in China\n"
                        "• Around 3000 BC, according to legend:\n"
                        "  – silkworm cocoon fell into emperor's wife's 1_____\n"
                        "  – emperor's wife invented a 2_____ to pull out silk fibres\n"
                        "• Only 3_____ were allowed to produce silk\n"
                        "• Only 4_____ were allowed to wear silk\n"
                        "• Silk used as a form of 5_____\n"
                        "  – e.g. farmers' taxes consisted partly of silk\n"
                        "• Silk used for many purposes\n"
                        "  – e.g. evidence found of 6_____ made from silk around 168 AD\n\n"
                        "Silk reaches rest of world\n"
                        "• Merchants use Silk Road to take silk westward and bring back 7_____ and precious metals\n"
                        "• 550 AD: 8_____ hide silkworm eggs in canes and take them to Constantinople\n"
                        "• Silk production spreads across Middle East and Europe\n"
                        "• 20th century: 9_____ and other manmade fibres cause decline in silk production"
                    ),
                    "items": items_range(
                        1,
                        9,
                        [
                            "silkworm cocoon fell into emperor's wife's 1_____",
                            "emperor's wife invented a 2_____ to pull out silk fibres",
                            "Only 3_____ were allowed to produce silk",
                            "Only 4_____ were allowed to wear silk",
                            "Silk used as a form of 5_____",
                            "evidence found of 6_____ made from silk around 168 AD",
                            "bring back 7_____ and precious metals",
                            "550 AD: 8_____ hide silkworm eggs in canes",
                            "20th century: 9_____ and other manmade fibres",
                        ],
                    ),
                },
                {
                    "range": [10, 13],
                    "type": "true_false_not_given",
                    "instructions": (
                        "Questions 10–13\nDo the following statements agree with the information in Reading Passage 1?\n"
                        "In boxes 10–13 on your answer sheet, write\nTRUE if the statement agrees with the information\n"
                        "FALSE if the statement contradicts the information\nNOT GIVEN if there is no information on this"
                    ),
                    "items": items_range(
                        10,
                        13,
                        [
                            "Gold was the most valuable material transported along the Silk Road.",
                            "Most tradesmen only went along certain sections of the Silk Road.",
                            "The Byzantines spread the practice of silk production across the West.",
                            "Silk yarn makes up the majority of silk currently exported from China.",
                        ],
                    ),
                },
            ],
        },
        {
            "number": 2,
            "title": "Great Migrations",
            "paragraphs": MIGRATIONS,
            "questionRange": [14, 26],
            "groups": [
                {
                    "range": [14, 18],
                    "type": "true_false_not_given",
                    "instructions": (
                        "Questions 14–18\nDo the following statements agree with the information given in Reading Passage 2?\n"
                        "In boxes 14–18 on your answer sheet, write\nTRUE if the statement agrees with the information\n"
                        "FALSE if the statement contradicts the information\nNOT GIVEN if there is no information on this"
                    ),
                    "items": items_range(
                        14,
                        18,
                        [
                            "Local gulls and migrating arctic terns behave in the same way when offered food.",
                            "Experts' definitions of migration tend to vary according to their area of study.",
                            "Very few experts agree that the movement of aphids can be considered migration.",
                            "Aphids' journeys are affected by changes in the light that they perceive.",
                            "Dingle's aim is to distinguish between the migratory behaviours of different species.",
                        ],
                    ),
                },
                {
                    "range": [19, 22],
                    "type": "matching_sentence_endings",
                    "instructions": (
                        "Questions 19–22\nComplete each sentence with the correct ending, A–G, below.\n"
                        "Write the correct letter, A–G, in boxes 19–22 on your answer sheet."
                    ),
                    "choices": endings,
                    "items": items_range(
                        19,
                        22,
                        [
                            "According to Dingle, migratory routes are likely to",
                            "To prepare for migration, animals are likely to",
                            "During migration, animals are unlikely to",
                            "Arctic terns illustrate migrating animals' ability to",
                        ],
                    ),
                },
                {
                    "range": [23, 26],
                    "type": "summary_completion",
                    "instructions": (
                        "Questions 23–26\nComplete the summary below.\nChoose ONE WORD ONLY from the passage for each answer.\n"
                        "Write your answers in boxes 23–26 on your answer sheet."
                    ),
                    "wordLimit": "ONE WORD ONLY",
                    "context": (
                        "The migration of pronghorns\n\n"
                        "Pronghorns rely on their eyesight and 23_____ to avoid predators. One particular population's "
                        "summer habitat is a national park, and their winter home is on the 24_____, where they go to "
                        "avoid the danger presented by the snow at that time of year. However, their route between these "
                        "two areas contains three 25_____. One problem is the construction of new homes in a narrow "
                        "26_____ of land on the pronghorns' route."
                    ),
                    "items": items_range(
                        23,
                        26,
                        [
                            "rely on their eyesight and 23_____ to avoid predators",
                            "their winter home is on the 24_____",
                            "their route between these two areas contains three 25_____",
                            "construction of new homes in a narrow 26_____ of land",
                        ],
                    ),
                },
            ],
        },
        {
            "number": 3,
            "title": "Preface to 'How the other half thinks: Adventures in mathematical reasoning'",
            "paragraphs": PREFACE,
            "questionRange": [27, 40],
            "groups": [
                {
                    "range": [27, 34],
                    "type": "matching_information",
                    "instructions": (
                        "Questions 27–34\nReading Passage 3 has seven sections, A–G.\n"
                        "Which section contains the following information?\n"
                        "Write the correct letter, A–G, in boxes 27–34 on your answer sheet.\n"
                        "NB You may use any letter more than once."
                    ),
                    "items": items_range(
                        27,
                        34,
                        [
                            "a reference to books that assume a lack of mathematical knowledge",
                            "the way in which this is not a typical book about mathematics",
                            "personal examples of being helped by mathematics",
                            "examples of people who each had abilities that seemed incompatible",
                            "mention of different focuses of books about mathematics",
                            "a contrast between reading this book and reading other kinds of publication",
                            "a claim that the whole of the book is accessible to everybody",
                            "a reference to different categories of intended readers of this book",
                        ],
                    ),
                },
                {
                    "range": [35, 40],
                    "type": "sentence_completion",
                    "instructions": (
                        "Questions 35–40\nComplete the sentences below.\nChoose ONE WORD ONLY from the passage for each answer.\n"
                        "Write your answers in boxes 35–40 on your answer sheet."
                    ),
                    "wordLimit": "ONE WORD ONLY",
                    "items": items_range(
                        35,
                        40,
                        [
                            "Some areas of both music and mathematics are suitable for someone who is a 35_____.",
                            "It is sometimes possible to understand advanced mathematics using no more than a limited knowledge of 36_____.",
                            "The writer intends to show that mathematics requires 37_____ thinking, as well as analytical skills.",
                            "Some books written by 38_____ have had to leave out the mathematics that is central to their theories.",
                            "The writer advises non-mathematical readers to perform 39_____ while reading the book.",
                            "A lawyer found that studying 40_____ helped even more than other areas of mathematics in the study of law.",
                        ],
                    ),
                },
            ],
        },
    ]

    # Listening S1 MCQ 1-6
    s1_opts = {
        1: choices([("A", "10 am."), ("B", "10.30 am."), ("C", "2 pm.")]),
        2: choices([("A", "sculpture."), ("B", "painting."), ("C", "ceramics.")]),
        3: choices([("A", "in the morning"), ("B", "at lunchtime"), ("C", "in the evening")]),
        4: choices([("A", "in a museum"), ("B", "in a theatre"), ("C", "in a library")]),
        5: choices(
            [
                ("A", "Summer Pool."),
                ("B", "Charlesworth Bridge."),
                ("C", "Offord Marina."),
            ]
        ),
        6: choices(
            [
                ("A", "won a regional competition earlier this year."),
                ("B", "has represented the region in a national competition."),
                ("C", "has won several regional competitions."),
            ]
        ),
    }
    s1_prompts = {
        1: "The 'Family Welcome' event in the art gallery begins at",
        2: "The film that is now shown in the 'Family Welcome' event is about",
        3: "When do most of the free concerts take place?",
        4: "Where will the 4 pm concert of Latin American music take place?",
        5: "The boat race begins at",
        6: "One of the boat race teams",
    }
    for g in t["listening"][0]["groups"]:
        if g["type"] == "multiple_choice" and g["range"][0] == 1:
            g["instructions"] = (
                "Questions 1–6\nChoose the correct letter, A, B or C.\n\nFree activities in the Burnham area"
            )
            g["items"] = [
                {"number": n, "prompt": s1_prompts[n], "options": s1_opts[n]} for n in range(1, 7)
            ]
        if g["type"] == "sentence_completion":
            g["wordLimit"] = "ONE WORD ONLY"
            g["items"] = items_range(
                7,
                10,
                [
                    "Paxton is a good place for seeing rare 7_____ all year round.",
                    "This is a particularly good time for seeing certain unusual 8_____.",
                    "Visitors will be able to learn about 9_____ and then collect some.",
                    "Part of the 10_____ has been made suitable for swimming.",
                ],
            )

    s2_opts = {
        11: choices(
            [
                ("A", "The buses are old and uncomfortable."),
                ("B", "Fares have gone up too much."),
                ("C", "There are not so many bus routes."),
            ]
        ),
        12: choices(
            [
                ("A", "the construction of a bypass"),
                ("B", "the development of cycle paths"),
                ("C", "the banning of cars from certain streets"),
            ]
        ),
        13: choices(
            [
                ("A", "lack of parking spaces"),
                ("B", "lack of major retailers"),
                ("C", "lack of restaurants and cafés"),
            ]
        ),
        14: choices(
            [
                ("A", "There is no hospital."),
                ("B", "New medical practices are planned."),
                ("C", "The number of dentists is too low."),
            ]
        ),
        15: choices(
            [
                ("A", "manufacturing."),
                ("B", "services."),
                ("C", "education."),
            ]
        ),
    }
    s2_prompts = {
        11: "In Shona's opinion, why do fewer people use buses in Barford these days?",
        12: "What change in the road network is known to have benefited the town most?",
        13: "What is the problem affecting shopping in the town centre?",
        14: "What does Shona say about medical facilities in Barford?",
        15: "The largest number of people are employed in",
    }
    for g in t["listening"][1]["groups"]:
        if g["type"] == "multiple_choice":
            g["instructions"] = (
                "Questions 11–15\nChoose the correct letter, A, B or C.\n\nChanges in Barford over the last 50 years"
            )
            g["items"] = [
                {"number": n, "prompt": s2_prompts[n], "options": s2_opts[n]} for n in range(11, 16)
            ]
        if g["type"] in ("matching_information", "matching_features") or (
            g.get("range") == [16, 20]
        ):
            plans = choices(
                [
                    ("A", "It will move to a new location."),
                    ("B", "It will have its opening hours extended."),
                    ("C", "It will be refurbished."),
                    ("D", "It will be used for a different purpose."),
                    ("E", "It will have its opening hours reduced."),
                    ("F", "It will have new management."),
                    ("G", "It will be expanded."),
                ]
            )
            g["type"] = "matching_features"
            g["instructions"] = (
                "Questions 16–20\nWhat is planned for each of the following facilities?\n"
                "Choose FIVE answers from the box and write the correct letter, A–G, next to Questions 16–20."
            )
            g["choices"] = plans
            g["items"] = items_range(
                16,
                20,
                [
                    "railway station car park",
                    "cinema",
                    "indoor market",
                    "library",
                    "nature reserve",
                ],
            )

    return t


# ──────────────────────────── Test 4 ────────────────────────────

TWINS = [
    para(
        "To biomedical researchers all over the world, twins offer a precious opportunity to untangle the influence of "
        "genes and the environment – of nature and nurture. Because identical twins come from a single fertilized egg "
        "that splits into two, they share virtually the same genetic code. Any differences between them – one twin "
        "having younger looking skin, for example – must be due to environmental factors such as less time spent in the "
        "sun."
    ),
    para(
        "Alternatively, by comparing the experiences of identical twins with those of fraternal twins, who come from "
        "separate eggs and share on average half their DNA, researchers can quantify the extent to which our genes "
        "affect our lives. If identical twins are more similar to each other with respect to an ailment than fraternal "
        "twins are, then vulnerability to the disease must be rooted at least in part in heredity."
    ),
    para(
        "These two lines of research – studying the differences between identical twins to pinpoint the influence of "
        "environment, and comparing identical twins with fraternal ones to measure the role of inheritance – have been "
        "crucial to understanding the interplay of nature and nurture in determining our personalities, behavior, and "
        "vulnerability to disease."
    ),
    para(
        "The idea of using twins to measure the influence of heredity dates back to 1875, when the English scientist "
        "Francis Galton first suggested the approach (and coined the phrase 'nature and nurture'). But twin studies "
        "took a surprising twist in the 1980s, with the arrival of studies into identical twins who had been separated "
        "at birth and reunited as adults. Over two decades 137 sets of twins eventually visited Thomas Bouchard's lab "
        "in what became known as the Minnesota Study of Twins Reared Apart. Numerous tests were carried out on the "
        "twins, and they were each asked more than 15,000 questions."
    ),
    para(
        "Bouchard and his colleagues used this mountain of data to identify how far twins were affected by their "
        "genetic makeup. The key to their approach was a statistical concept called heritability. In broad terms, the "
        "heritability of a trait measures the extent to which differences among members of a population can be explained "
        "by differences in their genetics. And wherever Bouchard and other scientists looked, it seemed, they found the "
        "invisible hand of genetic influence helping to shape our lives."
    ),
    para(
        "Lately, however, twin studies have helped lead scientists to a radical new conclusion: that nature and nurture "
        "are not the only elemental forces at work. According to a recent field called epigenetics, there is a third "
        "factor also in play, one that in some cases serves as a bridge between the environment and our genes, and in "
        "others operates on its own to shape who we are."
    ),
    para(
        "Epigenetic processes are chemical reactions tied to neither nature nor nurture but representing what researchers "
        "have called a 'third component'. These reactions influence how our genetic code is expressed: how each gene is "
        "strengthened or weakened, even turned on or off, to build our bones, brains and all the other parts of our "
        "bodies. If you think of our DNA as an immense piano keyboard and our genes as the keys – each key symbolizing "
        "a segment of DNA responsible for a particular note, or trait, and all the keys combining to make us who we "
        "are – then epigenetic processes determine when and how each key can be struck, changing the tune being played."
    ),
    para(
        "One way the study of epigenetics is revolutionizing our understanding of biology is by revealing a mechanism "
        "by which the environment directly impacts on genes. Studies of animals, for example, have shown that when a "
        "rat experiences stress during pregnancy, it can cause epigenetic changes in a fetus that lead to behavioral "
        "problems as the rodent grows up. Other epigenetic processes appear to occur randomly, while others are normal, "
        "such as those that guide embryonic cells as they become heart, brain, or liver cells, for example."
    ),
    para(
        "Geneticist Danielle Reed has worked with many twins over the years and thought deeply about what twin studies "
        "have taught us. 'It's very clear when you look at twins that much of what they share is hardwired,' she says. "
        "'Many things about them are absolutely the same and unalterable. But it's also clear, when you get to know "
        "them, that other things about them are different. Epigenetics is the origin of a lot of those differences, in "
        "my view.' Reed credits Thomas Bouchard's work for today's surge in twin studies. 'He was the trailblazer,' she "
        "says. 'We forget that 50 years ago things like heart disease were thought to be caused entirely by lifestyle. "
        "Schizophrenia was thought to be due to poor mothering. Twin studies have allowed us to be more reflective about "
        "what people are actually born with and what's caused by experience.' Having said that, Reed adds, the latest "
        "work in epigenetics promises to take our understanding even further. 'What I like to say is that nature writes "
        "some things in pencil and some things in pen,' she says. 'Things written in pen you can't change. That's DNA. "
        "But things written in pencil you can. That's epigenetics. Now that we're actually able to look at the DNA and "
        "see where the pencil writings are, it's sort of a whole new world.'"
    ),
]

FILM = [
    para(
        "Though we might think of film as an essentially visual experience, we really cannot afford to underestimate "
        "the importance of film sound. A meaningful sound track is often as complicated as the image on the screen, and "
        "is ultimately just as much the responsibility of the director. The entire sound track consists of three "
        "essential ingredients: the human voice, sound effects and music. These three tracks must be mixed and balanced "
        "so as to produce the necessary emphases which in turn create desired effects. Topics which essentially refer "
        "to the three previously mentioned tracks are discussed below. They include dialogue, synchronous and "
        "asynchronous sound effects, and music."
    ),
    para(
        "Let us start with dialogue. As is the case with stage drama, dialogue serves to tell the story and expresses "
        "feelings and motivations of characters as well. Often with film characterization the audience perceives little "
        "or no difference between the character and the actor. Thus, for example, the actor Humphrey Bogart is the "
        "character Sam Spade; film personality and life personality seem to merge. Perhaps this is because the very "
        "texture of a performer's voice supplies an element of character."
    ),
    para(
        "When voice textures fit the performer's physiognomy and gestures, a whole and very realistic persona emerges. "
        "The viewer sees not an actor working at his craft, but another human being struggling with life. It is "
        "interesting to note that how dialogue is used and the very amount of dialogue used varies widely among films. "
        "For example, in the highly successful science-fiction film 2001, little dialogue was evident, and most of it "
        "was banal and of little intrinsic interest. In this way the film-maker was able to portray what Thomas "
        "Sobochack and Vivian Sobochack call, in An Introduction to Film, the 'inadequacy of human responses when "
        "compared with the magnificent technology created by man and the visual beauties of the universe'."
    ),
    para(
        "The comedy Bringing Up Baby, on the other hand, presents practically non-stop dialogue delivered at breakneck "
        "speed. This use of dialogue underscores not only the dizzy quality of the character played by Katherine Hepburn, "
        "but also the absurdity of the film itself and thus its humor. The audience is bounced from gag to gag and "
        "conversation to conversation; there is no time for audience reflection. The audience is caught up in a "
        "whirlwind of activity in simply managing to follow the plot. This film presents pure escapism – largely due to "
        "its frenetic dialogue."
    ),
    para(
        "Synchronous sound effects are those sounds which are synchronized or matched with what is viewed. For example, "
        "if the film portrays a character playing the piano, the sounds of the piano are projected. Synchronous sounds "
        "contribute to the realism of film and also help to create a particular atmosphere. For example, the 'click' of "
        "a door being opened may simply serve to convince the audience that the image portrayed is real, and the "
        "audience may only subconsciously note the expected sound. However, if the 'click' of an opening door is part "
        "of an ominous action such as a burglary, the sound mixer may call attention to the 'click' with an increase in "
        "volume; this helps to engage the audience in a moment of suspense."
    ),
    para(
        "Asynchronous sound effects, on the other hand, are not matched with a visible source of the sound on screen. "
        "Such sounds are included so as to provide an appropriate emotional nuance, and they may also add to the realism "
        "of the film. For example, a film-maker might opt to include the background sound of an ambulance's siren while "
        "the foreground sound and image portrays an arguing couple. The asynchronous ambulance siren underscores the "
        "psychic injury incurred in the argument; at the same time the noise of the siren adds to the realism of the "
        "film by acknowledging the film's city setting."
    ),
    para(
        "We are probably all familiar with background music in films, which has become so ubiquitous as to be noticeable "
        "in its absence. We are aware that it is used to add emotion and rhythm. Usually not meant to be noticeable, it "
        "often provides a tone or an emotional attitude toward the story and/or the characters depicted. In addition, "
        "background music often foreshadows a change in mood. For example, dissonant music may be used in film to "
        "indicate an approaching (but not yet visible) menace or disaster."
    ),
    para(
        "Background music may aid viewer understanding by linking scenes. For example, a particular musical theme "
        "associated with an individual character or situation may be repeated at various points in a film in order to "
        "remind the audience of salient motifs or ideas."
    ),
    para(
        "Film sound comprises conventions and innovations. We have come to expect an acceleration of music during car "
        "chases and creaky doors in horror films. Yet, it is important to note as well that sound is often brilliantly "
        "conceived. The effects of sound are often largely subtle and often are noted by only our subconscious minds. "
        "We need to foster an awareness of film sound as well as film space so as to truly appreciate an art form that "
        "sprang to life during the twentieth century – the modern film."
    ),
]

MARVELLOUS = [
    para(
        "Of all mankind's manifold creations, language must take pride of place. Other inventions – the wheel, "
        "agriculture, sliced bread – may have transformed our material existence, but the advent of language is what "
        "made us human. Compared to language, all other inventions pale in significance, since everything we have ever "
        "achieved depends on language and originates from it. Without language, we could never have embarked on our "
        "ascent to unparalleled power over all other animals, and even over nature itself.",
        "A",
    ),
    para(
        "But language is foremost not just because it came first. In its own right it is a tool of extraordinary "
        "sophistication, yet based on an idea of ingenious simplicity: 'this marvellous invention of composing out of "
        "twenty-five or thirty sounds that infinite variety of expressions which, whilst having in themselves no "
        "likeness to what is in our mind, allow us to disclose to others its whole secret, and to make known to those "
        "who cannot penetrate it all that we imagine, and all the various stirrings of our soul'. This was how, in 1660, "
        "the renowned French grammarians of the Port-Royal abbey near Versailles distilled the essence of language, and "
        "no one since has celebrated more eloquently the magnitude of its achievement. Even so, there is just one flaw "
        "in all these hymns of praise, for the homage to language's unique accomplishment conceals a simple yet critical "
        "incongruity. Language is mankind's greatest invention – except, of course, that it was never invented. This "
        "apparent paradox is at the core of our fascination with language, and it holds many of its secrets.",
        "B",
    ),
    para(
        "Language often seems so skilfully drafted that one can hardly imagine it as anything other than the perfected "
        "handiwork of a master craftsman. How else could this instrument make so much out of barely three dozen measly "
        "morsels of sound? In themselves, these configurations of mouth – p, f, b, v, t, d, k, g, sh, a, e and so on – "
        "amount to nothing more than a few haphazard spits and splutters, random noises with no meaning, no ability to "
        "express, no power to explain. But run them through the cogs and wheels of the language machine, let it arrange "
        "them in some very special orders, and there is nothing that these meaningless streams of air cannot do: from "
        "sighing the interminable boredom of existence to unravelling the fundamental order of the universe.",
        "C",
    ),
    para(
        "The most extraordinary thing about language, however, is that one doesn't have to be a genius to set its wheels "
        "in motion. The language machine allows just about everybody – from pre-modern foragers in the subtropical "
        "savannah, to post-modern philosophers in the suburban sprawl – to tie these meaningless sounds together into an "
        "infinite variety of subtle senses, and all apparently without the slightest exertion. Yet it is precisely this "
        "deceptive ease which makes language a victim of its own success, since in everyday life its triumphs are usually "
        "taken for granted. The wheels of language run so smoothly that one rarely bothers to stop and think about all "
        "the resourcefulness and expertise that must have gone into making it tick. Language conceals art.",
        "D",
    ),
    para(
        "Often, it is only the estrangement of foreign tongues, with their many exotic and outlandish features, that "
        "brings home the wonder of language's design. One of the showiest stunts that some languages can pull off is an "
        "ability to build up words of breath-breaking length, and thus express in one word what English takes a whole "
        "sentence to say. The Turkish word şehirlileştiremediklerimizdensiniz, to take one example, means nothing less "
        "than 'you are one of those whom we can't turn into a town-dweller'. (In case you were wondering, this monstrosity "
        "really is one word, not merely many different words squashed together – most of its components cannot even "
        "stand up on their own.)",
        "E",
    ),
    para(
        "And if that sounds like some one-off freak, then consider Sumerian, the language spoken on the banks of the "
        "Euphrates some 5,000 years ago by the people who invented writing and thus enabled the documentation of history. "
        "A Sumerian word like munintuma'a ('when he had made it suitable for her') might seem rather trim compared to "
        "the Turkish colossus above. What is so impressive about it, however, is not its lengthiness but rather the "
        "reverse – the thrifty compactness of its construction. The word is made up of different slots, each corresponding "
        "to a particular portion of meaning. This sleek design allows single sounds to convey useful information, and in "
        "fact even the absence of a sound has been enlisted to express something specific. If you were to ask which bit "
        "in the Sumerian word corresponds to the pronoun 'it' in the English translation 'when he had made it suitable "
        "for her', then the answer would have to be nothing. Mind you, a very particular kind of nothing: the nothing "
        "that stands in the empty slot in the middle. The technology is so fine-tuned then that even a non-sound, when "
        "carefully placed in a particular position, has been invested with a specific function. Who could possibly have "
        "come up with such a nifty contraption?",
        "F",
    ),
]


def rebuild_test4(t: dict) -> dict:
    researchers = choices(
        [
            ("A", "Francis Galton"),
            ("B", "Thomas Bouchard"),
            ("C", "Danielle Reed"),
        ]
    )
    epi_bank = choices(
        [
            ("A", "nurture"),
            ("B", "organs"),
            ("C", "code"),
            ("D", "chemicals"),
            ("E", "environment"),
            ("F", "behaviour"),
        ]
    )
    film_endings = choices(
        [
            ("A", "when the audience listens to the dialogue."),
            ("B", "if the film reflects the audience's own concerns."),
            ("C", "if voice, sound and music are combined appropriately."),
            ("D", "when the director is aware of how the audience will respond."),
            ("E", "when the actor's appearance, voice and moves are consistent with each other."),
        ]
    )
    lang_headings = choices(
        [
            ("i", "Differences between languages highlight their impressiveness"),
            ("ii", "The way in which a few sounds are organised to convey a huge range of meaning"),
            ("iii", "Why the sounds used in different languages are not identical"),
            ("iv", "Apparently incompatible characteristics of language"),
            ("v", "Even silence can be meaningful"),
            ("vi", "Why language is the most important invention of all"),
            ("vii", "The universal ability to use language"),
        ]
    )
    lang_summary = choices(
        [
            ("A", "difficult"),
            ("B", "complex"),
            ("C", "original"),
            ("D", "admired"),
            ("E", "material"),
            ("F", "easy"),
            ("G", "fundamental"),
        ]
    )

    t["reading"] = [
        {
            "number": 1,
            "title": "Research using twins",
            "paragraphs": TWINS,
            "questionRange": [1, 13],
            "groups": [
                {
                    "range": [1, 4],
                    "type": "true_false_not_given",
                    "instructions": (
                        "Questions 1–4\nDo the following statements agree with the information given in Reading Passage 1?\n"
                        "In boxes 1–4 on your answer sheet, write\nTRUE if the statement agrees with the information\n"
                        "FALSE if the statement contradicts the information\nNOT GIVEN if there is no information on this"
                    ),
                    "items": items_range(
                        1,
                        4,
                        [
                            "There may be genetic causes for the differences in how young the skin of identical twins looks.",
                            "Twins are at greater risk of developing certain illnesses than non-twins.",
                            "Bouchard advertised in newspapers for twins who had been separated at birth.",
                            "Epigenetic processes are different from both genetic and environmental processes.",
                        ],
                    ),
                },
                {
                    "range": [5, 9],
                    "type": "matching_features",
                    "instructions": (
                        "Questions 5–9\nLook at the following statements (Questions 5–9) and the list of researchers below.\n"
                        "Match each statement with the correct researcher, A, B or C.\n"
                        "Write the correct letter, A, B or C, in boxes 5–9 on your answer sheet.\n"
                        "NB You may use any letter more than once."
                    ),
                    "choices": researchers,
                    "items": items_range(
                        5,
                        9,
                        [
                            "invented a term used to distinguish two factors affecting human characteristics",
                            "expressed the view that the study of epigenetics will increase our knowledge",
                            "developed a mathematical method of measuring genetic influences",
                            "pioneered research into genetics using twins",
                            "carried out research into twins who had lived apart",
                        ],
                    ),
                },
                {
                    "range": [10, 13],
                    "type": "summary_completion",
                    "instructions": (
                        "Questions 10–13\nComplete the summary using the list of words, A–F, below.\n"
                        "Write the correct letter, A–F, in boxes 10–13 on your answer sheet."
                    ),
                    "choices": epi_bank,
                    "context": (
                        "Epigenetic processes\n\n"
                        "In epigenetic processes, 10_____ influence the activity of our genes, for example in creating "
                        "our internal 11_____. The study of epigenetic processes is uncovering a way in which our genes "
                        "can be affected by our 12_____. One example is that if a pregnant rat suffers stress, the "
                        "new-born rat may later show problems in its 13_____."
                    ),
                    "items": items_range(
                        10,
                        13,
                        [
                            "In epigenetic processes, 10_____ influence the activity of our genes",
                            "for example in creating our internal 11_____",
                            "our genes can be affected by our 12_____",
                            "the new-born rat may later show problems in its 13_____",
                        ],
                    ),
                },
            ],
        },
        {
            "number": 2,
            "title": "An Introduction to Film Sound",
            "paragraphs": FILM,
            "questionRange": [14, 26],
            "groups": [
                {
                    "range": [14, 18],
                    "type": "multiple_choice",
                    "instructions": (
                        "Questions 14–18\nChoose the correct letter, A, B, C or D.\n"
                        "Write the correct letter in boxes 14–18 on your answer sheet."
                    ),
                    "items": [
                        {
                            "number": 14,
                            "prompt": "In the first paragraph, the writer makes a point that",
                            "options": choices(
                                [
                                    ("A", "the director should plan the sound track at an early stage in filming."),
                                    ("B", "it would be wrong to overlook the contribution of sound to the artistry of films."),
                                    ("C", "the music industry can have a beneficial influence on sound in film."),
                                    ("D", "it is important for those working on the sound in a film to have sole responsibility for it."),
                                ]
                            ),
                        },
                        {
                            "number": 15,
                            "prompt": "One reason that the writer refers to Humphrey Bogart is to exemplify",
                            "options": choices(
                                [
                                    ("A", "the importance of the actor and the character appearing to have similar personalities."),
                                    ("B", "the audience's wish that actors are visually appropriate for their roles."),
                                    ("C", "the value of the actor having had similar feelings to the character."),
                                    ("D", "the audience's preference for dialogue to be as authentic as possible."),
                                ]
                            ),
                        },
                        {
                            "number": 16,
                            "prompt": "In the third paragraph, the writer suggests that",
                            "options": choices(
                                [
                                    ("A", "audiences are likely to be critical of film dialogue that does not reflect their own experience."),
                                    ("B", "film dialogue that appears to be dull may have a specific purpose."),
                                    ("C", "filmmakers vary considerably in the skill with which they handle dialogue."),
                                    ("D", "the most successful films are those with dialogue of a high quality."),
                                ]
                            ),
                        },
                        {
                            "number": 17,
                            "prompt": "What does the writer suggest about Bringing Up Baby?",
                            "options": choices(
                                [
                                    ("A", "The plot suffers from the filmmaker's wish to focus on humorous dialogue."),
                                    ("B", "The dialogue helps to make it one of the best comedy films ever produced."),
                                    ("C", "There is a mismatch between the speed of the dialogue and the speed of actions."),
                                    ("D", "The nature of the dialogue emphasises key elements of the film."),
                                ]
                            ),
                        },
                        {
                            "number": 18,
                            "prompt": "The writer refers to the 'click' of a door to make the point that realistic sounds",
                            "options": choices(
                                [
                                    ("A", "are often used to give the audience a false impression of events in the film."),
                                    ("B", "may be interpreted in different ways by different members of the audience."),
                                    ("C", "may be modified in order to manipulate the audience's response to the film."),
                                    ("D", "tend to be more significant in films presenting realistic situations."),
                                ]
                            ),
                        },
                    ],
                },
                {
                    "range": [19, 23],
                    "type": "true_false_not_given",
                    "instructions": (
                        "Questions 19–23\nDo the following statements agree with the information given in Reading Passage 2?\n"
                        "In boxes 19–23 on your answer sheet, write\nTRUE if the statement agrees with the information\n"
                        "FALSE if the statement contradicts the information\nNOT GIVEN if there is no information on this"
                    ),
                    "items": items_range(
                        19,
                        23,
                        [
                            "Audiences are likely to be surprised if a film lacks background music.",
                            "Background music may anticipate a development in a film.",
                            "Background music has more effect on some people than on others.",
                            "Background music may help the audience to make certain connections within the film.",
                            "Audiences tend to be aware of how the background music is affecting them.",
                        ],
                    ),
                },
                {
                    "range": [24, 26],
                    "type": "matching_sentence_endings",
                    "instructions": (
                        "Questions 24–26\nComplete each sentence with the correct ending, A–E, below.\n"
                        "Write the correct letter, A–E, in boxes 24–26 on your answer sheet."
                    ),
                    "choices": film_endings,
                    "items": items_range(
                        24,
                        26,
                        [
                            "The audience's response to different parts of a film can be controlled",
                            "The feelings and motivations of characters become clear",
                            "A character seems to be a real person rather than an actor",
                        ],
                    ),
                },
            ],
        },
        {
            "number": 3,
            "title": "This Marvellous Invention",
            "paragraphs": MARVELLOUS,
            "questionRange": [27, 40],
            "groups": [
                {
                    "range": [27, 32],
                    "type": "matching_headings",
                    "instructions": (
                        "Questions 27–32\nReading Passage 3 has six paragraphs, A–F.\n"
                        "Choose the correct heading for paragraphs A–F from the list of headings below.\n"
                        "Write the correct number, i–vii, in boxes 27–32 on your answer sheet."
                    ),
                    "choices": lang_headings,
                    "items": items_range(
                        27,
                        32,
                        [f"Paragraph {L}" for L in "ABCDEF"],
                    ),
                },
                {
                    "range": [33, 36],
                    "type": "summary_completion",
                    "instructions": (
                        "Questions 33–36\nComplete the summary using the list of words, A–G, below.\n"
                        "Write the correct letter, A–G, in boxes 33–36 on your answer sheet."
                    ),
                    "choices": lang_summary,
                    "context": (
                        "The importance of language\n\n"
                        "The wheel is one invention that has had a major impact on 33_____ aspects of life, but no impact "
                        "has been as 34_____ as that of language. Language is very 35_____, yet composed of just a small "
                        "number of sounds. Language appears to be 36_____ to use. However, its sophistication is often "
                        "overlooked."
                    ),
                    "items": items_range(
                        33,
                        36,
                        [
                            "major impact on 33_____ aspects of life",
                            "no impact has been as 34_____ as that of language",
                            "Language is very 35_____, yet composed of just a small number of sounds",
                            "Language appears to be 36_____ to use",
                        ],
                    ),
                },
                {
                    "range": [37, 40],
                    "type": "yes_no_not_given",
                    "instructions": (
                        "Questions 37–40\nDo the following statements agree with the views of the writer in Reading Passage 3?\n"
                        "In boxes 37–40 on your answer sheet, write\nYES if the statement agrees with the views of the writer\n"
                        "NO if the statement contradicts the views of the writer\n"
                        "NOT GIVEN if it is impossible to say what the writer thinks about this"
                    ),
                    "items": items_range(
                        37,
                        40,
                        [
                            "Human beings might have achieved their present position without language.",
                            "The Port-Royal grammarians did justice to the nature of language.",
                            "A complex idea can be explained more clearly in a sentence than in a single word.",
                            "The Sumerians were responsible for starting the recording of events.",
                        ],
                    ),
                },
            ],
        },
    ]

    # Fix Test 4 reading answer key for Q27-40 (heading shift + YNNG)
    ak = t["answerKey"]["reading"]
    ak.update(
        {
            "27": "vi",
            "28": "iv",
            "29": "ii",
            "30": "vii",
            "31": "i",
            "32": "v",
            "33": "E",
            "34": "G",
            "35": "B",
            "36": "F",
            "37": "NO",
            "38": "YES",
            "39": "NOT GIVEN",
            "40": "YES",
        }
    )


    # Rebuild listening fully
    age_choices = choices(
        [
            ("A", "mainly for children"),
            ("B", "mainly for adults"),
            ("C", "suitable for people of all ages"),
        ]
    )
    t["listening"][0]["groups"] = [
        {
            "range": [1, 7],
            "type": "table_completion",
            "instructions": (
                "Questions 1–7\nComplete the table below.\n"
                "Write ONE WORD AND/OR A NUMBER for each answer."
            ),
            "wordLimit": "ONE WORD AND/OR A NUMBER",
            "context": (
                "Event | Cost | Venue | Notes\n"
                "Jazz band | Tickets available for 1_____ | Theatre | Also appearing: Carolyn Hart (plays the 2_____)\n"
                "Duck races | £1 per duck | Start behind the 3_____ | Prize: tickets for 4_____ held at the end of the festival. Ducks can be bought in the 5_____\n"
                "Flower show | Free | 6_____ Hall | Prizes presented at 5 pm by a well-known 7_____"
            ),
            "items": items_range(
                1,
                7,
                [
                    "Jazz band tickets available for 1_____",
                    "Carolyn Hart plays the 2_____",
                    "Start behind the 3_____",
                    "Prize: tickets for 4_____",
                    "Ducks can be bought in the 5_____",
                    "Venue: 6_____ Hall",
                    "Prizes presented by a well-known 7_____",
                ],
            ),
        },
        {
            "range": [8, 10],
            "type": "matching_features",
            "instructions": (
                "Questions 8–10\nWho is each play suitable for?\n"
                "Write the correct letter, A, B or C, next to Questions 8–10."
            ),
            "choices": age_choices,
            "items": items_range(
                8,
                10,
                [
                    "The Mystery of Muldoon",
                    "Fire and Flood",
                    "Silly Sailor",
                ],
            ),
        },
    ]

    collection_comments = choices(
        [
            ("A", "was given by one person"),
            ("B", "was recently publicised in the media"),
            ("C", "includes some items given by members of the public"),
            ("D", "includes some items given by the artists"),
            ("E", "includes the most popular exhibits in the museum"),
            ("F", "is the largest of its kind in the country"),
            ("G", "has had some of its contents relocated"),
        ]
    )
    map_choices = choices([(L, L) for L in "ABCDEFGH"])
    t["listening"][1]["groups"] = [
        {
            "range": [11, 16],
            "type": "matching_features",
            "instructions": (
                "Questions 11–16\nWhat does the speaker say about each of the following collections?\n"
                "Choose SIX answers from the box and write the correct letter, A–G, next to Questions 11–16."
            ),
            "choices": collection_comments,
            "items": items_range(
                11,
                16,
                [
                    "20th- and 21st-century paintings",
                    "19th-century paintings",
                    "Sculptures",
                    "'Around the world' exhibition",
                    "Coins",
                    "Porcelain and glass",
                ],
            ),
        },
        {
            "range": [17, 20],
            "type": "map_labeling",
            "instructions": (
                "Questions 17–20\nLabel the plan below.\n"
                "Write the correct letter, A–H, next to Questions 17–20."
            ),
            "choices": map_choices,
            "items": items_range(
                17,
                20,
                ["restaurant", "café", "baby-changing facilities", "cloakroom"],
            ),
        },
    ]

    multi_21 = choices(
        [
            ("A", "They had all won prizes for their music."),
            ("B", "They had all made music recordings."),
            ("C", "They were all under 27 years old."),
            ("D", "They had all toured internationally."),
            ("E", "They all played a string instrument."),
        ]
    )
    multi_23 = choices(
        [
            ("A", "It meant rich data could be collected."),
            ("B", "It allowed the involvement of top performers."),
            ("C", "It led to a stressful atmosphere at times."),
            ("D", "It meant interview times had to be limited."),
            ("E", "It caused some technical problems."),
        ]
    )
    multi_25 = choices(
        [
            ("A", "regulations concerning concert dress"),
            ("B", "audience reactions to the dress of performers"),
            ("C", "changes in performer attitudes to concert dress"),
            ("D", "how choice of dress relates to performer roles"),
            ("E", "links between musical instrument and dress choice"),
        ]
    )
    t["listening"][2]["groups"] = [
        {
            "range": [21, 22],
            "type": "multiple_choice_multi",
            "instructions": (
                "Questions 21 and 22\nChoose TWO letters, A–E.\n"
                "Which TWO characteristics were shared by the subjects of Joanna's psychology study?"
            ),
            "choices": multi_21,
            "items": items_range(
                21,
                22,
                [
                    "Which TWO characteristics were shared by Joanna's subjects? (first)",
                    "Which TWO characteristics were shared by Joanna's subjects? (second)",
                ],
                multi_21,
            ),
        },
        {
            "range": [23, 24],
            "type": "multiple_choice_multi",
            "instructions": (
                "Questions 23 and 24\nChoose TWO letters, A–E.\n"
                "Which TWO points does Joanna make about her use of telephone interviews?"
            ),
            "choices": multi_23,
            "items": items_range(
                23,
                24,
                [
                    "Which TWO points about telephone interviews? (first)",
                    "Which TWO points about telephone interviews? (second)",
                ],
                multi_23,
            ),
        },
        {
            "range": [25, 26],
            "type": "multiple_choice_multi",
            "instructions": (
                "Questions 25 and 26\nChoose TWO letters, A–E.\n"
                "Which TWO topics did Joanna originally intend to investigate in her research?"
            ),
            "choices": multi_25,
            "items": items_range(
                25,
                26,
                [
                    "Which TWO topics did Joanna originally intend to investigate? (first)",
                    "Which TWO topics did Joanna originally intend to investigate? (second)",
                ],
                multi_25,
            ),
        },
        {
            "range": [27, 30],
            "type": "multiple_choice",
            "instructions": "Questions 27–30\nChoose the correct letter, A, B or C.",
            "items": [
                {
                    "number": 27,
                    "prompt": "Joanna concentrated on women performers because",
                    "options": choices(
                        [
                            ("A", "women are more influenced by fashion."),
                            ("B", "women's dress has led to more controversy."),
                            ("C", "women's code of dress is less strict than men's."),
                        ]
                    ),
                },
                {
                    "number": 28,
                    "prompt": "Mike Frost's article suggests that in popular music, women's dress is affected by",
                    "options": choices(
                        [
                            ("A", "their wish to be taken seriously."),
                            ("B", "their tendency to copy each other."),
                            ("C", "their reaction to the masculine nature of the music."),
                        ]
                    ),
                },
                {
                    "number": 29,
                    "prompt": "What did Joanna's subjects say about the audience at a performance?",
                    "options": choices(
                        [
                            ("A", "The musicians' choice of clothing is linked to respect for the audience."),
                            ("B", "The clothing should not distract the audience from the music."),
                            ("C", "The audience should make the effort to dress appropriately."),
                        ]
                    ),
                },
                {
                    "number": 30,
                    "prompt": "According to the speakers, musicians could learn from sports scientists about",
                    "options": choices(
                        [
                            ("A", "the importance of clothing for physical freedom."),
                            ("B", "the part played by clothing in improving performance."),
                            ("C", "the way clothing may protect against physical injury."),
                        ]
                    ),
                },
            ],
        },
    ]

    t["listening"][3]["groups"] = [
        {
            "range": [31, 40],
            "type": "note_completion",
            "instructions": (
                "Questions 31–40\nComplete the notes below.\nWrite ONE WORD ONLY for each answer."
            ),
            "wordLimit": "ONE WORD ONLY",
            "context": (
                "The use of soil to reduce carbon dioxide (CO2) in the atmosphere\n\n"
                "Rattan Lal:\n"
                "• Claims that 13% of CO2 in the atmosphere could be absorbed by agricultural soils\n"
                "• Erosion is more likely in soil that is 31_____\n"
                "• Lal found soil in Africa that was very 32_____\n"
                "• It was suggested that carbon from soil was entering the atmosphere\n\n"
                "Soil and carbon:\n"
                "• plants turn CO2 from the air into carbon-based substances such as 33_____\n"
                "• some CO2 moves from the 34_____ of plants to microbes in the soil\n"
                "• carbon was lost from the soil when agriculture was invented\n\n"
                "Regenerative agriculture:\n"
                "• uses established practices to make sure soil remains fertile and 35_____\n"
                "• e.g. through year-round planting and increasing the 36_____ of plants that are grown\n\n"
                "California study:\n"
                "• taking place on a big 37_____\n"
                "• uses compost made from waste from agriculture and 38_____\n\n"
                "Australia study:\n"
                "• aims to increase soil carbon by using 39_____ that are always green\n\n"
                "Future developments may include:\n"
                "• reducing the amount of fertilizer used in farming\n"
                "• giving farmers 40_____ for carbon storage, as well as their produce"
            ),
            "items": items_range(
                31,
                40,
                [
                    "Erosion is more likely in soil that is 31_____",
                    "Lal found soil in Africa that was very 32_____",
                    "carbon-based substances such as 33_____",
                    "some CO2 moves from the 34_____ of plants to microbes",
                    "soil remains fertile and 35_____",
                    "increasing the 36_____ of plants that are grown",
                    "taking place on a big 37_____",
                    "waste from agriculture and 38_____",
                    "using 39_____ that are always green",
                    "giving farmers 40_____ for carbon storage",
                ],
            ),
        },
    ]

    return t


def main():
    t2 = rebuild_test2(load(2))
    save(2, t2)

    t3 = rebuild_test3(load(3))
    save(3, t3)

    t4 = rebuild_test4(load(4))
    save(4, t4)

    for n in (1, 2, 3, 4):
        t = load(n)
        print(f"\n=== Test {n} passage chars ===")
        for r in t["reading"]:
            chars = sum(len(p.get("text", "")) for p in r["paragraphs"])
            print(f"  P{r['number']} {r['title']!r}: {chars}")


if __name__ == "__main__":
    main()
