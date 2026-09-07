import json, os

def save_drill(id_name, data):
    path = f"src/data/reading-drills/{id_name}.json"
    with open(path, "w") as f:
        json.dump(data, f, indent=2)
    print(f"Created {path}")

drill1 = {
  "id": "rd-mf-galaxies",
  "question_type": "matching_features",
  "difficulty": "easy",
  "topic": "Types of Galaxies",
  "source": "Wikipedia",
  "data": {
    "passage": {
      "title": "Categorising Galaxies",
      "paragraphs": [
        "A galaxy is a physical system of stars, stellar remnants, interstellar gas, dust, and dark matter bound together by gravity. Galaxies range in size from dwarfs with less than a thousand stars to supergiants with one hundred trillion stars. Most of the mass in a typical galaxy is in the form of dark matter, with only a few percent visible in the form of stars and nebulae. Galaxies are categorised according to their visual characteristics.",
        "Spiral galaxies are flat, rotating disks containing stars, gas, and dust. They possess a central concentration of stars known as the bulge. These are often surrounded by a much fainter halo of stars, many of which reside in globular clusters. The Milky Way, which houses our Solar System, is a prominent example of a spiral galaxy.",
        "Elliptical galaxies appear approximately ellipsoidal in shape and have a smooth, nearly featureless visual profile. Unlike flat spiral galaxies with clear organization and structure, they are more three-dimensional. Their stars are in somewhat random orbits around the center. They are frequently located near the center of rich galaxy clusters and typically contain older, low-mass stars.",
        "Irregular galaxies lack a regular or symmetrical structure. They are neither spiral nor elliptical and are often chaotic in appearance, with no distinct nuclear bulge nor any trace of spiral arm structure. They are thought to make up about a quarter of all galaxies. Some were once spiral or elliptical but were deformed by an uneven external gravitational pull."
      ]
    },
    "group": {
      "range": [1, 5],
      "type": "matching_features",
      "instructions": "Match each statement with the correct type of galaxy.",
      "choices": [
        { "label": "A", "text": "Spiral galaxies" },
        { "label": "B", "text": "Elliptical galaxies" },
        { "label": "C", "text": "Irregular galaxies" }
      ],
      "items": [
        { "number": 1, "prompt": "These galaxies contain stars that move in unpredictable paths rather than in a structured disk.", "evidence": "Their stars are in somewhat random orbits around the center." },
        { "number": 2, "prompt": "These galaxies are estimated to account for twenty-five percent of the total number of galaxies.", "evidence": "They are thought to make up about a quarter of all galaxies." },
        { "number": 3, "prompt": "They often feature a dim outer ring where stars are gathered in spherical collections.", "evidence": "These are often surrounded by a much fainter halo of stars, many of which reside in globular clusters." },
        { "number": 4, "prompt": "These galaxies are typically populated by less massive stars that have existed for a long time.", "evidence": "typically contain older, low-mass stars." },
        { "number": 5, "prompt": "Their shapes may have been altered by the gravitational forces of other celestial bodies.", "evidence": "deformed by an uneven external gravitational pull." }
      ]
    },
    "answers": {
      "1": "B",
      "2": "C",
      "3": "A",
      "4": "B",
      "5": "C"
    }
  }
}

drill2 = {
  "id": "rd-mf-volcanoes",
  "question_type": "matching_features",
  "difficulty": "medium",
  "topic": "Volcanic Formations",
  "source": "Wikipedia",
  "data": {
    "passage": {
      "title": "Types of Volcanic Formations",
      "paragraphs": [
        "A volcano is a rupture in the crust of a planetary-mass object, such as Earth, that allows hot lava, volcanic ash, and gases to escape from a magma chamber below the surface. Earth's volcanoes occur because its crust is broken into rigid tectonic plates that float on a hotter, softer layer in its mantle. Most volcanoes are categorized by their shape and eruptive style.",
        "Stratovolcanoes, also known as composite volcanoes, are tall conical mountains composed of lava flows and other ejecta in alternate layers. Classic examples include Mount Fuji in Japan and Mount Vesuvius in Italy. The ashes produced by their explosive eruptions can blanket massive areas, and their steep profiles are constructed over thousands of years through repeated eruptions. The magma from these volcanoes is generally rich in silica and highly viscous.",
        "Shield volcanoes are built almost entirely of fluid lava flows. They are named for their broad, gently sloping profiles, which resemble a warrior's shield lying on the ground. This shape is caused by the highly fluid basaltic lava they erupt, which travels farther than lava erupted from stratovolcanoes. Mauna Loa in Hawaii is the largest shield volcano on Earth.",
        "Cinder cones are the simplest type of volcano. They are built from particles and blobs of congealed lava ejected from a single vent. As the gas-charged lava is blown violently into the air, it breaks into small fragments that solidify and fall as cinders around the vent to form a circular or oval cone. Most cinder cones have a bowl-shaped crater at the summit and rarely rise more than a thousand feet above their surroundings."
      ]
    },
    "group": {
      "range": [1, 5],
      "type": "matching_features",
      "instructions": "Match each description with the correct type of volcano.",
      "choices": [
        { "label": "A", "text": "Stratovolcanoes" },
        { "label": "B", "text": "Shield volcanoes" },
        { "label": "C", "text": "Cinder cones" }
      ],
      "items": [
        { "number": 1, "prompt": "They are characterized by wide bases and low angles of elevation.", "evidence": "broad, gently sloping profiles" },
        { "number": 2, "prompt": "They usually feature a distinct depression at the very top.", "evidence": "Most cinder cones have a bowl-shaped crater at the summit" },
        { "number": 3, "prompt": "Their structure is formed by successive bands of different volcanic materials.", "evidence": "composed of lava flows and other ejecta in alternate layers." },
        { "number": 4, "prompt": "They release lava that is extremely runny and capable of covering large distances.", "evidence": "highly fluid basaltic lava they erupt, which travels farther" },
        { "number": 5, "prompt": "They are formed entirely from fragments thrown from a solitary opening in the earth.", "evidence": "built from particles and blobs of congealed lava ejected from a single vent." }
      ]
    },
    "answers": {
      "1": "B",
      "2": "C",
      "3": "A",
      "4": "B",
      "5": "C"
    }
  }
}

drill3 = {
  "id": "rd-mf-ocean-currents",
  "question_type": "matching_features",
  "difficulty": "hard",
  "topic": "Ocean Currents",
  "source": "Wikipedia",
  "data": {
    "passage": {
      "title": "Classifying Ocean Currents",
      "paragraphs": [
        "An ocean current is a continuous, directed movement of seawater generated by forces such as wind, the Coriolis effect, breaking waves, and temperature differences. Depth contours and shoreline configurations influence a current's direction and strength. Ocean currents are essential in distributing thermal energy across the planet and are classified primarily into boundary currents and transverse currents.",
        "Western boundary currents are warm, deep, narrow, and fast-flowing currents that form on the west side of ocean basins due to western intensification. They carry warm water from the tropics poleward. Examples include the Gulf Stream in the North Atlantic and the Kuroshio Current in the North Pacific. These highly energetic currents can generate large eddies that trap cold or warm water and significantly impact regional coastal climates.",
        "Eastern boundary currents are relatively shallow, broad, and slow-flowing. They are found on the eastern side of oceanic basins, transporting cold water from higher latitudes toward the equator. The California Current and the Canary Current are typical examples. Due to the combination of offshore winds and the rotation of the Earth, these currents often trigger coastal upwelling, which brings nutrient-rich deep water to the surface.",
        "Transverse currents flow east to west or west to east, linking western and eastern boundary currents. The Antarctic Circumpolar Current is the most prominent transverse current, driven by powerful westerly winds. Unimpeded by continental landmasses, it connects the Atlantic, Pacific, and Indian Oceans, maintaining an immense volume of continuous eastward transport that isolates Antarctica thermally."
      ]
    },
    "group": {
      "range": [1, 5],
      "type": "matching_features",
      "instructions": "Match each statement with the correct category of ocean current.",
      "choices": [
        { "label": "A", "text": "Western boundary currents" },
        { "label": "B", "text": "Eastern boundary currents" },
        { "label": "C", "text": "Transverse currents" }
      ],
      "items": [
        { "number": 1, "prompt": "These currents support biological productivity by forcing deeper oceanic waters upward.", "evidence": "often trigger coastal upwelling, which brings nutrient-rich deep water to the surface." },
        { "number": 2, "prompt": "They operate unimpeded by large landmasses in specific southern latitudes.", "evidence": "Unimpeded by continental landmasses, it connects the Atlantic, Pacific, and Indian Oceans" },
        { "number": 3, "prompt": "They possess high velocities and are concentrated in a relatively restricted width.", "evidence": "warm, deep, narrow, and fast-flowing currents" },
        { "number": 4, "prompt": "They are responsible for moving lower-temperature water toward the tropical regions.", "evidence": "transporting cold water from higher latitudes toward the equator." },
        { "number": 5, "prompt": "They frequently create localized circular water movements that can capture different temperatures of water.", "evidence": "can generate large eddies that trap cold or warm water" }
      ]
    },
    "answers": {
      "1": "B",
      "2": "C",
      "3": "A",
      "4": "B",
      "5": "A"
    }
  }
}

drill4 = {
  "id": "rd-mf-clouds",
  "question_type": "matching_features",
  "difficulty": "easy",
  "topic": "Cloud Types",
  "source": "Wikipedia",
  "data": {
    "passage": {
      "title": "Atmospheric Cloud Formations",
      "paragraphs": [
        "In meteorology, a cloud is an aerosol consisting of a visible mass of miniature liquid droplets, ice crystals, or other particles, suspended in the atmosphere of a planetary body. Clouds are heavily involved in the Earth's climate and weather patterns. They are classified by altitude and physical appearance into several distinct categories.",
        "Cirrus clouds are high-level clouds that form at altitudes above 20,000 feet. Because temperatures are so low at these elevations, cirrus clouds are composed entirely of ice crystals. They appear thin, wispy, and hair-like, often signaling fair weather, though their presence in large numbers can indicate an approaching frontal system. They are highly transparent and do not significantly dim the sun.",
        "Cumulus clouds are low-level clouds that look like fluffy, white cotton balls. They typically have flat bases and rounded, bulging tops. These clouds form when warm air rises from the ground, cools, and condenses. While smaller cumulus clouds indicate pleasant weather, they can sometimes grow vertically into towering cumulonimbus clouds, which are associated with heavy rain, lightning, and severe thunderstorms.",
        "Stratus clouds form in uniform, horizontal layers that often cover the entire sky. Originating at low altitudes, they look like a huge, featureless gray blanket that can block out direct sunlight. When a stratus cloud touches the ground, it is known as fog. These clouds are typically formed by the lifting of a large mass of stable air and generally produce light, continuous drizzle rather than intense downpours."
      ]
    },
    "group": {
      "range": [1, 5],
      "type": "matching_features",
      "instructions": "Match each statement with the correct cloud type.",
      "choices": [
        { "label": "A", "text": "Cirrus clouds" },
        { "label": "B", "text": "Cumulus clouds" },
        { "label": "C", "text": "Stratus clouds" }
      ],
      "items": [
        { "number": 1, "prompt": "They can develop upward extensively and lead to extreme weather events.", "evidence": "can sometimes grow vertically into towering cumulonimbus clouds, which are associated with heavy rain, lightning, and severe thunderstorms." },
        { "number": 2, "prompt": "They are made up of frozen water particles rather than liquid droplets.", "evidence": "composed entirely of ice crystals." },
        { "number": 3, "prompt": "They tend to cause prolonged, gentle rainfall.", "evidence": "generally produce light, continuous drizzle rather than intense downpours." },
        { "number": 4, "prompt": "They allow sunlight to pass through them almost unobstructed.", "evidence": "highly transparent and do not significantly dim the sun." },
        { "number": 5, "prompt": "They are responsible for creating foggy conditions when they reach ground level.", "evidence": "When a stratus cloud touches the ground, it is known as fog." }
      ]
    },
    "answers": {
      "1": "B",
      "2": "A",
      "3": "C",
      "4": "A",
      "5": "C"
    }
  }
}

save_drill("rd-mf-galaxies", drill1)
save_drill("rd-mf-volcanoes", drill2)
save_drill("rd-mf-ocean-currents", drill3)
save_drill("rd-mf-clouds", drill4)

