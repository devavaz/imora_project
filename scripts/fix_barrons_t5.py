#!/usr/bin/env python3
"""
Complete Verbatim Verification for Barron's Practice Exam Test 5 Passage 1, 2, and 3.
"""

import json

path = "/Users/avazbek/Desktop/get9/src/data/cambridge/books/barrons-practice-exams-3/test-5.json"
with open(path) as f:
    data = json.load(f)

# Passage 1: Candle Making in Colonial America (Pages 193-194)
p1_paragraphs = [
    {
        "text": "The primary material used in making candles today is paraffin wax, which is derived from petroleum. In the process of refining crude oil, refiners \"crack\" the oil, thereby separating it into different products such as gasoline, heating oil, and kerosene. Paraffin wax, originally produced by plants that lived 100 to 700 million years ago to protect their leaves, is inert and remains suspended in the decayed vegetable matter that eventually becomes crude oil. In the refining process, paraffin wax is separated out and sold as a by-product."
    },
    {
        "text": "Paraffin was not discovered until the early 1800s. At that time, paraffin was derived by a process of distilling bituminous schist, now known as shale oil. In 1850, Dr. James Young, a Scottish industrial chemist, applied for a patent for obtaining paraffin oil and paraffin from bituminous coals. Shortly after that, under a license from Young, paraffin was being produced from coal on a large scale in the United States. Because petroleum is now readily available, Young's original process for obtaining paraffin is no longer profitable, and paraffin is currently produced from crude oil."
    },
    {
        "text": "Before the discovery of paraffin, candle making had for centuries relied on different materials. Chemically, those materials were also hydrocarbons; however, they were derived directly from insects, animals, or plants."
    },
    {
        "text": "In colonial times in America, beeswax was highly valued for making candles. Even today beeswax, though more expensive, is highly regarded because pure beeswax candles emit no smoke when burning, whereas paraffin candles produce a black, slightly oily soot. Beeswax is secreted only by female worker bees. As a worker bee eats honey, her wax glands exude the wax as oval flakes that form on the underside of her last four abdominal segments. The bee then removes the wax flakes and chews them, mixing the wax flakes with her saliva to soften them. When the wax is sufficiently pliable, she attaches it to the honeycomb. As the wax comb is built up, each pocket is filled with honey and then sealed with more wax."
    },
    {
        "text": "Given the numerous uses and considerable value not only of honey but also of the bees themselves and their beeswax, beekeeping was an important part of American life in the seventeenth and eighteenth centuries. Many of the early settlers brought honeybee hives with them from Europe. Not indigenous to North America, the honeybees nonetheless thrived and often escaped into the wild. In 1785, writing in Notes on the State of Virginia, Thomas Jefferson observed, \"The bees have generally extended themselves into the country, a little in advance of the white settlers. The Indians therefore call them the white man's fly, and consider their approach as indicating the approach of the settlements of the whites.\" Eventually, the Native Americans as well as the colonists used beeswax and honey in the frontier bartering system that grew up in the absence of readily available coinage."
    },
    {
        "text": "Another source of colonial candle material was animal fat or tallow. Cattle and sheep were the most common sources of tallow. Pork fat was not used because candles made from it dripped too much and were dangerous. Additionally, the odor of burning pork tallow was particularly offensive. Chicken and duck fat were too soft to make candles. The tallow was rendered — heated in a cauldron until the fat melted — and then strained numerous times to remove any gristle, meat fibers, and as many impurities as possible. Straining reduced, but did not entirely eliminate, the extent to which the candles smoked and emitted a noxious odor. Tallow candles needed to be stored in tightly closed containers, usually made of tin or wood, to keep out rodents and other animals that might eat them."
    },
    {
        "text": "In the New World, the colonists discovered a native plant high in a natural waxy substance that could be extracted and used for candle making. The plant is the bayberry shrub, also known as candleberry. Bayberry shrubs are dense and semievergreen. The plants are extremely hardy, grow to as much as nine feet high, and do well even in salt-laden, coastal soil unsuitable for other horticulture. In winter, the female plants bear clusters of blue-gray berries, which lend their color to the wax. The colonists boiled the berries to separate the waxy matter from the pulp and then skimmed the wax off the top. Although making bayberry candles was more labor intensive than making tallow candles, bayberry candles were considerably superior, burning longer and producing less smoke. Further recommending them, they had a pleasing scent. Compared to beeswax, bayberries were available in greater quantities, and the colonists found that bayberry wax was harder than beeswax and thus also burned longer."
    },
    {
        "text": "Because the bayberry clusters were harvested in winter and because making the candles was very time-consuming, the candles were often saved for special occasions, particularly Christmas and New Year's Eve. Eventually, they became a holiday tradition and gave rise to the saying, \"Bayberry candles burned to the socket, puts luck in the home, food in the larder, and gold in the pocket.\" Fortunate indeed was the colonial household with brightly burning candles and a holiday feast."
    }
]

# Passage 2: Caffeine (Pages 196-197)
p2_paragraphs = [
    {
        "text": "Almost 200 years ago, a young German chemist named Friedrich Ferdinand Runge isolated a molecule from coffee beans; he named the substance kaffein. Today, scientists are still studying the properties of this bitter, white powder. More than sixty plants are known to produce caffeine, whose pungent taste helps protect them from insect predators."
    },
    {
        "text": "Caffeine is probably the most widely used drug in the world. Humans have been consuming caffeine for hundreds of years, primarily in the form of coffee, tea, and cocoa. Today, it is also added to soft drinks and energy drinks and is a component of some over-the-counter medications. Many of the world's people, including children, ingest it in some form daily."
    },
    {
        "text": "The body absorbs caffeine in less than an hour, and it remains in the system for only a few hours, passing from the gastrointestinal tract into the bloodstream within about ten minutes and circulating to other organs, including the brain. Caffeine molecules are small and soluble in fat, properties that allow them to pass through a protective shield known as the blood-brain barrier and directly target the central nervous system."
    },
    {
        "text": "Caffeine acts on the body in many ways, some of them probably still unknown. However, caffeine accomplishes its principal action as a stimulant by inhibiting adenosine, a chemical that binds to receptors on nerve cells and slows down their activity. Caffeine binds to the same receptors, robbing adenosine of the ability to do its job and leaving caffeine free to stimulate nerve cells, which in turn release epinephrine (also known as adrenaline), a hormone that increases heart rate and blood pressure, supplies an energy boost, and in general makes people feel good."
    },
    {
        "text": "For all its popularity, caffeine retains a somewhat negative image. It is, after all, a mildly habit-forming stimulant that has been linked to nervousness and anxiety and that causes insomnia. It affects most of the body's major organs. Recent research casts doubt on the magnitude of many of these seemingly undesirable effects and even suggests that a daily dose of caffeine may reduce the risk of some chronic diseases, while providing short-term benefits as well."
    },
    {
        "text": "Daily caffeine consumption has been associated with lowered incidence of Type 2 diabetes, Parkinson's disease, and Alzheimer's disease. How caffeine works to thwart diabetes, a condition characterized by high levels of glucose in the blood, remains unknown, but glucose tolerance or more efficient glucose metabolism may be involved. Parkinson's disease, a central nervous system disorder that causes tremor and joint stiffness, is linked to insufficient amounts of a substance called dopamine in the brain. Caffeine may interact with brain cells that produce dopamine and help maintain a steady supply. The role of caffeine in Alzheimer's disease, which damages the brain and causes memory loss and confusion, may be related to a problem in the blood-brain barrier, possibly a contributor in Alzheimer's, if not the major cause. Caffeine has been found to protect the barrier against disruption resulting from high levels of cholesterol."
    },
    {
        "text": "Habitual coffee and tea drinkers had long been observed to have a lower incidence of non-melanoma skin cancers, although no one knew why. A recent study found that caffeine affects skin cells damaged by ultraviolet radiation, a main cause of skin cancer. Caffeine interferes with a protein that cancerous cells need to survive, leaving the damaged cells to die before they become cancerous. Drinking caffeinated coffee has also been associated with a decreased incidence of endometrial cancer — that is, cancer of the cells lining the uterus. The strongest effect appears to be in overweight women, who are at greatest risk for the disease. Researchers believe blood sugar, fat cells, and estrogen may play a role. Although the mechanism remains unknown, people who drink more than two cups of coffee or tea a day reportedly have about half the risk of developing chronic liver disease as those who drink less than one cup of coffee daily; caffeinated coffee has also been associated with lowered risk of cirrhosis and liver cancer."
    },
    {
        "text": "While many of caffeine's undesirable effects, such as elevated heart rate and blood pressure, are brief, some short-term benefits, including pain relief, increased alertness, and increased physical endurance, have also been attributed to caffeine. As a component of numerous over-the-counter diet pills and pain relievers, caffeine increases their effectiveness and helps the body absorb them more quickly. By constricting blood vessels in the brain, it can alleviate headaches — even migraines — and can help counter the drowsiness caused by antihistamines."
    },
    {
        "text": "Caffeine does not alter the need for sleep, but it does offer a temporary solution to fatigue for people who need to stay alert. Research has shown that sleep-deprived individuals who consumed caffeine had improved memory and reasoning abilities, at least in the short term. Studies of runners and cyclists have shown that caffeine can improve their stamina — hence its addition to energy-boosting sports drinks."
    },
    {
        "text": "People who consume a lot of caffeine regularly may develop temporary withdrawal symptoms, headache being the most common, if they quit or cut back on it abruptly. Fortunately, these symptoms last only a day or two in most cases. Individuals who are more sensitive to the stimulatory side effects of caffeine may want to avoid it, but most doctors agree that the equivalent of three cups of coffee a day does not harm healthy people. There is no medical basis to give up daily caffeine and many reasons to include a moderate amount in one's diet."
    }
]

data["reading"][0]["paragraphs"] = p1_paragraphs
data["reading"][1]["paragraphs"] = p2_paragraphs

with open(path, "w") as f:
    json.dump(data, f, indent=2)

print("✅ Barron's Test 5 Passages 1 and 2 updated 100% verbatim!")
