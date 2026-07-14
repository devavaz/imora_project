#!/usr/bin/env python3
"""One-shot: rebuild gold-exam-essentials-1 test-6 reading from clean prose."""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
path = ROOT / "src/data/cambridge/books/gold-exam-essentials-1/test-6.json"
d = json.loads(path.read_text())

def p(label, text):
    return {"label": label, "text": text} if label else {"text": text}

d["reading"] = [
  {
    "number": 1,
    "title": "How to run a... management book industry",
    "subtitle": "Publisher and author David Harvey on what makes a good management book",
    "paragraphs": [
      p("A", "Prior to the Second World War, all the management books ever written could be comfortably stacked on a couple of shelves. Today, you would need a sizeable library, with plenty of room for expansion, to house them. The last few decades have seen the stream of new titles swell into a flood. In 1975, 771 business books were published. By 2000, the total for the year had risen to 3,203, and the trend continues."),
      p("B", "The growth in publishing activity has followed the rise and rise of management, to the point where it constitutes a mini-industry in its own right. In the USA alone, the book market is worth over $1bn. Management consultancies, professional bodies and business schools were part of this new phenomenon, all sharing at least one common need: to get into print. Nor were they the only aspiring authors. Inside stories by and about business leaders balanced the more straight-laced textbooks by academics. How-to books by practising managers and business writers appeared on everything from making a presentation to developing a business strategy. With this upsurge in output, it is not really surprising that the quality is uneven."),
      p("C", "Few people are probably in a better position to evaluate the management canon than Carol Kennedy, a business journalist and author of Guide to the Management Gurus, an overview of the world's most influential management thinkers and their works. She is also the books editor of The Director. Of course, it is normally the best of the bunch that are reviewed in the pages of The Director. But from time to time, Kennedy is moved to use The Director's precious column inches to warn readers off certain books. Her recent review of The Leader's Edge summed up her irritation with authors who over-promise and under-deliver. The banality of the treatment of core competencies for leaders, including the 'competency of paying attention', left her unimpressed. Somewhere in any book, she wrote, 'there may be an idea worth reading and taking note of but my own competency of paying attention ran out on page 31.'"),
      p("D", "Simon Caulkin, contributing editor of the Observer's management page and former editor of Management Today, has formed a similar opinion. 'A lot is pretty depressing, unimpressive stuff.' Caulkin is philosophical about the inevitability of finding so much dross. Business books, he says, 'range from total drivel to the ambitious stuff. Although the confusing thing is that the really ambitious stuff can sometimes be drivel.' Which leaves the question open as to why the subject of management is such a literary wasteland. There are some possible explanations."),
      p("E", "Despite the attempts of Frederick Taylor, the early twentieth-century founder of scientific management, to establish a solid, rule-based foundation for the practice, management has come to be seen as just as much an art as a science. Once psychologists like Abraham Maslow, behaviouralists and social anthropologists persuaded business to look at management from a human perspective, the topic became more multi-dimensional and complex. Add to that the requirement for management to reflect the changing demands of the times, the impact of information technology, globalisation and so on, and you begin to understand why management is in a permanent state of confusion. There is a constant requirement for reinterpretation, innovation and creative thinking: Caulkin's ambitious stuff. For their part, publishers continue to dream about finding the next big management idea, a topic given an airing in Kennedy's book, The Next Big Idea."),
      p("F", "Indirectly, it links one of the phenomena of the past 20 years or so: the management blockbusters which made fortunes for publishers and transformed authors' careers. Peters and Waterman's In Search of Excellence: Lessons from America's Best-Run Companies achieved spectacular success. So did Michael Hammer and James Champy's Reengineering the Corporation: A Manifesto for Business Revolution. Yet the early euphoria with which such books are greeted tends to wear off as the basis for the claims starts to look less than solid. In the case of In Search of Excellence, it was the rapid reversal of fortunes that turned several of the exemplar companies into basket cases. For Hammer's and Champy's readers, disillusion dawned with the realisation that their slash-and-burn prescription for reviving corporate fortunes caused more problems than it solved."),
      p("G", "Yet one of the virtues of these books is that they could be understood. There is a whole class of management texts that fail this basic test. 'Some management books are stuffed with jargon,' says Kennedy. 'Consultants are among the worst offenders.' She believes there is a simple reason for this flight from plain English. 'They all use this jargon because they can't think clearly. It disguises the paucity of thought.'"),
      p("H", "By contrast, the management thinkers who have stood the test of time articulate their ideas in plain English. Peter Drucker, widely regarded as the doyen of management thinkers, has written a steady stream of influential books over half a century. 'Drucker writes beautiful, clear prose,' says Kennedy, 'and his thoughts come through.' He is among the handful of writers whose work, she believes, transcends the specific interests of the management community. Caulkin also agrees that Drucker reaches out to a wider readership. 'What you get is a sense of the larger cultural background,' he says. 'That's what you miss in so much management writing.' Charles Handy, perhaps the most successful UK business writer to command an international audience, is another rare example of a writer with a message for the wider world."),
    ],
    "questionRange": [1, 13],
    "groups": [
      {
        "range": [1, 2],
        "type": "multiple_choice",
        "instructions": "Choose the correct letter, A, B, C or D.",
        "items": [
          {"number": 1, "prompt": "What does the writer say about the increase in the number of management books published?",
           "options": [
             {"label": "A", "text": "It took the publishing industry by surprise."},
             {"label": "B", "text": "It is likely to continue."},
             {"label": "C", "text": "It has produced more profit than other areas of publishing."},
             {"label": "D", "text": "It could have been foreseen."},
           ]},
          {"number": 2, "prompt": "What does the writer say about the genre of management books?",
           "options": [
             {"label": "A", "text": "It includes some books that cover topics of little relevance to anyone."},
             {"label": "B", "text": "It contains a greater proportion of practical than theoretical books."},
             {"label": "C", "text": "All sorts of people have felt that they should be represented in it."},
             {"label": "D", "text": "The best books in the genre are written by business people."},
           ]},
        ],
      },
      {
        "range": [3, 7],
        "type": "matching_information",
        "instructions": "Reading Passage 1 has eight paragraphs A–H. Which paragraph contains the following information? Write the correct letter A–H.",
        "items": [
          {"number": 3, "prompt": "reasons for the deserved success of some books"},
          {"number": 4, "prompt": "reasons why managers feel the need for advice"},
          {"number": 5, "prompt": "a belief that management books are highly likely to be very poor"},
          {"number": 6, "prompt": "a reference to books not considered worth reviewing"},
          {"number": 7, "prompt": "an example of a group of people who write particularly poor books"},
        ],
      },
      {
        "range": [8, 13],
        "type": "matching_features",
        "instructions": "Look at the statements (Questions 8–13) and the list of books below. Match each statement with the book it relates to. You may use any letter more than once.",
        "choices": [
          {"label": "A", "text": "Guide to the Management Gurus"},
          {"label": "B", "text": "The Leader's Edge"},
          {"label": "C", "text": "The Next Big Idea"},
          {"label": "D", "text": "In Search of Excellence"},
          {"label": "E", "text": "Reengineering the Corporation"},
        ],
        "items": [
          {"number": 8, "prompt": "It examines the success of books in the genre."},
          {"number": 9, "prompt": "Statements made in it were later proved incorrect."},
          {"number": 10, "prompt": "It fails to live up to claims made about it."},
          {"number": 11, "prompt": "Advice given in it is seen to be actually harmful."},
          {"number": 12, "prompt": "It examines the theories of those who have developed management thinking."},
          {"number": 13, "prompt": "It states the obvious in an unappealing way."},
        ],
      },
    ],
  },
  {
    "number": 2,
    "title": "Stadium Australia",
    "paragraphs": [
      p("A", "You might ask, why be concerned about the architecture of a stadium? Surely, as long as the action is entertaining and the building is safe and reasonably comfortable, why should the aesthetics matter? This one question has dominated my professional life, and its answer is one I find myself continually rehearsing. If one accepts that sporting endeavour is as important an outlet for human expression as, say, the theatre or cinema, fine art or music, why shouldn't the buildings in which we celebrate this outlet be as grand and as inspirational as those we would expect, and demand, in those other areas of cultural life? Indeed, one could argue that because stadiums are, in many instances, far more popular than theatres or art galleries, we should actually devote more, and not less, attention to their form. Stadiums have frequently been referred to as 'cathedrals'. Football has often been dubbed 'the opera of the people'. What better way, therefore, to raise the general public's awareness and appreciation of quality design than to offer them the very best buildings in the field?"),
      p("B", "The list of stadiums is long and is not intended to suggest that these are necessarily poor buildings. Rather, that each has derived its reputation more from the events that it has staged, from its associations, than from the actual form it takes. Equally, those stadiums whose forms have been revered — such as the Maracana in Rio, or the San Siro in Milan — have turned out to be rather poorly designed in several respects, once one analyses them not as icons but as functioning 'public assembly facilities' (to use the current jargon). Finding the balance between beauty and practicality has never been easy."),
      p("C", "Homebush Bay was the site of the main Olympic Games complex for the Sydney Olympics of 2000. To put it politely, I am no great admirer of the Olympics as an event, or, rather, of the insane pressures its past bidding procedures have placed upon candidate cities. Nor, as a spectator, do I much enjoy the bloated Games programme and the consequent demands this places upon venues. Yet pressure from environmental groups, including Greenpeace, ensured that the 2000 Games would be the most environmentally friendly ever. What's more, much of the work was good-looking, distinctive and lively. 'That's a reflection of the Australian spirit,' I was told."),
      p("D", "At the centre of Homebush lay the main venue for the Olympics, Stadium Australia. It was funded by means of a BOOT (Build, Own, Operate and Transfer) contract which meant that the Stadium Australia consortium, led by the contractor Multiplex and the financiers Hambros, bore the bulk of the construction costs, in return for which it was allowed to operate the stadium for thirty years, and thus, it hopes, recoup its outlay, before handing the whole building over to the New South Wales government in the year 2030."),
      p("E", "Stadium Australia was the most environmentally friendly Olympic stadium ever built. Every single product and material used had to meet strict guidelines, even if it turned out to be more expensive. All the timber was either recycled or derived from renewable sources. In order to reduce energy costs, the design allowed for natural lighting in as many public areas as possible, supplemented by solar-powered units. Rainwater collected from the roof ran off into storage tanks, where it could be tapped for pitch irrigation. Stormwater run-off was collected for toilet flushing. Wherever possible, passive ventilation was used instead of mechanical air-conditioning. Even the steel and concrete from the two end stands due to be demolished at the end of the Olympics was to be recycled. Furthermore, no private cars were allowed on the Homebush site; instead, every spectator was to arrive by public transport, and quite right too. If ever there was a stadium to persuade a sceptic like myself that the Olympic Games do, after all, have a useful function in at least setting design and planning trends, this was the one. I was, and still am, I freely confess, quite knocked out by Stadium Australia."),
    ],
    "questionRange": [14, 26],
    "groups": [
      {
        "range": [14, 18],
        "type": "matching_headings",
        "instructions": "Reading Passage 2 has five paragraphs A–E. Choose the correct heading for each paragraph from the list of headings below.",
        "choices": [
          {"label": "i", "text": "A strange combination"},
          {"label": "ii", "text": "An overall requirement"},
          {"label": "iii", "text": "A controversial decision"},
          {"label": "iv", "text": "A strong contrast"},
          {"label": "v", "text": "A special set-up"},
          {"label": "vi", "text": "A promising beginning"},
          {"label": "vii", "text": "A shift in attitudes"},
          {"label": "viii", "text": "A strongly held belief"},
          {"label": "ix", "text": "A change of plan"},
          {"label": "x", "text": "A simple choice"},
        ],
        "items": [{"number": n, "prompt": f"Paragraph {chr(65+n-14)}"} for n in range(14, 19)],
      },
      {
        "range": [19, 22],
        "type": "true_false_not_given",
        "instructions": "Do the following statements agree with the information given in Reading Passage 2? TRUE / FALSE / NOT GIVEN",
        "items": [
          {"number": 19, "prompt": "The writer believes that safety and comfort alone make aesthetics unimportant in stadium design."},
          {"number": 20, "prompt": "Natural lighting was used as much as possible in public areas of Stadium Australia."},
          {"number": 21, "prompt": "Stadium Australia was demolished immediately after the Olympics."},
          {"number": 22, "prompt": "Private cars were the main way spectators reached the Homebush site."},
        ],
      },
      {
        "range": [23, 26],
        "type": "diagram_labeling",
        "instructions": "Label the diagram below. Choose NO MORE THAN THREE WORDS from the reading passage for each answer.",
        "wordLimit": "NO MORE THAN THREE WORDS",
        "context": "Stadium Australia — environmental features\nmaximum possible amount of 23_____ in public areas\n(not 24_____)\nstorage tank for rainwater → 25_____\nstormwater → 26_____",
        "items": [
          {"number": 23, "prompt": "maximum amount in public areas"},
          {"number": 24, "prompt": "what was avoided where possible for climate control"},
          {"number": 25, "prompt": "use of stored rainwater"},
          {"number": 26, "prompt": "use of collected stormwater"},
        ],
      },
    ],
  },
  {
    "number": 3,
    "title": "An ethnography of shopping",
    "paragraphs": [
      p("A", "For a one-year period I attempted to conduct an ethnography of shopping on and around a street in North London. This was carried out in association with Alison Clarke. I say 'attempted' because, given the absence of community and the intensely private nature of London households, this could not be an ethnography in the conventional sense. Nevertheless, through conversation, being present in the home and accompanying householders during their shopping, I tried to reach an understanding of the nature of shopping through greater or lesser exposure to 76 households. My part of the ethnography concentrated upon shopping itself. Alison Clarke has since been working with the same households, but focusing upon other aspects of domestic consumption."),
      p("B", "The study is to gloss over a wide diversity of degrees of involvement. The minimum requirement is simply that a householder has agreed to be interviewed about their shopping, which would include the local shopping parade, shopping centres and supermarkets. At the other extreme are families that we have come to know well during the course of the year. Interaction would include formal interviews, and a less formal presence within their homes, usually with a cup of tea. It also meant accompanying them on one or several 'events', which might comprise shopping trips or participation in activities associated with the area of Clarke's study, such as the meeting of a group supplying products for the home."),
      p("C", "In analysing and writing up the experience of an ethnography of shopping in North London, I am led in two opposed directions. The tradition of anthropological relativism leads to an emphasis upon difference, and there are many ways in which shopping can help us elucidate differences. For example, there are differences in the experience of shopping based on gender, age, ethnicity and class. There are also differences based on the various genres of shopping experience, from a mall to a corner shop. By contrast, there is the tradition of anthropological generalisation about 'peoples' and comparative theory."),
      p("D", "One of the most surprising findings, and one that would not emerge from the usual literature of economists, business studies or cultural studies, is that for most households in this street the act of shopping was hardly ever directed towards the person who was doing the shopping. Shopping is therefore not best understood as an individualistic or individualising act related to the subjectivity of the shopper. Rather, the act of buying goods is mainly directed at two forms of 'otherness'. The first of these expresses a relationship between the shopper and a particular other individual such as a child or partner, either present in the household, desired or imagined. The second of these is a relationship to a more general goal which transcends any immediate utility and is best understood as cosmological in that it takes the form of neither subject nor object but of the values to which people wish to dedicate themselves."),
      p("E", "It never occurred to me at any stage when carrying out the ethnography that I should consider the topic of sacrifice as relevant to this research. In no sense then could the ethnography be regarded as a testing of the ideas presented here. The literature that seemed most relevant in the initial analysis of the London material was that on thrift. The crucial element in opening up the potential of sacrifice for understanding shopping came through reading Bataille. Bataille, however, was merely the catalyst, since I will argue that it is the classic works on sacrifice and, in particular, the foundation to its modern study by Hubert and Mauss (1964) that has become the primary grounds for my interpretation. It is important, however, when reading the following account to note that when I use the word 'sacrifice', I only rarely refer to the colloquial sense of the term as used in the concept of the 'self-sacrificial' housewife. Mostly the allusion is to this literature on ancient sacrifice and the detailed analysis of the complex ritual sequence involved in traditional sacrifices."),
    ],
    "questionRange": [27, 40],
    "groups": [
      {
        "range": [27, 29],
        "type": "multiple_choice_multi",
        "instructions": "Choose THREE letters A–F. Which THREE of the following are problems the writer encountered when conducting his study?",
        "items": [
          {
            "number": n,
            "prompt": "Which THREE of the following are problems the writer encountered when conducting his study?",
            "options": [
              {"label": "A", "text": "uncertainty as to what the focus of the study should be"},
              {"label": "B", "text": "the difficulty of finding enough households to make the study worthwhile"},
              {"label": "C", "text": "the diverse nature of the population of the area"},
              {"label": "D", "text": "the reluctance of people to share information about their personal habits"},
              {"label": "E", "text": "the fact that he was unable to study some people's habits as much as others"},
              {"label": "F", "text": "people dropping out of the study after initially agreeing to take part"},
            ],
          }
          for n in (27, 28, 29)
        ],
      },
      {
        "range": [30, 37],
        "type": "yes_no_not_given",
        "instructions": "Do the following statements agree with the views of the writer in Reading Passage 3? YES / NO / NOT GIVEN",
        "items": [
          {"number": 30, "prompt": "Anthropological relativism is more widely applied than anthropological generalisation."},
          {"number": 31, "prompt": "Shopping lends itself to analysis based on anthropological relativism."},
          {"number": 32, "prompt": "Generalisations about shopping are possible."},
          {"number": 33, "prompt": "The conclusions drawn from this study will confirm some of the findings of other research."},
          {"number": 34, "prompt": "Shopping should be regarded as a basically unselfish activity."},
          {"number": 35, "prompt": "People sometimes analyse their own motives when they are shopping."},
          {"number": 36, "prompt": "The actual goods bought are the primary concern in the activity of shopping."},
          {"number": 37, "prompt": "It was possible to predict the outcome of the study before embarking on it."},
        ],
      },
      {
        "range": [38, 40],
        "type": "sentence_completion",
        "instructions": "Complete the sentences below with words taken from Reading Passage 3. Use NO MORE THAN THREE WORDS for each answer.",
        "wordLimit": "NO MORE THAN THREE WORDS",
        "items": [
          {"number": 38, "prompt": "The subject of written research the writer first thought was directly connected with his study was _____."},
          {"number": 39, "prompt": "The research the writer has been most inspired by was carried out by _____."},
          {"number": 40, "prompt": "The writer mostly does not use the meaning of 'sacrifice' that he regards as _____."},
        ],
      },
    ],
  },
]

R = d["answerKey"]["reading"]
R.update({
  "1": "B", "2": "C",
  "3": "H", "4": "E", "5": "D", "6": "C", "7": "G",
  "8": "C", "9": "D", "10": "B", "11": "E", "12": "A", "13": "B",
  "14": "viii", "15": "iv", "16": "vi", "17": "v", "18": "ii",
  "19": "FALSE", "20": "TRUE", "21": "FALSE", "22": "FALSE",
  "23": "natural lighting",
  "24": ["mechanical air-conditioning", "mechanical air conditioning", "air-conditioning"],
  "25": ["pitch irrigation", "irrigation"],
  "26": ["toilet flushing", "flushing"],
  "27": ["C", "D", "E"], "28": ["C", "D", "E"], "29": ["C", "D", "E"],
  "30": "NOT GIVEN", "31": "YES", "32": "YES", "33": "NO",
  "34": "YES", "35": "NOT GIVEN", "36": "NO", "37": "NO",
  "38": "thrift",
  "39": ["Hubert and Mauss", "Hubert & Mauss"],
  "40": ["colloquial", "the colloquial sense", "colloquial sense"],
})

for pi, pass_ in enumerate(d["reading"]):
    chars = sum(len(x["text"]) for x in pass_["paragraphs"])
    print(f"P{pi+1} {pass_['title'][:40]}: {len(pass_['paragraphs'])}p {chars}c")
    for x in pass_["paragraphs"]:
        if "list is long and is not intended" in x["text"] and "why be concerned" in x["text"]:
            raise SystemExit("still interleaved")

path.write_text(json.dumps(d, indent=2) + "\n")
print("WROTE", path)
