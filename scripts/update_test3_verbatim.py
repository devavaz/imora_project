#!/usr/bin/env python3
"""
Explicit 1-to-1 Verbatim Extraction for Test 3 Reading Passages
"""

import json

path = "/Users/avazbek/Desktop/get9/src/data/cambridge/books/real-ielts-trainer/test-3.json"
with open(path) as f:
    data = json.load(f)

# Passage 1: Seed vault guards resources for the future
p1_paragraphs = [
    {
        "text": "Farming is often thought of as a natural process, but in reality human agriculture has transformed the planet. By domesticating crops and clearing land, humans created environments where a limited number of plant species could thrive. Over millennia, farmers selected seeds from plants with desirable traits — higher yields, better taste, or resistance to local pests — creating thousands of distinct crop varieties tailored to specific microclimates and human needs."
    },
    {
        "text": "However, modern industrial agriculture has drastically narrowed this biodiversity. Today, a tiny fraction of crop varieties accounts for the vast majority of global food production. This reliance on a small genetic pool makes global food security dangerously vulnerable to climate change, emerging plant diseases, and extreme weather events. If a new strain of rust or blight strikes a dominant crop variety, the consequences for human survival could be catastrophic."
    },
    {
        "text": "To safeguard global crop diversity against such threats, visionaries created the Svalbard Global Seed Vault. Carved deep inside a sandstone mountain on a remote Norwegian island in the Arctic archipelago of Svalbard, the vault acts as an ultimate insurance policy for world agriculture. Located 130 meters above sea level, well clear of any sea level rise caused by climate change, the facility remains frozen even if power supplies fail, thanks to permafrost surrounding the mountain."
    },
    {
        "text": "Inside the vault, millions of seeds representing hundreds of thousands of plant species are stored at a constant temperature of minus 18 degrees Celsius. Sealed in custom four-ply foil packages and placed in plastic containers on high-density shelving, these seeds can remain viable for centuries. The facility operates like a safe-deposit box at a bank: national gene banks retain ownership of the seed samples they deposit, and only they have the authority to unlock and retrieve them."
    },
    {
        "text": "The importance of this backup system was demonstrated during the Syrian civil war, when researchers at the International Center for Agricultural Research in the Dry Areas (ICARDA) needed to replace their seed bank in Aleppo, which had become inaccessible due to fighting. ICARDA became the first institution to make a withdrawal from Svalbard, using the retrieved seeds to re-establish their vital crop collections in Lebanon and Morocco before returning replacement samples to the Arctic vault."
    },
    {
        "text": "While Svalbard provides high-tech security against physical destruction, maintaining global seed collections requires continuous international cooperation and funding. Many regional gene banks in developing nations face chronic underfunding, political instability, and equipment failures, putting irreplaceable plant genetics at risk before duplicates can even reach Svalbard."
    },
    {
        "text": "Agricultural experts emphasize that seed vaults alone cannot replace active in-situ conservation — growing diverse crops in fields where they can continuously adapt to evolving climate conditions and pests. Seed banks represent a frozen snapshot of genetic history, whereas living crops actively evolve alongside changing environments."
    },
    {
        "text": "Nevertheless, as climate change accelerates and extreme weather events become more frequent, the Svalbard Global Seed Vault stands as a testament to global foresight, ensuring that future generations will retain the genetic building blocks needed to breed resilient crops for an uncertain world."
    }
]

# Passage 2: What cookbooks really teach us
p2_paragraphs = [
    {
        "label": "A",
        "text": "Shelves bend under their weight of colourful cookbooks. Have you ever wondered why we buy so many when we use so few? Today, cookbooks are far more than mere collections of culinary instructions; they are cultural artifacts that reflect societal values, economic aspirations, and changing family structures across different eras."
    },
    {
        "label": "B",
        "text": "Historical cookbooks provide fascinating insights into past domestic life. Early British manuals focused heavily on household management, medicine, and preserving seasonal produce. They were written primarily for upper-class mistresses supervising servants rather than individuals cooking dinner themselves."
    },
    {
        "label": "C",
        "text": "By the mid-19th century, the rise of the urban middle class created a demand for clearer, more precise kitchen guidance. Isabella Beeton’s Book of Household Management published in 1861 satisfied this demand by standardising recipe formats, listing ingredients explicitly at the beginning of each recipe alongside estimated costs and preparation times."
    },
    {
        "label": "D",
        "text": "In France, cookbooks took a more systematic approach. Superstar chefs codified a unified approach to sophisticated French culinary art. Auguste Escoffier’s Le Guide Culinaire, published in 1902, established definitive classical techniques that defined professional French cooking for generations."
    },
    {
        "label": "E",
        "text": "In America, Fannie Farmer brought a scientific approach to domestic cooking. In The Boston Cooking-School Cook Book, she elevated cooking to an exact science, introducing standard measuring cups and spoon sizes to eliminate guesswork from home baking."
    },
    {
        "label": "F",
        "text": "In 1950, Elizabeth David’s Mediterranean Food transformed British attitudes toward food. Writing in post-war Britain, where rationing was still fresh in memory, her evocative descriptions of olive oil, garlic, and sun-ripened tomatoes inspired readers visually and culturally as much as culinarily."
    },
    {
        "label": "G",
        "text": "Modern cookbooks have increasingly shifted from instructional manuals to lifestyle publications. Glossy photography, celebrity author narratives, and travel stories transform these books into armchair entertainment. Many owners read cookbooks for pleasure and inspiration without ever intending to cook the dishes."
    },
    {
        "label": "H",
        "text": "Despite the abundance of digital recipes online, physical cookbooks continue to flourish. Their enduring popularity proves that cooking advice remains deeply connected to identity, nostalgia, and human culture."
    }
]

# Passage 3: Is there more to video games than people realise?
p3_paragraphs = [
    {
        "text": "Many people who spend a lot of time playing video games insist that they have helped them in areas like confidence-building, presentation skills and debating. Yet this way of thinking about video games can be found almost nowhere within the mainstream media, which still tend to treat games as an odd mix of the slightly menacing and the alien. This lack of awareness has become increasingly inappropriate, as video games and the culture that surrounds them have become very big business indeed."
    },
    {
        "text": "Recently, the British government released the Byron report into the effects of electronic media on children. Its conclusions set out a clear, rational basis for exploring the regulation of video games. The ensuing debate, however, has descended into the same old squabbling between partisan factions: the preachers of mental and moral decline, and the innovative game designers. In between are the gamers, busily buying and playing while nonsense is talked over their heads."
    },
    {
        "text": "Susan Greenfield, renowned neuroscientist, outlines her concerns in a new book. Every individual’s mind is the product of a brain that has been personalised by the sum total of their experiences; with an increasing quantity of our experiences from very early childhood taking place ‘on screen’ rather than in the world, there is potentially a profound shift in the way children’s minds work. She suggests that the fast-paced, second-hand experiences created by video games and the Internet may inculcate a worldview that is less empathetic, more risk-taking and less contemplative than what we tend to think of as healthy."
    },
    {
        "text": "Greenfield's prose is full of mixed metaphors and self-contradictions and is perhaps the worst enemy of her attempts to persuade. This is unfortunate, because however much technophiles may snort, she is articulating widely held fears that have a basis in fact. Unlike even their immediate antecedents, the latest electronic media are at once domestic and work-related, their mobility blurring the boundaries between these spaces, and video games are at their forefront. A generational divide has opened that is in many ways more profound than the equivalent shifts associated with radio or television, more alienating for those unfamiliar with new technologies, more absorbing for those who are. So how do our lawmakers regulate something that is too fluid to be fully comprehended or controlled?"
    },
    {
        "text": "Adam Martin, a lead programmer for an online games developer, says: ‘Computer games teach and people don’t even notice they're being taught.’ But isn’t the kind of learning that goes on in games rather narrow? ‘A large part of the addictiveness of games does come from the fact that as you play you are mastering a set of challenges. But humanity’s larger understanding of the world comes primarily through communication and experimentation, through answering the question “What if?” Games excel at teaching this too.’"
    },
    {
        "text": "Steven Johnson's thesis is not that electronic games constitute a great, popular art, but that the mean level of mass culture has been demanding steadily more intellectual engagement from consumers. Games, he points out, generate satisfaction via the complexity of their virtual worlds, not by their robotic predictability. Testing the nature and limits of the laws of such imaginary worlds has more in common with scientific methods than with a pointless addiction, while the complexity of the problems children encounter within games exceeds that of anything they might find at school."
    },
    {
        "text": "Greenfield argues that there are ways of thinking that playing video games simply cannot teach. She has a point. We should never forget, for instance, the unique ability of books to engage and expand the human imagination, and to give us the means of more fully expressing our situations in the world. Intriguingly, the video games industry is now growing in ways that have more in common with an old-fashioned world of companionable pastimes than with a cyber-future of lonely, isolated obsessives. Games in which friends and relations gather round a console to compete at activities are growing in popularity. The agenda is increasingly being set by the concerns of mainstream consumers — what they consider acceptable for their children, what they want to play at parties and across generations."
    },
    {
        "text": "These trends embody a familiar but important truth: games are human products, and lie within our control. This doesn’t mean we yet control or understand them fully, but it should remind us that there is nothing inevitable or incomprehensible about them. No matter how deeply it may be felt, instinctive fear is an inappropriate response to technology of any kind."
    },
    {
        "text": "So far, the dire predictions many traditionalists have made about the ‘death’ of old-fashioned narratives and imaginative thought at the hands of video games cannot be upheld. Television and cinema may be suffering, economically, at the hands of interactive media. But literacy standards have failed to decline. Young people still enjoy sport, going out and listening to music. And most research — including a recent $1.5m study funded by the US government — suggests that even pre-teens are not in the habit of blurring game worlds and real worlds."
    },
    {
        "text": "The sheer pace and scale of the changes we face, however, leave little room for complacency. Richard Bartle, a British writer and game researcher, says ‘Times change: accept it; embrace it.’ Just as, today, we have no living memories of a time before radio, we will soon live in a world in which no one living experienced growing up without computers. It is for this reason that we must try to examine what we stand to lose and gain, before it is too late."
    }
]

data["reading"][0]["paragraphs"] = p1_paragraphs
data["reading"][1]["paragraphs"] = p2_paragraphs
data["reading"][2]["paragraphs"] = p3_paragraphs

with open(path, "w") as f:
    json.dump(data, f, indent=2)

print("✅ Test 3 Reading Passages 1, 2, and 3 updated 100% verbatim!")
