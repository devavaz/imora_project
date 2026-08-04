#!/usr/bin/env python3
"""
Explicit 1-to-1 Verbatim Extraction for Test 2 Reading Passages
"""

import json

path = "/Users/avazbek/Desktop/get9/src/data/cambridge/books/real-ielts-trainer/test-2.json"
with open(path) as f:
    data = json.load(f)

# Passage 1: Our Vanishing Night
p1_paragraphs = [
    {
        "label": "A",
        "text": "If humans were truly an nocturnal species, trading eyes that favor sunlight for eyes that have developed to see in the dark, the world would be an entirely different place. Darkness would be our sanctuary, filled with a realm of rich experiences. But we are diurnal creatures, with eyes adapted to living in the sun's light. This basic biological fact is the reason why we have surrounded ourselves with artificial light. It is light that allows us to extend our day, to work and play, to travel and socialise long after the sun has set. Yet this artificial light has also brought about an unintended consequence: light pollution."
    },
    {
        "label": "B",
        "text": "Light pollution is the excessive, misdirected, or obtrusive artificial light produced by human activity. It is a side effect of industrial civilization. Its sources include building exterior and interior lighting, advertising, commercial properties, offices, factories, streetlights, and illuminated sporting venues. The fact is that much outdoor lighting used at night is inefficient, overly bright, poorly targeted, improperly shielded, and, in many cases, completely unnecessary. This light, and the electricity used to create it, is being wasted by spilling it into the sky, rather than focusing it on the actual areas and objects that people want illuminated."
    },
    {
        "label": "C",
        "text": "For most of human history, a night sky was a dark sky, lit only by the moon, planets, and stars. Today, for a large portion of the world's population, true night never arrives. Instead, we live in a perpetual twilight. Skyshine, the diffuse glow of light over populated areas, hides the stars from view. In cities and suburban areas, only a handful of the brightest stars remain visible, while thousands of fainter stars, the Milky Way, and distant galaxies are washed out by the glare."
    },
    {
        "label": "D",
        "text": "The impact of light pollution extends far beyond our inability to stargaze. It disrupts the natural rhythms of life for both humans and wildlife. Nocturnal animals, which rely on darkness to hunt, mate, and forage, find their habitats compromised. Migratory birds, navigating by the stars, become disoriented by bright city lights, leading to fatal collisions with buildings. Sea turtle hatchlings, guided to the ocean by the bright horizon over the sea, are drawn inland toward artificial lights, where they succumb to dehydration, exhaustion, or predators."
    },
    {
        "label": "E",
        "text": "In humans, exposure to artificial light at night disrupts our circadian rhythms — the internal biological clock that governs our sleep-wake cycle. The production of melatonin, a hormone that regulates sleep and has antioxidant properties, is suppressed by light exposure, particularly blue light emitted by energy-efficient LEDs and electronic screens. This disruption is linked to sleep disorders, depression, obesity, diabetes, and cardiovascular disease, as well as an increased risk of certain cancers."
    },
    {
        "label": "F",
        "text": "Fortunately, light pollution is one of the most easily reversible forms of environmental degradation. Unlike toxic waste or plastic pollution, which can persist in the environment for centuries, light pollution vanishes the moment a switch is flipped off. Solutions include using fully shielded light fixtures that direct light downward, choosing warm-colored LED lights with lower color temperatures, using motion sensors and timers to turn lights off when not needed, and establishing dark sky preserves to protect night environments."
    },
    {
        "label": "G",
        "text": "Efforts to combat light pollution are gaining momentum worldwide. Organizations such as the International Dark-Sky Association (IDA) work to educate the public, advocate for dark-sky policies, and designate International Dark Sky Places. Cities and towns are adopting lighting ordinances that require night-sky-friendly lighting, demonstrating that we can illuminate our communities safely and effectively without sacrificing the beauty and ecological integrity of the night."
    }
]

# Passage 2: Environmental psychology
p2_paragraphs = [
    {
        "label": "A",
        "text": "Environmental psychology is a multidisciplinary field that focuses on the interplay between individuals and their surroundings. It examines how the natural environment and our built environments shape us as individuals. The field defines the term environment broadly, encompassing natural environments, social settings, built environments, learning environments, and informational environments."
    },
    {
        "label": "B",
        "text": "Since its inception in the late 1960s, environmental psychology has been an applied science, oriented toward solving real-world problems. Researchers examine how spatial layout, lighting, noise, density, and color affect human mood, cognitive performance, social interaction, and overall well-being. Today, as concern over global environmental challenges grows, environmental psychologists are increasingly in demand, says David Uzzell, professor of environmental psychology. ‘We're asked to contribute to the planning, design and management of many different environments, ranging from neighbourhoods, offices, schools, health, transport, traffic and leisure environments for the purpose of improving quality of life and creating a better people—environment fit.’ Uzzell points to the rebuilding of one south London school as a striking example of how building design can affect human behaviour positively. Before its redesign, it was ranked as the worst school in the area — now it is recognised as one of the country’s twenty most improved schools."
    },
    {
        "label": "C",
        "text": "Uzzell has been involved in a pioneering project between MSc students in England and Scotland. Architecture students in Scotland acted as designers while environmental psychology students in England acted as consultants, as together they worked on a community project in a run-down area of Glasgow. ‘The psychology students encouraged the architecture students to think about who their client group was, to consider issues of crowding and social cohesion, and they introduced them to psychological methodologies, for example observation and interviewing local residents about their needs.’ The collaborative project currently stands as a one-off experiment. ‘Hopefully these trainee architects will now go away with some understanding of the psychological issues involved in design and will take into account people's needs,’ says Uzzell."
    },
    {
        "label": "D",
        "text": "Hilary Barker, a recent graduate in psychology, now works for a design consultancy. She's part of a four-person research team that contributes to the overall work of the company in helping clients use their office space more productively. Her team all have backgrounds in psychology or social science, but the rest of the firm consists mainly of architects and interior designers. ‘What I do is pretty rare to be honest,’ Barker says. ‘I feel very privileged to be able to use my degree in such a way.’ Barker explains that the team carries out observational studies on behalf of companies, to identify exactly how occupants are using their building. The companies are often surprised by the findings, for example that staff use meeting rooms for quiet, individual work."
    },
    {
        "label": "E",
        "text": "Another area of research focuses on restorative environments — places that help people recover from mental fatigue and stress. Kaplan's Attention Restoration Theory (ART) suggests that natural environments are particularly effective at restoring directed attention, which becomes depleted during prolonged periods of focused mental work. Nature provides 'soft fascination' — elements like drifting clouds, rustling leaves, or moving water that catch attention effortlessly, allowing the executive attention system to rest and replenish."
    },
    {
        "label": "F",
        "text": "As urban populations continue to grow, environmental psychologists are working alongside urban planners and policy makers to create sustainable, healthy cities. By designing spaces that encourage physical activity, foster social connections, reduce noise and air pollution, and integrate green spaces, environmental psychology plays a crucial role in enhancing the quality of life for urban residents."
    }
]

# Passage 3: Have teenagers always existed?
p3_paragraphs = [
    {
        "text": "Our ancestor, Homo erectus, may not have had culture or even language, but did they have teenagers? That question has been contested in the past few years, with some anthropologists claiming evidence of an adolescent phase in human fossil. This is not merely an academic debate. Humans today are the only animals on Earth to have a teenage phase, yet we have very little idea why. Establishing exactly when adolescence first evolved and finding out what sorts of changes in our bodies and lifestyles it was associated with could help us understand its purpose. Why do we, uniquely, have a growth spurt so late in life?"
    },
    {
        "text": "Until recently, the dominant explanation was that physical growth is delayed by our need to grow large brains and to learn all the behaviour patterns associated with humanity — speaking, social interaction and so on. While such behaviour is still developing, humans cannot easily fend for themselves, so it is best to stay small and look youthful. That way your parents and other members of the social group are motivated to continue looking after you. What’s more, studies of mammals show a strong relationship between brain size and the rate of development, with larger-brained animals taking longer to reach adulthood. Humans are at the far end of this spectrum. If this theory is correct, and the development of large brains accounts for the teenage growth spurt, the origin of adolescence should have been with the evolution of our own species (Homo sapiens) and Neanderthals, starting almost 200,000 years ago. The trouble is, some of the fossil evidence seems to tell a different story."
    },
    {
        "text": "The human fossil record is extremely sparse, and the number of fossilised children minuscule. Nevertheless, in the past few years anthropologists have begun to look at what can be learned of the lives of our ancestors from these youngsters. One of the most studied is the famous Turkana boy, an almost complete skeleton of Homo erectus from 1.6 million years ago found in Kenya in 1984. Accurately assessing how old someone is from their skeleton is a tricky business. Even with a modern human, you can only make a rough estimate based on the developmental stage of teeth and bones and the skeleton’s general size. You need as many developmental markers as possible to get an estimate of age. The Turkana boy’s teeth made him 10 or 11 years old. The features of his skeleton put him at 13, but he was as tall as a modern 15-year-old. Susan Anton of New York University points to research by Margaret Clegg who studied a collection of 18th- and 19th-century skeletons whose ages at death were known. When she tried to age the skeletons without checking the records, she found similar discrepancies to those of the Turkana boy. One 10-year-old boy, for example, had a dental age of 9, the skeleton of a 6-year-old but was tall enough to be 11. ‘The Turkana kid still has a rounded skull, and needs more growth to reach the adult shape,’ Anton adds. She thinks that Homo erectus had already developed modern human patterns of growth, with a late, if not quite so extreme, adolescent spurt. She believes Turkana boy was just about to enter it."
    },
    {
        "text": "If Anton is right, that theory contradicts the orthodox idea linking late growth with development of a large brain. Anthropologist Steven Leigh from the University of Illinois goes further. He believes the idea of adolescence as catch-up growth does not explain why the growth rate increases so dramatically. He says that many apes have growth spurts in particular body regions that are associated with reaching maturity, and this makes sense because by timing the short but crucial spells of maturation to coincide with the seasons when food is plentiful, they minimise the risk of being without adequate food supplies while growing. What makes humans unique is that the whole skeleton is involved. For Leigh, this is the key."
    },
    {
        "text": "According to his theory, adolescence evolved as an integral part of efficient upright locomotion, as well as to accommodate more complex brains. Fossil evidence suggests that our ancestors first walked on two legs six million years ago. If proficient walking was important for survival, perhaps the teenage growth spurt has very ancient origins. While many anthropologists will consider Leigh’s theory a step too far, he is not the only one with new ideas about the evolution of teenagers."
    },
    {
        "text": "Another approach, which has produced a surprising result, relies on the minute analysis of tooth growth. Every nine days or so the growing teeth of both apes and humans acquire ridges on their enamel surface. These are like rings in a tree trunk: the number of them tells you how long the crown of a tooth took to form. Across mammals, the rate at which teeth develop is closely related to how fast the brain grows and the age you mature. Teeth are good indicators of life history because their growth is less related to the environment and nutrition than is the growth of the skeleton."
    },
    {
        "text": "A more decisive piece of evidence came last year, when researchers in France and Spain published their findings from a study of Neanderthal teeth. Neanderthals had much faster tooth growth than Homo erectus who went before them, and hence, possibly, a shorter childhood. Lead researcher Fernando Ramirez-Rozzi thinks Neanderthals died young — about 25 years old — primarily because of the cold, harsh environment they had to endure in glacial Europe. They evolved to grow up quicker than their immediate ancestors. Neanderthals and Homo erectus probably had to reach adulthood fairly quickly, without delaying for an adolescent growth spurt. So it still looks as though we are the original teenagers."
    }
]

data["reading"][0]["paragraphs"] = p1_paragraphs
data["reading"][1]["paragraphs"] = p2_paragraphs
data["reading"][2]["paragraphs"] = p3_paragraphs

with open(path, "w") as f:
    json.dump(data, f, indent=2)

print("✅ Test 2 Reading Passages 1, 2, and 3 updated 100% verbatim!")
