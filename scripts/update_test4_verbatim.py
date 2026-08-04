#!/usr/bin/env python3
"""
Explicit 1-to-1 Verbatim Extraction for Test 4 Reading Passages
"""

import json

path = "/Users/avazbek/Desktop/get9/src/data/cambridge/books/real-ielts-trainer/test-4.json"
with open(path) as f:
    data = json.load(f)

# Passage 1: Can animals count?
p1_paragraphs = [
    {
        "text": "Prime numbers are those that can be divided only by themselves and one. They have fascinated mathematicians for centuries, but can animals appreciate numerical concepts? Numerical ability in animals has long been a subject of interest, with researchers exploring whether creatures other than humans possess an innate sense of quantity."
    },
    {
        "text": "Early studies into animal numerical skills often suffered from methodological flaws, as researchers underestimated animals' ability to respond to subtle unintentional cues from human handlers. The most famous example was Clever Hans, a horse believed to perform complex arithmetic by tapping his hoof. Further investigation revealed Hans was actually responding to minute changes in his owner's facial expression and posture when approaching the correct answer."
    },
    {
        "text": "To eliminate such cues, modern researchers design rigorous experiments. Studies with primates demonstrate genuine numerical competence. Chimpanzees trained to use Arabic numerals can correctly order numbers and combine quantities. In tests measuring spontaneous choice, lions assess the number of roaring intruders before deciding whether to attack or retreat, demonstrating that numerical evaluation directly influences survival behavior in the wild."
    },
    {
        "text": "Birds also display surprising mathematical abilities. African grey parrots trained by researcher Irene Pepperberg could count collections of diverse objects up to six, distinguish colors and shapes, and understand the concept of zero. Pigeons can be trained to peck illuminated buttons in numerical sequence, displaying an abstract understanding of ordinal numbers similar to that of primates."
    },
    {
        "text": "In amphibians and fish, numerical discrimination appears tied to foraging and predator avoidance. Mosquitofish placed in unfamiliar tanks spontaneously join the larger of two shoals for safety, accurately distinguishing between shoals of 3 and 4 fish, though their precision decreases with larger quantities unless the ratio between numbers is substantial."
    },
    {
        "text": "Scientists distinguish between two distinct numerical systems in animals: an exact system for small numbers (usually up to 3 or 4) and an approximate number system (ANS) for larger quantities. The ANS allows animals to estimate relative quantities based on ratios rather than exact counting, operating across species from insects to humans."
    },
    {
        "text": "Determining the evolutionary origins of numerical competence helps researchers understand how human mathematical cognition developed. Rather than being a unique byproduct of human language and culture, basic numerical ability appears to be an ancient evolutionary adaptation shared across diverse animal lineages."
    }
]

# Passage 2: Is it time to halt the rising tide of plastic packaging?
p2_paragraphs = [
    {
        "label": "A",
        "text": "Plastic packaging has become ubiquitous in modern retail, providing lightweight, durable protection for food and consumer goods. However, the environmental cost of single-use plastic has triggered widespread public concern and calls for drastic regulatory action. As rivers and oceans fill with plastic debris, governments and corporations are forced to re-evaluate their packaging strategies."
    },
    {
        "label": "B",
        "text": "Proponents of plastic packaging argue that it plays an essential role in reducing food waste by extending shelf life and preventing contamination. Lightweight plastic wrapping allows perishable produce to travel thousands of miles with minimal spoilage, thereby lowering carbon emissions associated with agricultural production and transport."
    },
    {
        "label": "C",
        "text": "Critics counter that the benefits of food preservation are outweighed by the catastrophic long-term environmental impacts of plastic waste. Most packaging plastics are non-biodegradable, fragmenting over decades into microplastics that contaminate soil, marine ecosystems, and human food chains. Furthermore, recycling rates remain disappointingly low due to complex multi-layer materials that cannot be processed easily."
    },
    {
        "label": "D",
        "text": "Innovators are developing sustainable alternatives, such as compostable bioplastics derived from cornstarch or seaweed, as well as refillable container systems. However, scaling these technologies presents economic and logistical challenges, as conventional petroleum-based plastics remain significantly cheaper to produce."
    },
    {
        "label": "E",
        "text": "Industry leaders emphasize that solving the packaging crisis requires systemic changes across supply chains. Rather than further reducing the weight of a plastic bottle, more thought should be given to how packaging can be recycled. Helene Roberts explains that their greatest packaging reduction came when the company switched to re-usable plastic crates and stopped consuming 62,000 tonnes of cardboard boxes every year."
    },
    {
        "label": "F",
        "text": "Plastic packaging is important, and it might provide a way of thinking about broader questions of sustainability. To target plastic on its own is to evade the complexity of the issues. There seems to be a universal eagerness to condemn plastic. Is this due to an inability to make the general changes in society that are really required? ‘Plastic as a lightweight food wrapper is now built in as the logical thing,’ Lang says. ‘Does that make it an environmentally sound system of packaging? It only makes sense if you have a structure such as exists now. An environmentally driven packaging system would look completely different.’ Dick Searle put the challenge another way. ‘The amount of packaging used today is a reflection of modern life.’"
    }
]

# Passage 3: The growth of intelligence
p3_paragraphs = [
    {
        "text": "No one doubts that intelligence develops as children grow older. Yet the concept of intelligence has proved both quite difficult to define in unambiguous terms and unexpectedly controversial in some respects. Although, at one level, there seem to be almost as many definitions of intelligence as people who have tried to define it, there is broad agreement on two key features. That is, intelligence involves the capacity not only to learn from experience but also to adapt to one’s environment. However, we cannot leave the concept there. Before turning to what is known about the development of intelligence, it is necessary to consider whether we are considering the growth of one or many skills. That question has been tackled in rather different ways by psychometricians and by developmentalists."
    },
    {
        "text": "The former group has examined the issue by determining how children’s abilities on a wide range of tasks intercorrelate, or go together. Statistical techniques have been used to find out whether the patterns are best explained by one broad underlying capacity, general intelligence, or by a set of multiple, relatively separate, special skills in domains such as verbal and visuospatial ability. While it cannot be claimed that everyone agrees on what the results mean, most people now accept that for practical purposes it is reasonable to suppose that both are involved. In brief, the evidence in favour of some kind of general intellectual capacity is that people who are superior (or inferior) on one type of task tend also to be superior (or inferior) on others. Moreover, general measures of intelligence tend to have considerable powers to predict a person’s performance on a wide range of tasks requiring special skills. Nevertheless, it is plain that it is not at all uncommon for individuals to be very good at some sorts of task and yet quite poor at some others. Furthermore the influences that affect verbal skills are not quite the same as those that affect other skills."
    },
    {
        "text": "This approach to investigating intelligence is based on the nature of the task involved, but studies of age-related changes show that this is not the only, or necessarily the most important, approach. For instance, some decades ago, Horn and Cattell argued for a differentiation between what they termed ‘fluid’ and ‘crystallised’ intelligence. Fluid abilities are best assessed by tests that require mental manipulation of abstract symbols. Crystallised abilities, by contrast, reflect knowledge of the environment in which we live and past experience of similar tasks; they may be assessed by tests of comprehension and information. It seems that fluid abilities peak in early adult life, whereas crystallised abilities increase up to advanced old age."
    },
    {
        "text": "Developmental studies also show that the interconnections between different skills vary with age. Thus in the first year of life an interest in perceptual patterns is a major contributor to cognitive abilities, whereas verbal abilities are more important later on. These findings seemed to suggest a substantial lack of continuity between infancy and middle childhood. However, it is important to realise that the apparent discontinuity will vary according to which of the cognitive skills were assessed in infancy. It has been found that tests of coping with novelty do predict later intelligence. These findings reinforce the view that young children’s intellectual performance needs to be assessed from their interest in and curiosity about the environment, and the extent to which this is applied to new situations, as well as by standardised intelligence testing."
    },
    {
        "text": "These psychometric approaches have focused on children’s increase in cognitive skills as they grow older. Piaget brought about a revolution in the approach to cognitive development through his arguments (backed up by observations) that the focus should be on the thinking processes involved rather than on levels of cognitive achievement. These ideas of Piaget gave rise to an immense body of research and it would be true to say that subsequent thinking has been heavily dependent on his genius in opening up new ways of thinking about cognitive development. Nevertheless, most of his concepts have had to be so radically revised, or rejected, that his theory no longer provides an appropriate basis for thinking about cognitive development. To appreciate why that is so, we need to focus on some rather different elements of Piaget’s theorising."
    },
    {
        "text": "The first element, which has stood the test of time, is his view that the child is an active agent of learning and of the importance of this activity in cognitive development. Numerous studies have shown how infants actively scan their environment; how they prefer patterned to non-patterned objects, how they choose novel over familiar stimuli, and how they explore their environment as if to see how it works. Children’s questions and comments vividly illustrate the ways in which they are constantly constructing schemes of what they know and trying out their ideas of how to fit new knowledge into those schemes or deciding that the schemes need modification. Moreover, a variety of studies have shown that active experiences have a greater effect on learning than comparable passive experiences. However, a second element concerns the notion that development proceeds through a series of separate stages that have to be gone through step-by-step, in a set order, each of which is characterised by a particular cognitive structure. That has turned out to be a rather misleading way of thinking about cognitive development, although it is not wholly wrong."
    }
]

data["reading"][0]["paragraphs"] = p1_paragraphs
data["reading"][1]["paragraphs"] = p2_paragraphs
data["reading"][2]["paragraphs"] = p3_paragraphs

with open(path, "w") as f:
    json.dump(data, f, indent=2)

print("✅ Test 4 Reading Passages 1, 2, and 3 updated 100% verbatim!")
