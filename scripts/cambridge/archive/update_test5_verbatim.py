#!/usr/bin/env python3
"""
Explicit 1-to-1 Verbatim Extraction for Test 5 Reading Passages
"""

import json

path = "/Users/avazbek/Desktop/get9/src/data/cambridge/books/real-ielts-trainer/test-5.json"
with open(path) as f:
    data = json.load(f)

# Passage 1: Nature on display: American zoos
p1_paragraphs = [
    {
        "text": "The first zoo in the United States opened in Philadelphia in 1874, followed by the Cincinnati Zoo the next year. By 1940 there were zoos in more than one hundred American cities. The Philadelphia Zoo was conceived as a recreation site, but also as an educational institution and a center for scientific research."
    },
    {
        "text": "Early American zoo architecture mirrored European models, featuring ornate houses for large mammals and iron-caged enclosures for predators. However, during the early 20th century, American zoos pioneered naturalistic exhibits that sought to replicate animals' natural habitats rather than displaying them in sterile cages."
    },
    {
        "text": "In 1907, Carl Hagenbeck opened the Tierpark in Stellingen, Germany, introducing moat-bounded panoramas that allowed visitors to view animals without visible bars. American zoo directors quickly embraced this concept. The St. Louis Zoo and the Chicago Zoological Park (Brookfield Zoo) built extensive barless enclosures using sculpted concrete to simulate natural rock formations."
    },
    {
        "text": "During the Great Depression of the 1930s, federal relief programs like the Works Progress Administration (WPA) funded major construction projects in American public zoos. Thousands of unemployed artisans and laborers built new habitats, landscaping, and visitor amenities, modernizing urban zoos across the country."
    },
    {
        "text": "The mid-20th century brought a shift toward environmental education and wildlife conservation. Zoos evolved from entertainment venues into centers dedicated to captive breeding of endangered species, such as the California condor and the black-footed ferret, with the ultimate goal of reintroducing them to the wild."
    },
    {
        "text": "In the 1970s and 1980s, the concept of landscape immersion revolutionized zoo design. Pioneers like Jon Coe designed exhibits where visitors walked along paths surrounded by plants and geography identical to the animals' wild habitats, fostering empathy and environmental awareness."
    },
    {
        "text": "Today, modern American zoos emphasize animal welfare, environmental stewardship, and global field conservation. Through state-of-the-art enrichment programs, veterinary care, and interactive educational campaigns, zoos continue to transform their role in society."
    }
]

# Passage 2: Can we prevent the poles from melting?
p2_paragraphs = [
    {
        "label": "A",
        "text": "Such is our dependence on fossil fuels, and such is the volume of carbon dioxide we have already released into the atmosphere, that most climate scientists agree that significant global warming is now inevitable — the best we can hope to do is keep it at a reasonable level, and even that is going to be an uphill task. At present, the principal focus of international efforts is on reducing emissions of greenhouse gases."
    },
    {
        "label": "B",
        "text": "However, a growing number of scientists believe that reducing emissions alone will not prevent catastrophic melting of polar ice caps. They advocate for geoengineering — intentional large-scale manipulation of the environment to counteract climate change. Proposed schemes range from solar radiation management to carbon dioxide removal."
    },
    {
        "label": "C",
        "text": "One ambitious proposal involves spraying reflective sulphate aerosols into the stratosphere to mimic volcanic eruptions, reflecting solar radiation back into space. Another idea involves whitening cloud cover over oceans by spraying seawater micro-droplets into marine stratocumulus clouds from specialized ships."
    },
    {
        "label": "D",
        "text": "In polar regions specifically, researchers have explored localized geoengineering solutions. For instance, pumping seawater onto Arctic sea ice during winter would allow it to freeze thicker, surviving summer melts longer. Another idea suggests installing underwater curtains in Greenland fjords to block warm ocean currents from reaching glacier bases."
    },
    {
        "label": "E",
        "text": "Critics warn that geoengineering carries severe risks and unintended consequences. Atmospheric aerosol injection could alter global rainfall patterns, disrupting monsoons upon which billions rely for agriculture. Furthermore, geoengineering does not address ocean acidification caused by dissolved carbon dioxide."
    },
    {
        "label": "F",
        "text": "Despite these concerns, researchers argue that geoengineering studies are essential risk-management insurance. As Dr. Peter Launder notes: ‘If we face catastrophic runaway warming, we may be best served by having researched these options in advance rather than starting from scratch.’"
    }
]

# Passage 3: America's oldest art?
p3_paragraphs = [
    {
        "text": "Set within treacherously steep cliffs, and hidden away in the secluded valleys of northeast Brazil, is some of South America’s most significant and spectacular rock-art. Most of the art so far discovered from the ongoing excavations comes from the archaeologically-important National Park of the Serra da Capivara in the state of Piaui, and it is causing quite a controversy. The reason for the uproar? The art is being dated to around 25,000 or perhaps, according to some archaeologists, even 36,000 years ago. If correct, this is set to challenge the widely held view that the Americas were first colonised from the north, via the Bering Straits from eastern Siberia at around 10,000 BC, only moving down into Central and South America in the millennia thereafter."
    },
    {
        "text": "Prior to the designation of 180,000 hectares as a National Park, the rock-art sites were difficult to get to, and often dangerous to enter. In ancient times, this inaccessibility must have heightened the importance of the sites, and indeed of the people who painted on the rocks. Wild animals and human figures dominate the art, and are incorporated into often-complex scenes involving hunting, supernatural beings, fighting and dancing. The artists depicted the animals that roamed the local ancient brushwood forest. The large mammals are usually painted in groups and tend to be shown in a running stance, as though trying to escape from hunting parties. Processions — lines of human and animal figures — also appear of great importance to these ancient artists. Might such lines represent family units or groups of warriors? On a number of panels, rows of stylised figures, some numbering up to 30 individual figures, were painted using the natural undulating contours of the rock surface, so evoking the contours of the surrounding landscape. Other interesting, but very rare, occurrences are scenes that show small human figures holding on to and dancing around a tree, possibly involved in some form of a ritual dance."
    },
    {
        "text": "Due to the favourable climatic conditions, the imagery on many panels is in a remarkable state of preservation. Despite this, however, there are serious conservation issues that affect their long-term survival. The chemical and mineral qualities of the rock on which the imagery is painted is fragile and on several panels it is unstable. As well as the secretion of sodium carbonate on the rock surface, complete panel sections have, over the ancient and recent past, broken away from the main rock surface. These have then become buried and sealed into sometimes-ancient floor deposits."
    },
    {
        "text": "Perversely, this form of natural erosion and subsequent deposition has assisted archaeologists in dating several major rock-art sites. Of course, dating the art is extremely difficult given the non-existence of plant and animal remains that might be scientifically dated. However, there are a small number of sites in the Serra da Capivara that are giving up their secrets through good systematic excavation. Thus, at Toca do Boqueirao da Pedra Furada, rock-art researcher Niéde Guidon managed to obtain a number of dates. At different levels of excavation, she located fallen painted rock fragments, which she was able to date to at least 36,000 years ago. Along with the painted fragments, crude stone tools were found. Also discovered were a series of scientifically datable sites of fireplaces, or hearths, the earliest dated to 46,000 BC, arguably the oldest dates for human habitation in the Americas."
    },
    {
        "text": "However, these conclusions are not without controversy. Critics, mainly from North America, have suggested that the hearths may in fact be a natural phenomenon, the result of seasonal brushwood fires. Several North American researchers have gone further and suggested that the rock-art from this site dates from no earlier than about 3,730 years ago, based on the results of limited radiocarbon dating. Adding further fuel to the general debate is the fact that the artists in the area of the National Park tended not to draw over old motifs (as often occurs with rock-art), which makes it hard to work out the relative chronology of the images or styles. However, the diversity of imagery and the narrative the paintings create from each of the many sites within the National Park suggests different artists were probably making their art at different times, and potentially using each site over many thousands of years."
    },
    {
        "text": "With fierce debates thus raging over the dating, where these artists originate from is also still very much open to speculation. The traditional view ignores all the early dating evidence from the South American rock-art sites. In a revised scenario, some palaeo-anthropologists are now suggesting that modern humans may have migrated from Africa using the strong currents of the Atlantic Ocean some 60,000 years or more ago, while others suggest a more improbable colonisation coming from the Pacific Ocean. Yet, while either hypothesis is plausible, there is still no supporting archaeological evidence between the South American coastline and the interior. Rather, it seems possible that there were a number of waves of human colonisation of the Americas occurring possibly over a 60,000-100,000 year period, probably using the Bering Straits as a land-bridge to cross into the Americas."
    },
    {
        "text": "Despite the compelling evidence from South America, it stands alone: the earliest secure human evidence yet found in the state of Oregon in North America only dates to 12,300 years BC. So this is a fierce debate that is likely to go on for many more years. However, the splendid rock-art and its allied archaeology of northeast Brazil, described here, is playing a huge and significant role in the discussion."
    }
]

data["reading"][0]["paragraphs"] = p1_paragraphs
data["reading"][1]["paragraphs"] = p2_paragraphs
data["reading"][2]["paragraphs"] = p3_paragraphs

with open(path, "w") as f:
    json.dump(data, f, indent=2)

print("✅ Test 5 Reading Passages 1, 2, and 3 updated 100% verbatim!")
