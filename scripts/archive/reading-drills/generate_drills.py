import json
import os

drills = [
    {
        "id": "rd-nc-100-1",
        "question_type": "note_completion",
        "difficulty": "easy",
        "topic": "black holes",
        "source": "wikipedia/Black_hole",
        "data": {
            "passage": {
                "title": "The Enigma of Black Holes",
                "paragraphs": [
                    { "text": "A black hole is an astronomical entity so compact and dense that its gravitational pull prevents anything, including light, from escaping. Albert Einstein's revolutionary theory of general relativity, which fundamentally describes gravitation as the curvature of spacetime, predicts that any sufficiently compact mass will inevitably collapse to form a black hole. The boundary surrounding this region, representing the point of no return, is appropriately called the event horizon. In the framework of general relativity, crossing a black hole's event horizon permanently traps an object inside, yet it produces no locally detectable change to the object itself." },
                    { "text": "Furthermore, general relativity predicts that at the very heart of every black hole lies a central singularity. This is a point where the curvature of spacetime is thought to be infinite and the known laws of physics begin to break down. The concept of such extreme cosmic phenomena is not entirely new; objects whose gravitational fields are simply too strong for light to escape were first considered by scientists as early as the 18th century." },
                    { "text": "It was not until 1916, however, that the first rigorous mathematical solution of general relativity that would characterize a black hole was published. Since then, intense study has continued, leading to the discovery of supermassive black holes at the centers of nearly all galaxies. These colossal structures can contain billions of times the mass of our sun and play a crucial role in the evolution of galaxies over cosmic time." }
                ]
            },
            "group": {
                "range": [1, 5],
                "type": "note_completion",
                "instructions": "Complete the notes below. Choose NO MORE THAN TWO WORDS from the passage for each answer.",
                "wordLimit": "NO MORE THAN TWO WORDS",
                "context": "Black Hole Characteristics and History\n\nFormation and Structure\n• Einstein explained gravity as the curvature of 1_____\n• The boundary of a black hole is termed the 2_____\n• A 3_____ exists at the center, where spacetime curvature is infinite\n\nHistorical Milestones\n• Early theories about objects trapping light emerged during the 4_____\n• The earliest mathematical framework describing black holes appeared in 5_____",
                "items": [
                    { "number": 1, "prompt": "blank 1" },
                    { "number": 2, "prompt": "blank 2" },
                    { "number": 3, "prompt": "blank 3" },
                    { "number": 4, "prompt": "blank 4" },
                    { "number": 5, "prompt": "blank 5" }
                ]
            },
            "answers": {
                "1": "spacetime",
                "2": "event horizon",
                "3": "singularity",
                "4": "18th century",
                "5": "1916"
            }
        }
    },
    {
        "id": "rd-nc-100-2",
        "question_type": "note_completion",
        "difficulty": "medium",
        "topic": "coffee production",
        "source": "wikipedia/Coffee",
        "data": {
            "passage": {
                "title": "From Cherry to Cup: The Journey of Coffee",
                "paragraphs": [
                    { "text": "Coffee is one of the world's most widely consumed beverages, brewed from the carefully roasted ground seeds of the Coffea plant. Distinctly dark and inherently bitter, coffee produces a stimulating effect on humans primarily due to its high caffeine content. However, for those seeking the flavor without the stimulation, decaffeinated coffee is also widely available commercially, alongside a variety of herbal coffee substitutes." },
                    { "text": "The complex production of coffee begins when the seeds are meticulously separated from the coffee cherries, which are the fleshy fruits of the Coffea plant. This extraction process yields what is commonly known as unroasted green coffee beans. These green beans are then subjected to high temperatures during roasting, a critical step that develops the characteristic aromas and flavors. Following this, the roasted beans are ground into fine particles to prepare them for brewing." },
                    { "text": "The actual brewing process involves steeping the ground roasted beans in hot water to extract the essential oils and flavors, before the grounds are carefully filtered out. While it is predominantly served hot, chilled or iced coffee has become increasingly popular globally. The versatility of coffee allows it to be prepared and presented in numerous ways, including concentrated espresso, traditional French press, or milk-based caffè latte, catering to diverse cultural tastes." }
                ]
            },
            "group": {
                "range": [1, 6],
                "type": "note_completion",
                "instructions": "Complete the notes below. Choose NO MORE THAN TWO WORDS from the passage for each answer.",
                "wordLimit": "NO MORE THAN TWO WORDS",
                "context": "The Coffee Production Process\n\nCharacteristics\n• The beverage provides a stimulating effect because of its 1_____\n• Alternatives include 2_____ as well as other substitutes\n\nPreparation Steps\n• Seeds are removed from the fleshy 3_____ to obtain green beans\n• The beans undergo 4_____ to develop their signature taste and aroma\n• For brewing, the ground particles are steeped in hot water and then 5_____\n• It can be served hot or as 6_____, which is increasingly common",
                "items": [
                    { "number": 1, "prompt": "blank 1" },
                    { "number": 2, "prompt": "blank 2" },
                    { "number": 3, "prompt": "blank 3" },
                    { "number": 4, "prompt": "blank 4" },
                    { "number": 5, "prompt": "blank 5" },
                    { "number": 6, "prompt": "blank 6" }
                ]
            },
            "answers": {
                "1": "caffeine content",
                "2": "decaffeinated coffee",
                "3": "coffee cherries",
                "4": "roasting",
                "5": "filtered out",
                "6": "iced coffee"
            }
        }
    },
    {
        "id": "rd-nc-100-3",
        "question_type": "note_completion",
        "difficulty": "hard",
        "topic": "coral reefs",
        "source": "wikipedia/Coral_reef",
        "data": {
            "passage": {
                "title": "The Architects of the Ocean",
                "paragraphs": [
                    { "text": "A coral reef represents a vibrant and complex underwater ecosystem characterized largely by the presence of reef-building corals. These extensive natural reefs are formed from massive colonies of tiny coral polyps that are rigidly held together by secreted calcium carbonate. The vast majority of coral reefs are constructed primarily from stony corals, whose individual polyps tend to cluster tightly in immense, interconnected groups." },
                    { "text": "Biologically, coral belongs to the diverse class Anthozoa within the animal phylum Cnidaria, a broad classification that surprisingly also includes sea anemones and jellyfish. Unlike the soft-bodied sea anemones, however, reef-building corals secrete remarkably hard carbonate exoskeletons that serve to physically support and protect the delicate coral organisms. For optimal growth, most reefs require environments with warm, shallow, clear, sunny, and agitated water." },
                    { "text": "The evolutionary history of these ecosystems is ancient; coral reefs first appeared approximately 485 million years ago, near the dawn of the Early Ordovician period. At that time, they effectively displaced the older microbial and sponge reefs that had dominated the preceding Cambrian era. Frequently referred to as the rainforests of the sea, these shallow coral reefs form some of Earth's most intensely diverse ecosystems, providing essential habitats for countless marine species despite occupying a tiny fraction of the ocean floor." },
                    { "text": "Unfortunately, modern coral reefs face severe existential threats. Rising ocean temperatures due to climate change trigger coral bleaching, a phenomenon where corals expel the symbiotic algae living in their tissues, causing them to turn completely white and often leading to mass mortality if conditions do not improve rapidly." }
                ]
            },
            "group": {
                "range": [1, 7],
                "type": "note_completion",
                "instructions": "Complete the notes below. Choose NO MORE THAN TWO WORDS from the passage for each answer.",
                "wordLimit": "NO MORE THAN TWO WORDS",
                "context": "Coral Reef Ecosystems\n\nBiological Composition\n• Reefs are built by colonies of polyps held together by 1_____\n• Unlike sea anemones, corals create protective 2_____\n• Ideal conditions for coral growth include water that is clear, sunny, and 3_____\n\nEvolution and Ecology\n• Coral reefs first emerged during the 4_____\n• They replaced earlier microbial and 5_____\n• They are often called the 6_____ because of their biodiversity\n• A major threat is 7_____, caused by rising temperatures",
                "items": [
                    { "number": 1, "prompt": "blank 1" },
                    { "number": 2, "prompt": "blank 2" },
                    { "number": 3, "prompt": "blank 3" },
                    { "number": 4, "prompt": "blank 4" },
                    { "number": 5, "prompt": "blank 5" },
                    { "number": 6, "prompt": "blank 6" },
                    { "number": 7, "prompt": "blank 7" }
                ]
            },
            "answers": {
                "1": "calcium carbonate",
                "2": "carbonate exoskeletons",
                "3": "agitated water",
                "4": "Early Ordovician",
                "5": "sponge reefs",
                "6": "rainforests",
                "7": "coral bleaching"
            }
        }
    }
]

drills.append({
    "id": "rd-nc-100-4",
    "question_type": "note_completion",
    "difficulty": "easy",
    "topic": "fibonacci sequence",
    "source": "wikipedia/Fibonacci_sequence",
    "data": {
        "passage": {
            "title": "The Mathematics of Nature",
            "paragraphs": [
                { "text": "In the realm of mathematics, the Fibonacci sequence is a fascinating series of numbers in which each successive element is exactly the sum of the two elements that immediately precede it. The individual numbers that make up this specific sequence are widely known as Fibonacci numbers. The initial elements of the standard sequence are traditionally 1 and 1, although many modern mathematicians and authors also prefer to include a zeroth element, which is 0." },
                { "text": "Interestingly, the Fibonacci numbers were first formally described in Indian mathematics as early as 200 BC. This early documentation appeared in the influential work by the scholar Pingala, who was actively engaged in enumerating the various possible patterns of Sanskrit poetry formed from syllables of two distinct lengths. The mathematical concepts were already well understood in ancient India long before they reached Europe." },
                { "text": "The sequence ultimately takes its modern name from the famous Italian mathematician Leonardo of Pisa, who is more commonly known by his nickname, Fibonacci. He successfully introduced this numerical sequence to Western European mathematics in his widely read 1202 book, Liber Abaci. Today, the sequence is not only a mathematical curiosity but is also frequently observed in biological settings, such as the branching of trees, the arrangement of leaves on a stem, and the spiral patterns of pinecones." }
            ]
        },
        "group": {
            "range": [1, 5],
            "type": "note_completion",
            "instructions": "Complete the notes below. Choose NO MORE THAN TWO WORDS from the passage for each answer.",
            "wordLimit": "NO MORE THAN TWO WORDS",
            "context": "The Fibonacci Sequence\n\nMathematical Rules\n• Each number is the sum of the 1_____ before it\n• The sequence generally begins with 1 and 1, but some authors include a 2_____\n\nHistorical Origins\n• The sequence was first documented in India by the scholar 3_____ around 200 BC\n• Early Indian mathematicians used it to study patterns in 4_____\n• The sequence was introduced to Western Europe by Leonardo of Pisa in his 1202 book called 5_____",
            "items": [
                { "number": 1, "prompt": "blank 1" },
                { "number": 2, "prompt": "blank 2" },
                { "number": 3, "prompt": "blank 3" },
                { "number": 4, "prompt": "blank 4" },
                { "number": 5, "prompt": "blank 5" }
            ]
        },
        "answers": {
            "1": "two elements",
            "2": "zeroth element",
            "3": "Pingala",
            "4": "Sanskrit poetry",
            "5": "Liber Abaci"
        }
    }
})

drills.append({
    "id": "rd-nc-100-5",
    "question_type": "note_completion",
    "difficulty": "medium",
    "topic": "mars rovers",
    "source": "wikipedia/Mars_rover",
    "data": {
        "passage": {
            "title": "Exploring the Red Planet",
            "paragraphs": [
                { "text": "A Mars rover is a highly sophisticated, remote-controlled motor vehicle specifically designed to traverse and explore the rugged surface of Mars. These mobile robots offer several distinct advantages over traditional stationary landers. Most notably, they can examine significantly more territory, and they can be deliberately directed to investigate interesting geological features. Additionally, they can place themselves in sunny positions to safely weather the harsh Martian winter months." },
                { "text": "The primary objective of these rovers is to conduct scientific analysis of the planet's soil and rock composition, which ultimately serves a different operational purpose than orbital spacecraft like the Mars Reconnaissance Orbiter. Operating these vehicles also helps scientists and engineers advance their knowledge of how to perform very remote robotic vehicle control across vast interplanetary distances. A more recent and exciting technological development in Martian exploration is the introduction of the Mars helicopter." },
                { "text": "As of May 2021, there have been six successfully deployed and operated Mars rovers. The first five of these missions were managed by the American NASA Propulsion Laboratory. The impressive roster of American rovers includes Sojourner, which landed in 1997, followed by Spirit and Opportunity in 2004. Curiosity arrived in 2012 and remains operational, while the Perseverance rover successfully touched down in early 2021 to continue the search for signs of ancient life." }
            ]
        },
        "group": {
            "range": [1, 5],
            "type": "note_completion",
            "instructions": "Complete the notes below. Choose NO MORE THAN TWO WORDS from the passage for each answer.",
            "wordLimit": "NO MORE THAN TWO WORDS",
            "context": "Mars Rovers\n\nAdvantages over Stationary Landers\n• Rovers are able to examine much 1_____ than fixed landers\n• They can be moved to 2_____ during the cold Martian winters\n• They help improve techniques for 3_____\n\nMission Details\n• Rovers perform a different function compared to 4_____\n• The first five successful rovers were managed by the NASA 5_____",
            "items": [
                { "number": 1, "prompt": "blank 1" },
                { "number": 2, "prompt": "blank 2" },
                { "number": 3, "prompt": "blank 3" },
                { "number": 4, "prompt": "blank 4" },
                { "number": 5, "prompt": "blank 5" }
            ]
        },
        "answers": {
            "1": "more territory",
            "2": "sunny positions",
            "3": "vehicle control",
            "4": "orbital spacecraft",
            "5": "Propulsion Laboratory"
        }
    }
})

drills.append({
    "id": "rd-nc-100-6",
    "question_type": "note_completion",
    "difficulty": "hard",
    "topic": "mount everest",
    "source": "wikipedia/Mount_Everest",
    "data": {
        "passage": {
            "title": "The Roof of the World",
            "paragraphs": [
                { "text": "Mount Everest, known affectionately by locals as Sagarmāthā in Nepal and Qomolangma in the Tibet Autonomous Region of China, is universally recognized as the highest mountain on Earth above sea level. It is prominently situated in the Mahalangur Himal sub-range of the vast Himalayas, where it naturally marks a crucial part of the China-Nepal border at its very summit. The mountain's official elevation was most recently established in 2020 through a comprehensive joint survey conducted by Nepalese and Chinese authorities, confirming a staggering height of 8,848.86 meters." },
                { "text": "Unsurprisingly, Mount Everest attracts a significant number of climbers every year, ranging from commercial tourists to highly experienced mountaineers. There are two primary established climbing routes utilized for ascents. One approaches the summit from the southeast in Nepal, which is widely known as the standard route, while the alternative path approaches from the north in China. The standard route is heavily favored by commercial expedition companies due to its relative accessibility." },
                { "text": "While not necessarily posing substantial technical climbing challenges on the standard route, ascending Everest still presents extreme physical dangers. Climbers must constantly navigate life-threatening hazards such as severe altitude sickness, rapidly changing weather conditions, and powerful hurricane-force winds. Furthermore, the highest elevations of the mountain enter what is known as the death zone, where the available oxygen is insufficient to sustain human life for extended periods." }
            ]
        },
        "group": {
            "range": [1, 6],
            "type": "note_completion",
            "instructions": "Complete the notes below. Choose NO MORE THAN TWO WORDS from the passage for each answer.",
            "wordLimit": "NO MORE THAN TWO WORDS",
            "context": "Mount Everest\n\nGeography and Measurement\n• The mountain is located in a sub-range of the 1_____\n• Its peak forms part of the 2_____ between Nepal and China\n• A 3_____ in 2020 confirmed its current official height\n\nClimbing Routes and Dangers\n• The approach from Nepal is commonly referred to as the 4_____\n• Despite lacking major technical difficulties, climbers face risks like severe 5_____\n• The highest parts of the mountain are called the 6_____, where oxygen is dangerously low",
            "items": [
                { "number": 1, "prompt": "blank 1" },
                { "number": 2, "prompt": "blank 2" },
                { "number": 3, "prompt": "blank 3" },
                { "number": 4, "prompt": "blank 4" },
                { "number": 5, "prompt": "blank 5" },
                { "number": 6, "prompt": "blank 6" }
            ]
        },
        "answers": {
            "1": "vast Himalayas",
            "2": "China-Nepal border",
            "3": "joint survey",
            "4": "standard route",
            "5": "altitude sickness",
            "6": "death zone"
        }
    }
})

drills.append({
    "id": "rd-nc-100-7",
    "question_type": "note_completion",
    "difficulty": "medium",
    "topic": "photosynthesis",
    "source": "wikipedia/Photosynthesis",
    "data": {
        "passage": {
            "title": "Harnessing the Sun",
            "paragraphs": [
                { "text": "Photosynthesis is an intricate system of biological processes by which photopigment-bearing autotrophic organisms, such as most terrestrial plants, aquatic algae, and certain cyanobacteria, successfully convert radiant light energy into usable chemical energy. This chemical energy is absolutely necessary to fuel their complex cellular metabolism. The converted energy is typically derived directly from sunlight, making the sun the ultimate power source for most life on Earth." },
                { "text": "In scientific literature, the term photosynthesis usually refers specifically to oxygenic photosynthesis. This is a highly specific biological process that beneficially releases oxygen gas into the atmosphere as a direct byproduct of water splitting. During this process, photosynthetic organisms systematically store the newly converted chemical energy within the molecular bonds of intracellular organic compounds. These stored energy reserves are vital for the organism's long-term survival and growth." },
                { "text": "The complex organic compounds created during photosynthesis are typically carbohydrates. These commonly include simple sugars like glucose and fructose, as well as more complex structures such as starches and cellulose. Later, when the organism requires energy to perform biological functions, its cells efficiently metabolize these stored organic compounds through a separate process known as cellular respiration. This cycle of energy creation and consumption is fundamental to terrestrial ecology." }
            ]
        },
        "group": {
            "range": [1, 5],
            "type": "note_completion",
            "instructions": "Complete the notes below. Choose NO MORE THAN TWO WORDS from the passage for each answer.",
            "wordLimit": "NO MORE THAN TWO WORDS",
            "context": "The Process of Photosynthesis\n\nEnergy Conversion\n• Autotrophic organisms convert light energy into 1_____ to fuel their metabolism\n• Most of this energy is originally derived from 2_____\n\nOxygenic Photosynthesis\n• This specific process produces oxygen through 3_____\n• Energy is stored within the bonds of 4_____\n• Organisms later access this stored energy through the process of 5_____",
            "items": [
                { "number": 1, "prompt": "blank 1" },
                { "number": 2, "prompt": "blank 2" },
                { "number": 3, "prompt": "blank 3" },
                { "number": 4, "prompt": "blank 4" },
                { "number": 5, "prompt": "blank 5" }
            ]
        },
        "answers": {
            "1": "chemical energy",
            "2": "sunlight",
            "3": "water splitting",
            "4": "organic compounds",
            "5": "cellular respiration"
        }
    }
})

drills.append({
    "id": "rd-nc-100-8",
    "question_type": "note_completion",
    "difficulty": "easy",
    "topic": "plate tectonics",
    "source": "wikipedia/Plate_tectonics",
    "data": {
        "passage": {
            "title": "The Shifting Earth",
            "paragraphs": [
                { "text": "Plate tectonics is the prevailing scientific theory that Earth's outer shell, known as the lithosphere, comprises a number of distinct, large tectonic plates. These massive geological formations have been slowly but continuously moving across the surface of the planet since approximately 3 to 4 billion years ago. The modern tectonic model substantially builds upon the older concept of continental drift, an innovative idea originally developed during the first few decades of the 20th century." },
                { "text": "The theory of plate tectonics initially faced skepticism but finally came to be widely accepted by geoscientists after the crucial mechanism of seafloor spreading was firmly validated in the mid- to late 1960s. The various physical processes that result in the creation of new plates and shape Earth's dynamic crust are collectively referred to as tectonics. This constant movement is responsible for many of the planet's major geological features, including mountain ranges and deep ocean trenches." },
                { "text": "Structurally, Earth's lithosphere represents the rigid outer shell of the planet, which crucially includes both the crust and the upper mantle. This thick, solid layer is deeply fractured into seven or eight major plates, depending on exactly how they are scientifically defined, alongside numerous minor plates often called platelets. Where these massive plates interact at their boundaries, significant geological activity such as earthquakes and volcanic eruptions frequently occur." }
            ]
        },
        "group": {
            "range": [1, 6],
            "type": "note_completion",
            "instructions": "Complete the notes below. Choose NO MORE THAN TWO WORDS from the passage for each answer.",
            "wordLimit": "NO MORE THAN TWO WORDS",
            "context": "Plate Tectonics\n\nDevelopment of the Theory\n• Earth's lithosphere is divided into large 1_____\n• The theory expands on the earlier idea of 2_____\n• It gained widespread acceptance following the validation of 3_____ in the 1960s\n\nStructure of the Earth\n• The lithosphere consists of the crust and the 4_____\n• It is divided into 7 or 8 major plates and smaller plates known as 5_____\n• Plate boundaries are frequent sites for earthquakes and 6_____",
            "items": [
                { "number": 1, "prompt": "blank 1" },
                { "number": 2, "prompt": "blank 2" },
                { "number": 3, "prompt": "blank 3" },
                { "number": 4, "prompt": "blank 4" },
                { "number": 5, "prompt": "blank 5" },
                { "number": 6, "prompt": "blank 6" }
            ]
        },
        "answers": {
            "1": "tectonic plates",
            "2": "continental drift",
            "3": "seafloor spreading",
            "4": "upper mantle",
            "5": "platelets",
            "6": "volcanic eruptions"
        }
    }
})

os.makedirs('src/data/reading-drills', exist_ok=True)
for drill in drills:
    with open(f"src/data/reading-drills/{drill['id']}.json", 'w') as f:
        json.dump(drill, f, indent=2)
    print(f"Created {drill['id']}")
