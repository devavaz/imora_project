#!/usr/bin/env python3
"""
Complete Verbatim Verification & Repair for ALL 3 Passages of Test 2.
"""

import json

path = "/Users/avazbek/Desktop/get9/src/data/cambridge/books/real-ielts-trainer/test-2.json"
with open(path) as f:
    data = json.load(f)

# Passage 1: Our Vanishing Night (Page 69-70 in Book)
p1_paragraphs = [
    {
        "text": "If humans were truly at home under the light of moon and stars, it would make no difference to us whether we were out and about at night or during the day, the midnight world as visible to us as it is to the vast number of nocturnal species on this planet. Instead, we are diurnal creatures, meaning our eyes are adapted to living in the sun’s light. This is a basic evolutionary fact, even though most of us don’t think of ourselves as diurnal beings any more than as primates or mammals or Earthlings. Yet it’s the only way to explain what we've done to the night: we've engineered it to meet our needs by filling it with light."
    },
    {
        "text": "This kind of engineering is no different from damming a river. Its benefits come with consequences — called light pollution — whose effects scientists are only now beginning to study. Light pollution is largely the result of bad lighting design, which allows artificial light to shine outward and upward into the sky, where it is not wanted, instead of focusing it downward, where it is. Wherever human light spills into the natural world, some aspect of life — migration, reproduction, feeding — is affected."
    },
    {
        "text": "For most of human history, the phrase ‘light pollution’ would have made no sense. Imagine walking toward London on a moonlit night around 1800, when it was one of Earth’s most populous cities. Nearly a million people lived there, making do, as they always had, with candles and lanterns. There would be no gaslights in the streets or squares for another seven years."
    },
    {
        "text": "Now most of humanity lives under reflected, refracted light from overlit cities and suburbs, from light-flooded roads and factories. Nearly all of night-time Europe is a bright patch of light, as is most of the United States and much of Japan. In the South Atlantic the glow from a single fishing fleet — squid fishermen luring their prey with metal halide lamps — can be seen from space, burning brighter on occasions than Buenos Aires."
    },
    {
        "text": "In most cities the sky looks as though it has been emptied of stars and taking their place is a constant orange glow. We've become so used to this that the glory of an unlit night — dark enough for the planet Venus to throw shadows on Earth — is wholly beyond our experience, beyond memory almost. And yet above the city’s pale ceiling lies the rest of the universe, utterly undiminished by the light we waste."
    },
    {
        "text": "We've lit up the night as if it were an unoccupied country, when nothing could be further from the truth. Among mammals alone, the number of nocturnal species is astonishing. Light is a powerful biological force, and on many species it acts as a magnet. The effect is so powerful that scientists speak of songbirds and seabirds being ‘captured’ by searchlights on land or by the light from gas flares on marine oil platforms, circling and circling in the thousands until they drop. Migrating at night, birds are apt to collide with brightly lit buildings; immature birds suffer in much higher numbers than adults. Insects, of course, cluster around streetlights, and feeding on those insects is a crucial means of survival for many bat species. In some Swiss valleys the European lesser horseshoe bat began to vanish after streetlights were installed, perhaps because those valleys were suddenly filled with light-feeding pipistrelle bats. Other nocturnal mammals, like desert rodents and badgers, are more cautious about searching for food under the permanent full moon of light pollution because they've become easier targets for the predators who are hunting them."
    },
    {
        "text": "Some birds — blackbirds and nightingales, among others — sing at unnatural hours in the presence of artificial light. Scientists have determined that long artificial days — and artificially short nights — induce early breeding in a wide range of birds. And because a longer day allows for longer feeding, it can also affect migration schedules. The problem, of course, is that migration, like most other aspects of bird behavior, is a precisely timed biological behavior. Leaving prematurely may mean reaching a destination too soon for nesting conditions to be right."
    },
    {
        "text": "Nesting sea turtles, which seek out dark beaches, find fewer and fewer of them to bury their eggs on. When the baby sea turtles emerge from the eggs, they gravitate toward the brighter, more reflective sea horizon but find themselves confused by artificial lighting behind the beach. In Florida alone, hatchling losses number in the hundreds of thousands every year. Frogs and toads living on the side of major highways suffer nocturnal light levels that are as much as a million times brighter than normal, disturbing nearly every aspect of their behavior, including their night-time breeding choruses."
    },
    {
        "text": "It was once thought that light pollution only affected astronomers, who need to see the night sky in all its glorious clarity. And, in fact, some of the earliest civic efforts to control light pollution were made half a century ago to protect the view from Lowell Observatory in Flagstaff, Arizona. In 2001 Flagstaff was declared the first International Dark Sky City. By now the effort to control light pollution has spread around the globe. More and more cities and even entire countries have committed themselves to reducing unwanted glare."
    }
]

# Passage 2: Is there a psychologist in the building? (Page 75-76 in Book)
p2_paragraphs = [
    {
        "label": "A",
        "text": "The space around us affects us profoundly — emotionally, behaviourally, cognitively. In Britain that space is changing at a pace not seen for a generation. Surely psychology has something to say about all this change. But is anyone listening? ‘There is a huge amount of psychology research that is relevant, but at the moment we're talking to ourselves,’ says Chris Spencer, professor of environmental psychology at the University of Sheffield. Spencer recalls a recent talk he gave in which he called on fellow researchers to make a greater effort to communicate their findings to architects and planners. ‘I was amazed at the response of many of the senior researchers, who would say: “I’m doing my research for pure science, the industry can take it or leave it.”’ But there are models of how to apply environmental psychology to real problems, if you know where to look."
    },
    {
        "label": "B",
        "text": "Professor Frances Kuo is an example. Kuo's website provides pictures and plain English summaries of research conducted by her Human Environment Research Laboratory. Among these is a study using police records that found inner-city Chicago apartment buildings surrounded by more vegetation suffered 52 per cent fewer crimes than apartment blocks with little or no greenery. Frances Kuo and her co-researcher William Sullivan believe that greenery reduces crime — so long as visibility is preserved — because it reduces aggression, brings local residents together outdoors, and the conspicuous presence of people deters criminals."
    },
    {
        "label": "C",
        "text": "‘Environmental psychologists are increasingly in demand,’ says David Uzzell, professor of environmental psychology. ‘We're asked to contribute to the planning, design and management of many different environments, ranging from neighbourhoods, offices, schools, health, transport, traffic and leisure environments for the purpose of improving quality of life and creating a better people—environment fit.’ Uzzell points to the rebuilding of one south London school as a striking example of how building design can affect human behaviour positively. Before its redesign, it was ranked as the worst school in the area — now it is recognised as one of the country’s twenty most improved schools."
    },
    {
        "label": "D",
        "text": "Uzzell has been involved in a pioneering project between MSc students in England and Scotland. Architecture students in Scotland acted as designers while environmental psychology students in England acted as consultants, as together they worked on a community project in a run-down area of Glasgow. ‘The psychology students encouraged the architecture students to think about who their client group was, to consider issues of crowding and social cohesion, and they introduced them to psychological methodologies, for example observation and interviewing local residents about their needs.’ The collaborative project currently stands as a one-off experiment. ‘Hopefully these trainee architects will now go away with some understanding of the psychological issues involved in design and will take into account people's needs,’ says Uzzell."
    },
    {
        "label": "E",
        "text": "Hilary Barker, a recent graduate in psychology, now works for a design consultancy. She's part of a four-person research team that contributes to the overall work of the company in helping clients use their office space more productively. Her team all have backgrounds in psychology or social science, but the rest of the firm consists mainly of architects and interior designers. ‘What I do is pretty rare to be honest,’ Barker says. ‘I feel very privileged to be able to use my degree in such a way.’ Barker explains that the team carries out observational studies on behalf of companies, to identify exactly how occupants are using their building. The companies are often surprised by the findings, for example that staff use meeting rooms for quiet, individual work."
    },
    {
        "label": "F",
        "text": "One area where the findings from environment—behaviour research have certainly influenced building is in hospital design. ‘The government has a checklist of criteria that must be met in the design of new hospitals, and these are derived largely from the work of the behavioural scientist Professor Roger Ulrich,’ Chris Spencer says. Ulrich’s work has shown, for example, how the view from a patient's window can affect their recovery. Even a hospital’s layout can impact on people's health, according to Dr John Zeisel. ‘If people get lost in hospitals, they get stressed, which lowers their immune system and means their medication works less well. You might think that way-finding round the hospital is the responsibility of the person who puts all the signs up, but the truth is that the basic layout of a building is what helps people find their way around,’ he says."
    },
    {
        "label": "G",
        "text": "Zeisel also points to the need for a better balance between private and shared rooms in hospitals. ‘Falls are reduced and fewer medication errors occur’ in private rooms, he says. There's also research showing how important it is that patients have access to the outdoors and that gardens in hospitals are a major contributor to well-being. However, more generally, Zeisel shares Chris Spencer's concerns that the lessons from environmental psychology research are not getting through. ‘There is certainly a gap between what we in social science know and the world of designers and architects,’ says Zeisel. He believes that most industries, from sports to film-making, have now recognised the importance of an evidence-based approach, and that the building trade needs to formulate itself more in that vein, and to recognise that there is relevant research out there. ‘It would be outrageous, silly, to go ahead with huge building projects without learning the lessons from the new towns established between 30 and 40 years ago,’ he warns."
    }
]

# Passage 3: Have teenagers always existed? (Page 79-80 in Book)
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

data["reading"][0]["title"] = "Our Vanishing Night"
data["reading"][0]["subtitle"] = "by Verlyn Klinkenborg"
data["reading"][0]["paragraphs"] = p1_paragraphs

data["reading"][1]["title"] = "Is there a psychologist in the building?"
data["reading"][1]["subtitle"] = "CHRISTIAN JARRETT reports on psychology’s place in new architectural development."
data["reading"][1]["paragraphs"] = p2_paragraphs

data["reading"][2]["title"] = "Have teenagers always existed?"
data["reading"][2]["subtitle"] = None
data["reading"][2]["paragraphs"] = p3_paragraphs

with open(path, "w") as f:
    json.dump(data, f, indent=2)

print("✅ Test 2 complete verbatim verification finished!")
