import json
import os
import subprocess

drills = [
{
  "id": "rd-tc-100-1",
  "question_type": "table_completion",
  "difficulty": "hard",
  "topic": "james webb space telescope",
  "source": "wikipedia/James_Webb_Space_Telescope",
  "data": {
    "passage": {
      "title": "The James Webb Space Telescope: A New Era of Astronomy",
      "paragraphs": [
        { "text": "The James Webb Space Telescope (JWST) represents a monumental leap in observational astronomy. Launched on December 25, 2021, on an Ariane 5 rocket from Kourou, French Guiana, it was designed primarily to conduct infrared astronomy. As the largest optical telescope in space, its high infrared resolution and sensitivity allow it to view objects too old, distant, or faint for the Hubble Space Telescope. This includes the first stars and the formation of the first galaxies." },
        { "text": "A key feature of the JWST is its primary mirror, which consists of 18 hexagonal mirror segments made of gold-plated beryllium. These segments combine to create a 6.5-meter-diameter mirror, significantly larger than Hubble's 2.4-meter mirror. To function optimally, the telescope must be kept extremely cold, below 50 Kelvin, to prevent its own infrared emissions from interfering with the faint signals it attempts to detect. This is achieved through a five-layer sunshield made of Kapton." },
        { "text": "Unlike Hubble, which orbits the Earth, the JWST orbits the Sun at the second Lagrange point (L2), approximately 1.5 million kilometers from Earth. This unique orbit ensures that the telescope remains continually aligned with Earth as it moves around the Sun, allowing the sunshield to protect the telescope from the light and heat of the Sun, Earth, and Moon simultaneously. The telescope has already produced unprecedented images of exoplanets and distant nebulae." }
      ]
    },
    "group": {
      "range": [1, 5],
      "type": "table_completion",
      "instructions": "Complete the table below. Choose NO MORE THAN TWO WORDS AND/OR A NUMBER from the passage for each answer.",
      "wordLimit": "NO MORE THAN TWO WORDS AND/OR A NUMBER",
      "context": "Feature | Description/Details\n---|---\nPrimary mirror material | 1_____\nOperating temperature | below 2_____\nSunshield material | 3_____\nOrbit location | 4_____\nDistance from Earth | 5_____",
      "items": [
        { "number": 1, "prompt": "Primary mirror material | _____" },
        { "number": 2, "prompt": "Operating temperature | below _____" },
        { "number": 3, "prompt": "Sunshield material | _____" },
        { "number": 4, "prompt": "Orbit location | _____" },
        { "number": 5, "prompt": "Distance from Earth | _____" }
      ]
    },
    "answers": {
      "1": "gold-plated beryllium",
      "2": "50 Kelvin",
      "3": "Kapton",
      "4": "second Lagrange point",
      "5": "1.5 million kilometers"
    }
  }
},
{
  "id": "rd-tc-100-2",
  "question_type": "table_completion",
  "difficulty": "easy",
  "topic": "great barrier reef",
  "source": "wikipedia/Great_Barrier_Reef",
  "data": {
    "passage": {
      "title": "The Wonders of the Great Barrier Reef",
      "paragraphs": [
        { "text": "The Great Barrier Reef is the world's largest coral reef system, composed of over 2,900 individual reefs and 900 islands. It stretches for over 2,300 kilometres over an area of approximately 344,400 square kilometres. Located in the Coral Sea, off the coast of Queensland, Australia, it is so massive that it can be seen from outer space. It is renowned as the biggest single structure made by living organisms on the planet." },
        { "text": "This vast ecosystem is built by billions of tiny organisms known as coral polyps. The reef supports a wide diversity of life and was selected as a World Heritage Site in 1981. It provides a habitat for many vulnerable and endangered species, some of which are endemic to the reef system. For example, there are over 1,500 species of fish, forty-nine species of mass-spawning marine worms, and six species of sea turtles breeding on the reef." },
        { "text": "Despite its immense size and ecological importance, the Great Barrier Reef faces significant environmental threats. Climate change, which causes ocean warming, leads to mass coral bleaching events. Additionally, pollution from agricultural runoff and outbreaks of the crown-of-thorns starfish have severely impacted the coral populations. Conservation efforts are currently underway to protect and restore this natural wonder for future generations." }
      ]
    },
    "group": {
      "range": [1, 5],
      "type": "table_completion",
      "instructions": "Complete the table below. Choose NO MORE THAN TWO WORDS AND/OR A NUMBER from the passage for each answer.",
      "wordLimit": "NO MORE THAN TWO WORDS AND/OR A NUMBER",
      "context": "Category | Details / Statistics\n---|---\nTotal number of reefs | over 1_____\nTotal area covered | 2_____\nOrganisms creating the reef | 3_____\nYear designated as World Heritage | 4_____\nNumber of fish species | over 5_____",
      "items": [
        { "number": 1, "prompt": "Total number of reefs | over _____" },
        { "number": 2, "prompt": "Total area covered | _____" },
        { "number": 3, "prompt": "Organisms creating the reef | _____" },
        { "number": 4, "prompt": "Year designated as World Heritage | _____" },
        { "number": 5, "prompt": "Number of fish species | over _____" }
      ]
    },
    "answers": {
      "1": "2,900",
      "2": "344,400 square kilometres",
      "3": "coral polyps",
      "4": "1981",
      "5": "1,500"
    }
  }
},
{
  "id": "rd-tc-100-3",
  "question_type": "table_completion",
  "difficulty": "medium",
  "topic": "mariana trench",
  "source": "wikipedia/Mariana_Trench",
  "data": {
    "passage": {
      "title": "Exploring the Depths: The Mariana Trench",
      "paragraphs": [
        { "text": "The Mariana Trench is the deepest oceanic trench on Earth. Located in the western Pacific Ocean, about 200 kilometres east of the Mariana Islands, it is crescent-shaped and measures about 2,550 kilometres in length and 69 kilometres in width. The maximum known depth is 10,984 metres at the southern end of a small slot-shaped valley in its floor known as the Challenger Deep. If Mount Everest were placed into the trench at this point, its peak would still be over two kilometres under water." },
        { "text": "At the bottom of the trench, the water column above exerts a pressure of 1,086 bars, which is more than one thousand times the standard atmospheric pressure at sea level. Because of this extreme pressure, the density of the water is increased by 4.96 percent. The temperature at the bottom ranges from 1 to 4 degrees Celsius. Despite these harsh conditions, life persists in the darkness of the trench." },
        { "text": "Exploration of the Mariana Trench has been sporadic due to the extreme depths and pressures involved. The first descent was achieved in 1960 by Jacques Piccard and Don Walsh in the bathyscaphe Trieste. Since then, a few uncrewed remotely operated vehicles and crewed submersibles, such as the Deepsea Challenger piloted by James Cameron in 2012, have visited the bottom, discovering unique species like large xenophyophores and new types of amphipods." }
      ]
    },
    "group": {
      "range": [1, 5],
      "type": "table_completion",
      "instructions": "Complete the table below. Choose NO MORE THAN THREE WORDS AND/OR A NUMBER from the passage for each answer.",
      "wordLimit": "NO MORE THAN THREE WORDS AND/OR A NUMBER",
      "context": "Feature | Measurement / Description\n---|---\nLength of the trench | 1_____\nName of deepest point | 2_____\nPressure at the bottom | 3_____\nWater temperature | 4_____\nFirst descent vehicle | 5_____",
      "items": [
        { "number": 1, "prompt": "Length of the trench | _____" },
        { "number": 2, "prompt": "Name of deepest point | _____" },
        { "number": 3, "prompt": "Pressure at the bottom | _____" },
        { "number": 4, "prompt": "Water temperature | _____" },
        { "number": 5, "prompt": "First descent vehicle | _____" }
      ]
    },
    "answers": {
      "1": "2,550 kilometres",
      "2": "Challenger Deep",
      "3": "1,086 bars",
      "4": "1 to 4 degrees Celsius",
      "5": "bathyscaphe Trieste"
    }
  }
},
{
  "id": "rd-tc-100-4",
  "question_type": "table_completion",
  "difficulty": "medium",
  "topic": "history of the battery",
  "source": "wikipedia/History_of_the_battery",
  "data": {
    "passage": {
      "title": "The Evolution of Portable Power",
      "paragraphs": [
        { "text": "The history of the battery traces back to the late 18th century, marking a revolutionary shift in how humans harness and store electrical energy. The first true battery was invented by the Italian physicist Alessandro Volta in 1800. Known as the voltaic pile, it consisted of alternating discs of zinc and copper separated by cloth soaked in saltwater. This device provided a continuous, stable electrical current, unlike earlier static electricity machines." },
        { "text": "In 1859, the French physicist Gaston Planté invented the first rechargeable battery based on lead-acid chemistry. This type of battery is still widely used today, particularly in internal combustion engine vehicles, where it provides the high current required by automobile starter motors. Later, in 1899, Waldemar Jungner invented the nickel-cadmium battery, which offered a better energy density and longer life cycle compared to the lead-acid type, though it was initially too expensive for widespread commercial use." },
        { "text": "The late 20th century saw the introduction of the lithium-ion battery, a breakthrough that revolutionized consumer electronics. First commercialized by Sony in 1991, lithium-ion batteries offered high energy density, lack of memory effect, and slow loss of charge when not in use. These characteristics made them the ideal power source for a new generation of portable devices, including laptops and smartphones, and eventually paved the way for modern electric vehicles." }
      ]
    },
    "group": {
      "range": [1, 5],
      "type": "table_completion",
      "instructions": "Complete the table below. Choose NO MORE THAN THREE WORDS AND/OR A NUMBER from the passage for each answer.",
      "wordLimit": "NO MORE THAN THREE WORDS AND/OR A NUMBER",
      "context": "Battery Type | Inventor | Year | Key Feature / Application\n---|---|---|---\nVoltaic pile | Alessandro Volta | 1_____ | Provided a 2_____\nLead-acid | 3_____ | 1859 | Used in 4_____\nLithium-ion | (Sony commercialized) | 1991 | Ideal for 5_____",
      "items": [
        { "number": 1, "prompt": "Voltaic pile | Alessandro Volta | _____ | Provided a 2_____" },
        { "number": 2, "prompt": "Voltaic pile | Alessandro Volta | 1_____ | Provided a _____" },
        { "number": 3, "prompt": "Lead-acid | _____ | 1859 | Used in 4_____" },
        { "number": 4, "prompt": "Lead-acid | 3_____ | 1859 | Used in _____" },
        { "number": 5, "prompt": "Lithium-ion | (Sony commercialized) | 1991 | Ideal for _____" }
      ]
    },
    "answers": {
      "1": "1800",
      "2": "continuous, stable electrical current",
      "3": "Gaston Planté",
      "4": "automobile starter motors",
      "5": "portable devices"
    }
  }
},
{
  "id": "rd-tc-100-5",
  "question_type": "table_completion",
  "difficulty": "easy",
  "topic": "coffee production",
  "source": "wikipedia/Coffee_production",
  "data": {
    "passage": {
      "title": "From Bean to Cup: The Basics of Coffee Production",
      "paragraphs": [
        { "text": "Coffee production is the industrial process of converting the raw fruit of the coffee plant into the finished coffee. The coffee plant produces small, red or purple fruits known as 'cherries.' Inside these cherries lie the coffee beans, which are actually the seeds of the plant. The two most economically important species of coffee plant are Arabica and Robusta, with Arabica accounting for the majority of global production due to its preferred flavor profile." },
        { "text": "The production process begins with harvesting, which is typically done by hand. Once the cherries are picked, they undergo processing to separate the bean from the pulp. There are two primary methods for this: the dry method and the wet method. The dry method involves spreading the cherries out in the sun to dry, while the wet method uses water and machinery to remove the pulp before the beans are dried. Both methods require careful monitoring to prevent spoilage." },
        { "text": "After drying, the beans, now referred to as 'green coffee,' are exported to consuming countries. The final critical step before brewing is roasting. Roasting transforms the chemical and physical properties of the green coffee beans into roasted coffee products. The roasting process alters the taste, smell, and density of the beans, bringing out the rich flavors and aromas that consumers associate with their daily cup of coffee." }
      ]
    },
    "group": {
      "range": [1, 5],
      "type": "table_completion",
      "instructions": "Complete the table below. Choose NO MORE THAN TWO WORDS from the passage for each answer.",
      "wordLimit": "NO MORE THAN TWO WORDS",
      "context": "Stage / Concept | Key Details\n---|---\nCoffee fruit | Known as 1_____\nMost popular species | 2_____\nProcessing methods | Dry method and 3_____\nUnroasted beans | Called 4_____\nFinal preparation step | 5_____",
      "items": [
        { "number": 1, "prompt": "Coffee fruit | Known as _____" },
        { "number": 2, "prompt": "Most popular species | _____" },
        { "number": 3, "prompt": "Processing methods | Dry method and _____" },
        { "number": 4, "prompt": "Unroasted beans | Called _____" },
        { "number": 5, "prompt": "Final preparation step | _____" }
      ]
    },
    "answers": {
      "1": "cherries",
      "2": "Arabica",
      "3": "wet method",
      "4": "green coffee",
      "5": "roasting"
    }
  }
},
{
  "id": "rd-tc-100-6",
  "question_type": "table_completion",
  "difficulty": "medium",
  "topic": "silk road",
  "source": "wikipedia/Silk_Road",
  "data": {
    "passage": {
      "title": "The Silk Road: Connecting East and West",
      "paragraphs": [
        { "text": "The Silk Road was a vast network of Eurasian trade routes active from the second century BCE until the mid-15th century. Spanning over 6,400 kilometers, it played a central role in facilitating economic, cultural, political, and religious interactions between the East and West. The name 'Silk Road' was coined in the late 19th century by the German geographer Ferdinand von Richthofen, highlighting the lucrative trade in Chinese silk that was a major driver of this commercial network." },
        { "text": "While silk was the most celebrated commodity exported from China, the routes carried a wide array of other goods. Spices, precious metals, glassware, and paper moved along the network, changing the material cultures of the connected regions. However, the Silk Road was not merely a conduit for physical merchandise. It also served as a vital channel for the transmission of ideas, technologies, and diseases. Buddhism, for example, spread from India to China and beyond via these ancient paths." },
        { "text": "The decline of the Silk Road trade occurred during the Age of Discovery in the 15th century. As European powers sought to bypass the overland routes controlled by the Ottoman Empire, they invested heavily in maritime exploration. The successful establishment of sea routes to Asia provided a faster, cheaper, and safer alternative for transporting goods, leading to the gradual abandonment of the overland caravans that had defined the Silk Road for centuries." }
      ]
    },
    "group": {
      "range": [1, 6],
      "type": "table_completion",
      "instructions": "Complete the table below. Choose NO MORE THAN THREE WORDS AND/OR A NUMBER from the passage for each answer.",
      "wordLimit": "NO MORE THAN THREE WORDS AND/OR A NUMBER",
      "context": "Aspect of the Silk Road | Detail\n---|---\nTotal length | over 1_____\nTerm coined by | 2_____\nMajor Chinese export | 3_____\nSpread of religion | 4_____ (from India to China)\nDecline period | 5_____\nAlternative transport | 6_____",
      "items": [
        { "number": 1, "prompt": "Total length | over _____" },
        { "number": 2, "prompt": "Term coined by | _____" },
        { "number": 3, "prompt": "Major Chinese export | _____" },
        { "number": 4, "prompt": "Spread of religion | _____ (from India to China)" },
        { "number": 5, "prompt": "Decline period | _____" },
        { "number": 6, "prompt": "Alternative transport | _____" }
      ]
    },
    "answers": {
      "1": "6,400 kilometers",
      "2": "Ferdinand von Richthofen",
      "3": "Chinese silk",
      "4": "Buddhism",
      "5": "15th century",
      "6": "sea routes"
    }
  }
},
{
  "id": "rd-tc-100-7",
  "question_type": "table_completion",
  "difficulty": "easy",
  "topic": "antarctica",
  "source": "wikipedia/Antarctica",
  "data": {
    "passage": {
      "title": "Antarctica: The Frozen Continent",
      "paragraphs": [
        { "text": "Antarctica is Earth's southernmost continent, encapsulating the South Pole. It is situated almost entirely south of the Antarctic Circle and is surrounded by the Southern Ocean. Covering an area of roughly 14.2 million square kilometres, it is the fifth-largest continent, being nearly twice the size of Australia. Remarkably, about 98% of Antarctica is covered by ice that averages 1.9 kilometres in thickness, making it the coldest, driest, and windiest of the continents." },
        { "text": "Despite its harsh environment, Antarctica is classified as a desert. The interior receives very little precipitation, typically less than 50 millimetres annually. The lowest naturally occurring temperature ever recorded on Earth was −89.2 °C at the Soviet Vostok Station in Antarctica on July 21, 1983. Because of these extreme conditions, there are no permanent human residents, although several thousand people live at various research stations scattered across the continent throughout the year." },
        { "text": "The continent's wildlife is uniquely adapted to survive the severe cold. Native organisms include various types of algae, bacteria, fungi, plants, and certain animals. The most famous inhabitants are penguins, particularly the Emperor penguin, which breeds during the harsh winter. Additionally, seals, nematodes, and tardigrades inhabit the region. The Antarctic Treaty System, signed in 1959, regulates international relations with respect to Antarctica, designating it as a scientific preserve and banning military activity." }
      ]
    },
    "group": {
      "range": [1, 6],
      "type": "table_completion",
      "instructions": "Complete the table below. Choose NO MORE THAN THREE WORDS AND/OR A NUMBER from the passage for each answer.",
      "wordLimit": "NO MORE THAN THREE WORDS AND/OR A NUMBER",
      "context": "Feature | Details\n---|---\nTotal area | roughly 1_____\nAverage ice thickness | 2_____\nAnnual precipitation | less than 3_____\nLowest recorded temperature | 4_____\nFamous native bird | 5_____\nInternational agreement | 6_____",
      "items": [
        { "number": 1, "prompt": "Total area | roughly _____" },
        { "number": 2, "prompt": "Average ice thickness | _____" },
        { "number": 3, "prompt": "Annual precipitation | less than _____" },
        { "number": 4, "prompt": "Lowest recorded temperature | _____" },
        { "number": 5, "prompt": "Famous native bird | _____" },
        { "number": 6, "prompt": "International agreement | _____" }
      ]
    },
    "answers": {
      "1": "14.2 million square kilometres",
      "2": "1.9 kilometres",
      "3": "50 millimetres",
      "4": "−89.2 °C",
      "5": "Emperor penguin",
      "6": "Antarctic Treaty System"
    }
  }
},
{
  "id": "rd-tc-100-8",
  "question_type": "table_completion",
  "difficulty": "hard",
  "topic": "international space station",
  "source": "wikipedia/International_Space_Station",
  "data": {
    "passage": {
      "title": "The International Space Station: An Orbital Laboratory",
      "paragraphs": [
        { "text": "The International Space Station (ISS) is a modular space station positioned in low Earth orbit. It represents a collaborative multinational enterprise involving five participating space agencies: NASA, Roscosmos, JAXA, ESA, and CSA. The first component of the station, the Zarya module, was launched in 1998, and the station has been continuously occupied since the arrival of Expedition 1 in November 2000. It serves as a microgravity and space environment research laboratory where crew members conduct experiments in biology, physics, astronomy, and meteorology." },
        { "text": "The architecture of the ISS is complex, consisting of pressurized habitation modules, structural trusses, solar arrays, and thermal radiators. The station maintains an orbit with an average altitude of 400 kilometres by performing reboost maneuvers using the engines of the Zvezda module or visiting spacecraft. It travels at an average speed of 28,000 kilometres per hour, completing 15.5 orbits per day. This means the crew members experience a sunrise or sunset every 45 minutes." },
        { "text": "The ISS is the largest artificial object in space and the largest satellite in low Earth orbit, regularly visible to the naked eye from Earth's surface. It has been visited by astronauts, cosmonauts, and space tourists from numerous nations. The station's operational life has been extended multiple times, with current plans aiming to keep it functioning until at least 2030, after which it will likely be decommissioned and directed into a controlled re-entry into the Pacific Ocean." }
      ]
    },
    "group": {
      "range": [1, 7],
      "type": "table_completion",
      "instructions": "Complete the table below. Choose NO MORE THAN THREE WORDS AND/OR A NUMBER from the passage for each answer.",
      "wordLimit": "NO MORE THAN THREE WORDS AND/OR A NUMBER",
      "context": "Category | Data / Fact\n---|---\nParticipating space agencies | 1_____\nFirst component launched | 2_____\nAverage orbital altitude | 3_____\nDaily orbits | 4_____\nSunrise frequency for crew | every 5_____\nPlanned operational life | until at least 6_____\nFinal decommissioning location | 7_____",
      "items": [
        { "number": 1, "prompt": "Participating space agencies | _____" },
        { "number": 2, "prompt": "First component launched | _____" },
        { "number": 3, "prompt": "Average orbital altitude | _____" },
        { "number": 4, "prompt": "Daily orbits | _____" },
        { "number": 5, "prompt": "Sunrise frequency for crew | every _____" },
        { "number": 6, "prompt": "Planned operational life | until at least _____" },
        { "number": 7, "prompt": "Final decommissioning location | _____" }
      ]
    },
    "answers": {
      "1": "five",
      "2": "Zarya module",
      "3": "400 kilometres",
      "4": "15.5",
      "5": "45 minutes",
      "6": "2030",
      "7": "Pacific Ocean"
    }
  }
}
]

os.makedirs("src/data/reading-drills", exist_ok=True)
for drill in drills:
    out_path = f"src/data/reading-drills/{drill['id']}.json"
    with open(out_path, "w") as f:
        json.dump(drill, f, indent=2)
    print(f"Saved {drill['id']}")
    
    # validate
    try:
        subprocess.run(["node", "scripts/cambridge/validate-reading-drill.mjs", drill['id']], check=True)
    except subprocess.CalledProcessError:
        print(f"Validation failed for {drill['id']}")
        
    # seed
    try:
        subprocess.run(["node", "scripts/cambridge/seed-reading-drill.mjs", drill['id']], check=True)
    except subprocess.CalledProcessError:
        print(f"Seeding failed for {drill['id']}")

print("All done.")
