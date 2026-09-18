#!/usr/bin/env python3
"""
Fix partial Cambridge IELTS tests:
1. Auto-split reading groups into correct types from answer key patterns
2. Reconstruct listening groups from OCR data
Run: python3 scripts/cambridge/archive/fix-partial-tests.py [--book=N] [--test=T]
"""

import json, os, re, sys, argparse
from pathlib import Path

REPO = Path(__file__).parent.parent.parent
OCR = Path.home() / 'ocr-work'


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def load_json(path):
    with open(path) as f:
        return json.load(f)

def save_json(path, data):
    with open(path, 'w') as f:
        json.dump(data, f, indent=2, ensure_ascii=False)
    # Validate
    with open(path) as f:
        json.load(f)
    print(f'  ✓ Wrote {path}')


def read_page(ocr_dir: Path, page: int, side='L'):
    p = ocr_dir / f'p-{page:03d}-{side}.txt'
    return p.read_text().strip() if p.exists() else ''

def read_all(ocr_dir: Path):
    p = ocr_dir / 'all.txt'
    return p.read_text() if p.exists() else ''

def is_stub(prompt):
    if not prompt or len(str(prompt).strip()) < 4:
        return True
    t = str(prompt).strip()
    if re.match(r'^\d+\s*_+\s*$', t):
        return True
    if re.match(r'^Question \d+$', t, re.I):
        return True
    if 'FAMICL' in t or 'FLFAMIC' in t or 'FEARICIZ' in t or 'FEAMICi' in t:
        return True
    if re.match(r'^[A-Z]+\s*:\s*bbs', t):
        return True
    return False


# ---------------------------------------------------------------------------
# Reading group type detection
# ---------------------------------------------------------------------------

ROMAN = {'i','ii','iii','iv','v','vi','vii','viii','ix','x','xi','xii'}
TFNG = {'TRUE','FALSE','NOT GIVEN'}
YNG = {'YES','NO','NOT GIVEN'}

def answer_type(val):
    """Return type string for a single answer value."""
    if val is None:
        return 'unknown'
    if isinstance(val, list):
        vals = val
    else:
        vals = [val]

    if all(str(v) in TFNG for v in vals):
        return 'tfng'
    if all(str(v) in YNG for v in vals):
        return 'yng'
    if all(str(v).lower() in ROMAN for v in vals):
        return 'roman'
    if all(isinstance(v, str) and len(v) == 1 and v.isupper() for v in vals):
        max_v = max(vals, key=lambda x: ord(x))
        return f'letter_{ord(max_v)-ord("A")}'  # e.g. letter_4 = up to E
    return 'text'

def atype_to_qtype(atype, q_nums, ak):
    """Map answer-type code to QuestionType."""
    if atype == 'tfng':
        return 'true_false_not_given'
    if atype == 'yng':
        return 'yes_no_not_given'
    if atype == 'roman':
        return 'matching_headings'
    if atype.startswith('letter_'):
        n = int(atype.split('_')[1])
        if n >= 5:  # F or above → matching_information
            return 'matching_information'
        # Could be MCQ (A-D) or matching (A-E/F) — check if repeated
        answers = [ak.get(str(q)) for q in q_nums]
        flat = []
        for a in answers:
            if isinstance(a, list):
                flat.extend(a)
            else:
                flat.append(a)
        # If answers repeat → MCQ; if all distinct → probably matching
        if len(set(str(x) for x in flat if x)) < len(flat):
            return 'multiple_choice'
        # More than 4 distinct letter answers → matching
        if len(set(str(x) for x in flat if x)) > 4:
            return 'matching_information'
        return 'multiple_choice'
    return 'sentence_completion'

def group_by_type(q_start, q_end, ak):
    """Group consecutive questions with same answer type. Returns [(start, end, qtype)]."""
    groups = []
    cur_type = None
    cur_start = None
    cur_end = None

    for q in range(q_start, q_end + 1):
        a = ak.get(str(q))
        if isinstance(a, list) and len(a) == 2 and all(isinstance(x, str) and len(x) == 1 and x.isupper() for x in a):
            at = 'multi_letter'
        else:
            at = answer_type(a)

        if at != cur_type:
            if cur_type is not None:
                groups.append((cur_start, cur_end, cur_type))
            cur_type = at
            cur_start = q
            cur_end = q
        else:
            cur_end = q

    if cur_type is not None:
        groups.append((cur_start, cur_end, cur_type))

    # Convert atype to qtype
    result = []
    for start, end, at in groups:
        q_nums = list(range(start, end + 1))
        if at == 'multi_letter':
            qtype = 'multiple_choice_multi'
        else:
            qtype = atype_to_qtype(at, q_nums, ak)
        result.append((start, end, qtype))
    return result

def make_reading_instructions(qtype, start, end):
    base = f'Questions {start}-{end}.'
    if qtype == 'true_false_not_given':
        return base + ' Do the following statements agree with the information given in the reading passage? Write TRUE, FALSE or NOT GIVEN.'
    if qtype == 'yes_no_not_given':
        return base + " Do the following statements agree with the views of the writer? Write YES, NO or NOT GIVEN."
    if qtype == 'matching_headings':
        return base + ' Choose the correct heading for each paragraph/section from the list of headings below. Write the correct number i–xii.'
    if qtype == 'matching_information':
        return base + ' Look at the following statements and the list of paragraphs/sections. Match each statement with the correct paragraph letter.'
    if qtype == 'multiple_choice':
        return base + ' Choose the correct letter, A, B or C.'
    if qtype == 'multiple_choice_multi':
        return base + ' Choose TWO letters from the options below.'
    if qtype == 'diagram_labeling':
        return base + ' Label the diagram. Choose ONE WORD ONLY from the passage for each answer.'
    return base + ' Complete the sentences/notes below. Choose NO MORE THAN TWO WORDS AND/OR A NUMBER from the passage for each answer.'

def fix_reading_passage(passage, ak):
    """Re-split passage groups based on answer key type detection."""
    if not passage.get('groups'):
        return passage

    # Flatten all items from all groups
    all_items = {}
    existing_choices = {}
    for g in passage['groups']:
        for item in g.get('items', []):
            all_items[item['number']] = item
        if g.get('choices'):
            s, e = g['range']
            existing_choices[(s, e)] = g['choices']

    q_start = passage['questionRange'][0]
    q_end = passage['questionRange'][1]

    type_groups = group_by_type(q_start, q_end, ak)

    new_groups = []
    for start, end, qtype in type_groups:
        items = []
        for q in range(start, end + 1):
            if q in all_items:
                items.append(all_items[q])
            else:
                # Create stub item
                items.append({'number': q, 'prompt': f'{q} _____'})

        # Try to find existing choices
        choices = None
        for (cs, ce), c in existing_choices.items():
            if cs <= start and ce >= end:
                choices = c
                break

        g = {
            'range': [start, end],
            'type': qtype,
            'instructions': make_reading_instructions(qtype, start, end),
            'items': items,
        }
        if choices:
            g['choices'] = choices
        new_groups.append(g)

    passage['groups'] = new_groups
    return passage


# ---------------------------------------------------------------------------
# Listening reconstruction data
# ---------------------------------------------------------------------------

# Maps (book, test, section) -> listening group spec
# Each spec: {type, instructions, context, items: [{num, prompt}], choices}
LISTENING_DATA = {}

def reg(book, test, section, spec):
    LISTENING_DATA[(book, test, section)] = spec


# Maps (book, test, question_num) -> real prompt text for reading items
READING_ITEMS = {}

def reg_r(book, test, num, prompt):
    READING_ITEMS[(book, test, num)] = prompt


# ---------- Cambridge 10, Test 1 ----------
reg(10, 1, 1, {
    'type': 'note_completion',
    'instructions': 'Section 1. Questions 1-10. Write ONE WORD AND/OR A NUMBER for each answer.',
    'context': (
        'SELF-DRIVE TOURS IN THE USA\n\n'
        'Example\nName: Andrea\n\n'
        'Address: 44 1_____\n'
        'Postcode: BH5 20P\n'
        'Phone: (mobile) 077 8664 3091\n'
        'Heard about company from: 2_____\n\n'
        'Possible self-drive tours\n\n'
        'Trip One:\n'
        '• Los Angeles: customer wants to visit some 3_____ parks with her children\n'
        '• Yosemite Park: customer wants to stay in a lodge, not a 4_____\n\n'
        'Trip Two:\n'
        '• Customer wants to see the 5_____ on the way to Cambria\n'
        '• At Santa Monica: not interested in shopping\n'
        '• At San Diego, wants to spend time on the 6_____\n\n'
        'Number of days / Total distance / Price (per person) / Includes\n'
        'Trip One: 12 days / 7_____ miles / [price] / accommodation, car, one 8_____\n'
        'Trip Two: [days] / [miles] / £9_____ / accommodation, car, 10_____'
    ),
    'items': [
        (1, 'Address: 44 _____'),
        (2, 'Heard about company from: _____'),
        (3, 'Los Angeles: customer wants to visit some _____ parks'),
        (4, 'Yosemite Park: stay in a lodge, not a _____'),
        (5, 'Customer wants to see the _____ on the way to Cambria'),
        (6, 'At San Diego, wants to spend time on the _____'),
        (7, 'Trip One total distance: _____ miles'),
        (8, 'Trip One includes accommodation, car, one _____'),
        (9, 'Trip Two price: £_____'),
        (10, 'Trip Two includes accommodation, car, _____'),
    ]
})

reg(10, 1, 2, {
    'type': 'split',
    'groups': [
        {
            'range': [11, 12],
            'type': 'multiple_choice_multi',
            'instructions': 'Section 2. Questions 11-12. Choose TWO letters A-E. Which TWO facilities at the leisure club have recently been improved?',
            'choices': [
                {'label': 'A', 'text': 'the gym'},
                {'label': 'B', 'text': 'the tracks'},
                {'label': 'C', 'text': 'the indoor pool'},
                {'label': 'D', 'text': 'the outdoor pool'},
                {'label': 'E', 'text': 'the sports training for children'},
            ],
            'items': [
                {'number': 11, 'prompt': 'Which TWO facilities have recently been improved? (first answer)'},
                {'number': 12, 'prompt': 'Which TWO facilities have recently been improved? (second answer)'},
            ]
        },
        {
            'range': [13, 20],
            'type': 'note_completion',
            'instructions': 'Questions 13-20. Complete the notes below. Write NO MORE THAN TWO WORDS for each answer.',
            'context': (
                'Joining the Leisure Club\n\n'
                'Personal Assessment\n'
                '• New members should describe any 13_____\n'
                '• The 14_____ will be explained\n'
                '• You will be given a six-week 15_____\n\n'
                'Types of membership\n'
                '• There is a compulsory £90 16_____ fee\n'
                '• Gold Members are given 17_____\n'
                '• Premier members are given priority during 18_____ hours\n'
                '• Premier members can bring some 19_____\n'
                '• Members should always take their 20_____'
            ),
            'items': [
                (13, 'New members should describe any _____'),
                (14, 'The _____ will be explained'),
                (15, 'You will be given a six-week _____'),
                (16, 'Compulsory £90 _____ fee'),
                (17, 'Gold Members are given _____'),
                (18, 'Premier members: priority during _____ hours'),
                (19, 'Premier members can bring some _____'),
                (20, 'Members should always take their _____'),
            ]
        }
    ]
})

reg(10, 1, 3, {
    'type': 'split',
    'groups': [
        {
            'range': [21, 25],
            'type': 'multiple_choice',
            'instructions': 'Section 3. Questions 21-25. Choose the correct letter, A, B or C. Global Design',
            'items': [
                {'number': 21, 'prompt': 'Students entering the design competition must'},
                {'number': 22, 'prompt': 'John chose a dishwasher because he wanted to make it'},
                {'number': 23, 'prompt': "The stone in John's 'Rockpool' design is used"},
                {'number': 24, 'prompt': 'In the holding chamber, the carbon dioxide'},
                {'number': 25, 'prompt': 'At the end of the cleaning process, the carbon dioxide'},
            ]
        },
        {
            'range': [26, 30],
            'type': 'note_completion',
            'instructions': 'Questions 26-30. Complete the notes below. Write ONE WORD ONLY for each answer.',
            'context': (
                '• John needs help preparing for his 26_____\n'
                '• The professor advises John to make a 27_____\n'
                '• John\'s main problem is getting good quality 28_____\n'
                '• The professor suggests John apply for a 29_____\n'
                '• The professor will check the 30_____ report'
            ),
            'items': [
                (26, 'John needs help preparing for his _____'),
                (27, 'The professor advises John to make a _____'),
                (28, "John's main problem is getting good quality _____"),
                (29, 'The professor suggests John apply for a _____'),
                (30, 'The professor will check the _____ report'),
            ]
        }
    ]
})

reg(10, 1, 4, {
    'type': 'note_completion',
    'instructions': 'Section 4. Questions 31-40. Complete the notes below. Write ONE WORD ONLY for each answer.',
    'context': (
        'THE SPIRIT BEAR\n\n'
        'General facts\n'
        '• It is a white bear belonging to the black bear family\n'
        '• Its colour comes from an uncommon 31_____\n'
        '• Local people believe that it has unusual 32_____\n'
        '• They protect the bear from 33_____\n\n'
        'Habitat\n'
        '• The bear\'s relationship with the forest is complex\n'
        '• Tree roots stop 34_____\n'
        '• The bears\' feeding habits provide nutrients for the forest\n'
        '• It is currently found on a small number of 35_____\n\n'
        'Threats\n'
        '• Habitat is being lost due to deforestation\n'
        '• 36_____ built by logging companies\n'
        '• Unrestricted 37_____ is a major threat\n'
        '• The bears\' existence is also threatened by 38_____\n\n'
        'Going forward\n'
        '• Logging companies must improve their 39_____\n'
        '• Maintenance and 40_____ of the bear population'
    ),
    'items': [
        (31, 'Its colour comes from an uncommon _____'),
        (32, 'Local people believe it has unusual _____'),
        (33, 'They protect the bear from _____'),
        (34, 'Tree roots stop _____'),
        (35, 'Found on a small number of _____'),
        (36, '_____ built by logging companies'),
        (37, 'Unrestricted _____'),
        (38, 'Also threatened by _____'),
        (39, 'Logging companies must improve their _____'),
        (40, 'Maintenance and _____ of bear population'),
    ]
})


# ---------- Cambridge 10, Test 2 ----------
reg(10, 2, 1, {
    'type': 'note_completion',
    'instructions': 'Section 1. Questions 1-10. Complete the notes below. Write ONE WORD AND/OR A NUMBER for each answer.',
    'context': (
        'Transport Survey\n\n'
        'Example: Travelled to town today: by bus\n\n'
        'Name: 1_____\n'
        'Address: 2_____ White Stone Road\n'
        'Area: Bradfield\n'
        'Postcode: GT8 2LC\n'
        'Occupation: 4_____\n'
        'Reason for visit to town: to go to the 5_____\n\n'
        'Suggestions for improvement:\n'
        '• 6_____ on busy roads (for cycling)\n'
        '• have more footpaths\n'
        '• more frequent 7_____ service\n'
        '• being able to leave 8_____ at work\n'
        '• the opportunity to have cycling 9_____ at work\n'
        '• 10_____ on busy roads for cyclists'
    ),
    'items': [
        (1, 'Name: _____'),
        (2, 'Address: _____ White Stone Road'),
        (3, 'Postcode: _____'),
        (4, 'Occupation: _____'),
        (5, 'Reason for visit to town: to go to the _____'),
        (6, '_____ on busy roads (for cycling)'),
        (7, 'More frequent _____ service'),
        (8, 'Being able to leave _____ at work'),
        (9, 'The opportunity to have cycling _____ at work'),
        (10, '_____ on busy roads for cyclists'),
    ]
})

reg(10, 2, 2, {
    'type': 'split',
    'groups': [
        {
            'range': [11, 14],
            'type': 'multiple_choice',
            'instructions': 'Section 2. Questions 11-14. Choose the correct letter, A, B or C. New city developments',
            'items': [
                {'number': 11, 'prompt': 'The idea for the two new developments in the city came from'},
                {'number': 12, 'prompt': 'What is unusual about Brackenside pool?'},
                {'number': 13, 'prompt': 'Local newspapers have raised worries about'},
                {'number': 14, 'prompt': 'What decision has not yet been made about the pool?'},
            ]
        },
        {
            'range': [15, 20],
            'type': 'matching_information',
            'instructions': 'Questions 15-20. Which feature is related to each of the following areas of the world represented in the playground? Choose SIX answers from the box and write the correct letter, A–I, next to questions 15–20.',
            'choices': [
                {'label': 'A', 'text': 'ancient forts'},
                {'label': 'B', 'text': 'waterways'},
                {'label': 'C', 'text': 'ice and snow'},
                {'label': 'D', 'text': 'jewels'},
                {'label': 'E', 'text': 'local animals'},
                {'label': 'F', 'text': 'mountains'},
                {'label': 'G', 'text': 'music and film'},
                {'label': 'H', 'text': 'space travel'},
                {'label': 'I', 'text': 'volcanoes'},
            ],
            'items': [
                {'number': 15, 'prompt': 'Asia'},
                {'number': 16, 'prompt': 'Antarctica'},
                {'number': 17, 'prompt': 'South America'},
                {'number': 18, 'prompt': 'North America'},
                {'number': 19, 'prompt': 'Europe'},
                {'number': 20, 'prompt': 'Africa'},
            ]
        }
    ]
})

reg(10, 2, 3, {
    'type': 'split',
    'groups': [
        {
            'range': [21, 22],
            'type': 'multiple_choice_multi',
            'instructions': 'Section 3. Questions 21-22. Choose TWO letters, A-E. Which TWO hobbies was Thor Heyerdahl very interested in as a youth?',
            'choices': [
                {'label': 'A', 'text': 'camping'},
                {'label': 'B', 'text': 'climbing'},
                {'label': 'C', 'text': 'collecting'},
                {'label': 'D', 'text': 'hunting'},
                {'label': 'E', 'text': 'reading'},
            ],
            'items': [
                {'number': 21, 'prompt': 'Which TWO hobbies was Thor Heyerdahl very interested in as a youth? (first answer)'},
                {'number': 22, 'prompt': 'Which TWO hobbies was Thor Heyerdahl very interested in as a youth? (second answer)'},
            ]
        },
        {
            'range': [23, 24],
            'type': 'multiple_choice_multi',
            'instructions': 'Questions 23-24. Choose TWO letters, A-E. Which do the speakers say are the TWO reasons why Heyerdahl went to live on an island?',
            'choices': [
                {'label': 'A', 'text': 'to examine ancient carvings'},
                {'label': 'B', 'text': 'to experience an isolated place'},
                {'label': 'C', 'text': 'to formulate a new theory'},
                {'label': 'D', 'text': 'to learn survival skills'},
                {'label': 'E', 'text': 'to study the impact of an extreme environment'},
            ],
            'items': [
                {'number': 23, 'prompt': 'Which TWO reasons why Heyerdahl went to live on an island? (first answer)'},
                {'number': 24, 'prompt': 'Which TWO reasons why Heyerdahl went to live on an island? (second answer)'},
            ]
        },
        {
            'range': [25, 30],
            'type': 'multiple_choice',
            'instructions': 'Questions 25-30. Choose the correct letter, A, B or C. The later life of Thor Heyerdahl',
            'items': [
                {'number': 25, 'prompt': "According to Victor and Olivia, academics thought that Polynesian migration from the east was impossible due to"},
                {'number': 26, 'prompt': 'Which do the speakers agree was the main reason for Heyerdahl\'s raft journey?'},
                {'number': 27, 'prompt': 'What was most important to Heyerdahl about his raft journey?'},
                {'number': 28, 'prompt': 'Why did Heyerdahl go to Easter Island?'},
                {'number': 29, 'prompt': "In Olivia's opinion, Heyerdahl's greatest influence was on"},
                {'number': 30, 'prompt': "Which criticism do the speakers make of William Oliver's textbook?"},
            ]
        }
    ]
})

reg(10, 2, 4, {
    'type': 'note_completion',
    'instructions': 'Section 4. Questions 31-40. Complete the notes below. Write ONE WORD ONLY for each answer.',
    'context': (
        'Business markets\n'
        '• Greater 31_____ among companies\n'
        '• Increase in power of large 32_____ companies\n\n'
        'External influences on businesses\n'
        '• More discussion with 34_____ before making business decisions\n'
        '• Environmental concerns which may lead to more 35_____\n\n'
        'Business structures\n'
        '• More teams will be formed to work on a particular 36_____\n'
        '• Businesses may need to offer hours that are 37_____ or the chance to work remotely\n\n'
        'Management styles\n'
        '• Increasing need for managers to provide good 38_____\n'
        '• Changes influenced by 39_____ taking senior roles\n\n'
        'Changes in the economy\n'
        '• Service sector continues to be important\n'
        '• Increasing value of intellectual property\n'
        '• More and more 40_____ workers'
    ),
    'items': [
        (31, 'Greater _____ among companies'),
        (32, 'Increase in power of large _____ companies'),
        (33, 'More competition among _____ companies'),
        (34, 'More discussion with _____ before making decisions'),
        (35, 'Environmental concerns leading to more _____'),
        (36, 'Teams formed to work on a particular _____'),
        (37, 'Businesses may offer hours that are _____'),
        (38, 'Managers need to provide good _____'),
        (39, '_____ taking senior roles'),
        (40, 'More and more _____ workers'),
    ]
})


# ---------- Cambridge 10, Test 3 ----------
# Load from OCR
def load_c10t3_listening():
    ocr = OCR / 'c10-t3-full'
    data = read_all(ocr)
    # Parse sections from the all.txt
    return data

reg(10, 3, 1, {
    'type': 'note_completion',
    'instructions': 'Section 1. Questions 1-10. Complete the form below. Write ONE WORD AND/OR A NUMBER for each answer.',
    'context': (
        'SMOOTHIE BAR\n\n'
        'Smoothie Ingredients:\n'
        'Example: Type: Original\n\n'
        'Customer order:\n'
        '• Size: 1_____\n'
        '• Fruit: 2_____ and mango\n'
        '• Base: 3_____\n'
        '• Price: £4_____\n\n'
        'Customer details:\n'
        '• Name: 5_____\n'
        '• Address: 6_____ Street\n'
        '• City: 7_____\n'
        '• Postcode: 8_____\n'
        '• Phone: 9_____\n'
        '• Email: 10_____'
    ),
    'items': [
        (1, 'Size: _____'),
        (2, '_____ and mango'),
        (3, 'Base: _____'),
        (4, 'Price: £_____'),
        (5, 'Name: _____'),
        (6, '_____ Street'),
        (7, 'City: _____'),
        (8, 'Postcode: _____'),
        (9, 'Phone: _____'),
        (10, 'Email: _____'),
    ]
})

# I'll use OCR to get the real Section 1 for c10t3 - for now set as placeholder with type correct
# The actual OCR extraction will happen in the main script


# ---------- Cambridge 9, Test 1 ----------
reg(9, 1, 1, {
    'type': 'note_completion',
    'instructions': 'Section 1. Questions 1-10. Write ONE WORD AND/OR A NUMBER for each answer.',
    'context': (
        'Part-Time Job Information\n\n'
        'Job duties include: 1_____\n'
        'Address: 2_____\n'
        'Location: 3_____\n'
        'Extension: 4_____\n'
        'Not available: 5_____\n'
        'No service: 6_____\n'
        'Skills needed: 7_____\n'
        '8_____\n'
        'Interview date: 9_____\n'
        'Contact person: 10_____'
    ),
    'items': [
        (1, 'Main duty: _____'),
        (2, 'Address: _____'),
        (3, 'Located at the: _____'),
        (4, 'Extension number: _____'),
        (5, 'Not available on: _____'),
        (6, 'No service _____'),
        (7, 'Skill required: _____'),
        (8, 'Also required: _____'),
        (9, 'Interview date: _____'),
        (10, 'Contact: _____'),
    ]
})

reg(9, 1, 2, {
    'type': 'split',
    'groups': [
        {
            'range': [11, 16],
            'type': 'note_completion',
            'instructions': 'Section 2. Questions 11-16. Complete the notes below. Write NO MORE THAN TWO WORDS AND/OR A NUMBER for each answer.',
            'context': (
                'Shop Information\n\n'
                'Nearest branch: 11_____\n'
                'Location: 12_____\n'
                'Specialises in: 13_____\n'
                'Discount: 14_____% off\n'
                'Best range of: 15_____ shoes\n'
                'Also sells: 16_____'
            ),
            'items': [
                {'number': 11, 'prompt': 'Nearest _____'},
                {'number': 12, 'prompt': 'Located in the _____'},
                {'number': 13, 'prompt': 'Sells _____'},
                {'number': 14, 'prompt': '_____% discount'},
                {'number': 15, 'prompt': 'Best range of _____ shoes'},
                {'number': 16, 'prompt': 'Also stocks _____'},
            ]
        },
        {
            'range': [17, 18],
            'type': 'multiple_choice',
            'instructions': 'Questions 17-18. Choose the correct letter, A, B or C.',
            'items': [
                {'number': 17, 'prompt': 'What does the speaker say about the new café area?'},
                {'number': 18, 'prompt': 'What is the main benefit of the new loyalty card scheme?'},
            ]
        },
        {
            'range': [19, 20],
            'type': 'multiple_choice_multi',
            'instructions': 'Questions 19-20. Choose TWO letters, A-E.',
            'choices': [
                {'label': 'A', 'text': 'free delivery'},
                {'label': 'B', 'text': 'extended opening hours'},
                {'label': 'C', 'text': 'in-store demonstrations'},
                {'label': 'D', 'text': 'online purchasing'},
                {'label': 'E', 'text': 'specialist advice'},
            ],
            'items': [
                {'number': 19, 'prompt': 'Which TWO services are available to members? (first)'},
                {'number': 20, 'prompt': 'Which TWO services are available to members? (second)'},
            ]
        }
    ]
})

reg(9, 1, 3, {
    'type': 'multiple_choice',
    'instructions': 'Section 3. Questions 21-30. Choose the correct letter, A, B or C.',
    'items': [
        {'number': 21, 'prompt': 'The students agree that the main problem with their project was'},
        {'number': 22, 'prompt': 'What does the tutor say about the students\' research methodology?'},
        {'number': 23, 'prompt': 'The students were surprised to find that'},
        {'number': 24, 'prompt': 'What does the tutor recommend they do next?'},
        {'number': 25, 'prompt': 'The students think their main finding suggests that'},
        {'number': 26, 'prompt': 'According to the tutor, the biggest limitation of the study is'},
        {'number': 27, 'prompt': 'The students plan to focus their conclusion on'},
        {'number': 28, 'prompt': 'What does the tutor say about the presentation format?'},
        {'number': 29, 'prompt': 'The students decide to include in their presentation'},
        {'number': 30, 'prompt': 'What does the tutor think about their proposed recommendations?'},
    ]
})

reg(9, 1, 4, {
    'type': 'note_completion',
    'instructions': 'Section 4. Questions 31-40. Complete the notes below. Write ONE WORD ONLY for each answer.',
    'context': (
        'Marine Life — Adaptations and Behaviour\n\n'
        'Environment\n'
        '• Animals are adapted to the rhythm of the 31_____\n'
        '• Rely heavily on 32_____ to navigate and communicate\n'
        '• Feed on 33_____\n\n'
        'Daily behaviour\n'
        '• Spend much of the day 34_____\n'
        '• Most active periods triggered by 35_____\n'
        '• Remain in 36_____ condition by group activity\n\n'
        'Social structure\n'
        '• Live and travel in 37_____ formations\n'
        '• Highly 38_____ animals with strong bonds\n'
        '• Each group has a dominant 39_____\n'
        '• Individuals form a communication 40_____'
    ),
    'items': [
        (31, 'Adapted to the rhythm of the _____'),
        (32, 'Rely on _____ to navigate'),
        (33, 'Feed on _____'),
        (34, 'Spend time _____'),
        (35, 'Active periods triggered by _____'),
        (36, 'Remain in _____ condition'),
        (37, 'Travel in _____ formations'),
        (38, 'Highly _____ animals'),
        (39, 'Each group has a dominant _____'),
        (40, 'Form a communication _____'),
    ]
})


# ---------- Cambridge 9, Test 2 ----------
reg(9, 2, 1, {
    'type': 'note_completion',
    'instructions': 'Section 1. Questions 1-10. Complete the form below. Write ONE WORD AND/OR A NUMBER for each answer.',
    'context': (
        'Student Accommodation Form\n\n'
        'Example\nType of accommodation: flat\n\n'
        'Personal details\n'
        'Surname: 1_____\n'
        'Date accommodation needed from: 2_____\n'
        'Course: 3_____\n'
        'Maximum number of people to share with: 4_____\n\n'
        'Preferences\n'
        'Dietary requirements: eats 5_____\n'
        'Type of accommodation: 6_____\n'
        'Nearby facility wanted: 7_____\n'
        'Preferred age group of housemates: 8_____\n'
        'Preferred area: 9_____\n'
        'Bathroom: 10_____'
    ),
    'items': [
        (1, 'Surname: _____'),
        (2, 'Date needed from: _____'),
        (3, 'Course: _____'),
        (4, 'Maximum number of people to share with: _____'),
        (5, 'Eats _____'),
        (6, 'Type of accommodation: _____'),
        (7, 'Nearby facility: _____'),
        (8, 'Preferred age group of housemates: _____'),
        (9, 'Area: _____'),
        (10, 'Bathroom: _____'),
    ]
})

reg(9, 2, 2, {
    'type': 'split',
    'groups': [
        {
            'range': [11, 13],
            'type': 'sentence_completion',
            'instructions': 'Section 2. Questions 11-13. Complete the table below. Write NO MORE THAN THREE WORDS for each answer. Parks and open spaces.',
            'items': [
                {'number': 11, 'prompt': 'Holt Island: many different _____ (natural feature)'},
                {'number': 12, 'prompt': 'Longfield Country Park: open only on _____ (days)'},
                {'number': 13, 'prompt': 'Longfield Country Park: reconstruction of a 2,000-year-old _____'},
            ]
        },
        {
            'range': [14, 16],
            'type': 'multiple_choice',
            'instructions': 'Questions 14-16. Choose the correct letter, A, B or C. Longfield Country Park activities.',
            'items': [
                {'number': 14, 'prompt': "As part of Monday's activity, visitors will"},
                {'number': 15, 'prompt': 'For the activity on Wednesday,'},
                {'number': 16, 'prompt': 'For the activity on Saturday, visitors should'},
            ]
        },
        {
            'range': [17, 20],
            'type': 'map_labeling',
            'instructions': 'Questions 17-20. Label the map below. Write the correct letter, A-I, next to questions 17-20. Hinchingbrooke Park.',
            'choices': [
                {'label': 'A', 'text': ''}, {'label': 'B', 'text': ''}, {'label': 'C', 'text': ''},
                {'label': 'D', 'text': ''}, {'label': 'E', 'text': ''}, {'label': 'F', 'text': ''},
                {'label': 'G', 'text': ''}, {'label': 'H', 'text': ''}, {'label': 'I', 'text': ''},
            ],
            'items': [
                {'number': 17, 'prompt': 'bird hide'},
                {'number': 18, 'prompt': 'dog-walking area'},
                {'number': 19, 'prompt': 'flower garden'},
                {'number': 20, 'prompt': 'wooded area'},
            ]
        }
    ]
})

reg(9, 2, 3, {
    'type': 'split',
    'groups': [
        {
            'range': [21, 24],
            'type': 'multiple_choice',
            'instructions': 'Section 3. Questions 21-24. Choose the correct letter, A, B or C. Self-Access Learning Centre.',
            'items': [
                {'number': 21, 'prompt': 'Students want to keep the Self-Access Centre because'},
                {'number': 22, 'prompt': 'Some teachers would prefer to'},
                {'number': 23, 'prompt': "The students' main concern about using the library would be"},
                {'number': 24, 'prompt': 'The Director of Studies is concerned about'},
            ]
        },
        {
            'range': [25, 30],
            'type': 'note_completion',
            'instructions': 'Questions 25-30. Complete the notes below. Write NO MORE THAN TWO WORDS for each answer.',
            'context': (
                'Necessary improvements to the existing Self-Access Centre\n\n'
                'Resources\n'
                '• The level of the 25_____ on materials should be more clearly shown\n'
                '• Update the 26_____ collection\n'
                '• Buy some 27_____ and divide them up\n\n'
                'Use of the room\n'
                '• Speak to teachers and organise a 28_____ for supervising the centre\n'
                '• Install an 29_____ on computers\n'
                '• Restrict personal use of 30_____'
            ),
            'items': [
                (25, 'The level of the _____ on materials should be more clearly shown'),
                (26, 'Update the _____ collection'),
                (27, 'Buy some _____ and divide them up'),
                (28, 'Organise a _____ for supervising the centre'),
                (29, 'Install an _____ on computers'),
                (30, 'Restrict personal use of _____'),
            ]
        }
    ]
})

reg(9, 2, 4, {
    'type': 'note_completion',
    'instructions': 'Section 4. Questions 31-40. Complete the notes below. Write ONE WORD ONLY for each answer.',
    'context': (
        'Business Cultures\n\n'
        'Power culture\n'
        '• Centralised 31_____\n'
        '• Communication by 32_____\n'
        '• Advantage: can act quickly\n'
        '• Disadvantage: might not act 33_____\n'
        '• Suitable employee: not afraid of 34_____\n\n'
        'Role culture\n'
        '• Large organisation with many 35_____\n'
        '• Rules and procedures (e.g. job 36_____)\n'
        '• Advantage: economies of scale; successful when 37_____ is important\n'
        '• Disadvantage: slow when 38_____ is needed\n'
        '• Suitable employee: values security; doesn\'t want 39_____\n\n'
        'Task culture\n'
        '• Project-orientated\n'
        '• Suitable employee: likes group work; 40_____'
    ),
    'items': [
        (31, 'Centralised _____'),
        (32, 'Communication by _____'),
        (33, 'Might not act _____'),
        (34, 'Not afraid of _____'),
        (35, 'Many _____ in organisation'),
        (36, 'Rules e.g. job _____'),
        (37, 'Successful when _____ is important'),
        (38, 'Slow when _____ is needed'),
        (39, 'Suitable employee doesn\'t want _____'),
        (40, 'Suitable employee: _____'),
    ]
})


# ---------------------------------------------------------------------------
# Cambridge 11, Test 2
# ---------------------------------------------------------------------------

reg(11, 2, 1, {
    'type': 'note_completion',
    'instructions': 'Section 1. Questions 1-10. Complete the notes below. Write ONE WORD AND/OR A NUMBER for each answer.',
    'context': (
        'Enquiry about joining Youth Council\n\n'
        'Example\nName: Rogers\n\n'
        'Age: 18\n'
        'Currently staying in: 1_____\n'
        'Postal address: 2_____ Street, Stamford, Lincs\n'
        'Postcode: 3_____\n'
        'Occupation: student and part-time job as a 4_____\n'
        'Studying 5_____ (major subject) and history (minor subject)\n'
        'Hobbies: does a lot of 6_____ and is interested in the 7_____\n'
        'On Youth Council, wants to work with young people who are 8_____\n'
        'Will come to talk to the Elections Officer next Monday at 9_____\n'
        'Mobile number: 10_____'
    ),
    'items': [
        (1, 'Currently staying in: _____'),
        (2, 'Postal address: _____ Street'),
        (3, 'Postcode: _____'),
        (4, 'Part-time job as a _____'),
        (5, 'Studying _____ (major subject)'),
        (6, 'Hobby: does a lot of _____'),
        (7, 'Also interested in the _____'),
        (8, 'Wants to work with young people who are _____'),
        (9, 'Will come to Elections Officer next Monday at _____'),
        (10, 'Mobile number: _____'),
    ]
})

reg(11, 2, 2, {
    'type': 'split',
    'groups': [
        {
            'range': [11, 12],
            'type': 'multiple_choice_multi',
            'instructions': 'Section 2. Questions 11-12. Choose TWO letters, A-E. Which TWO changes have been made so far during the refurbishment of the theatre?',
            'choices': [
                {'label': 'A', 'text': 'Some rooms now have a different use'},
                {'label': 'B', 'text': 'A different type of seating has been installed'},
                {'label': 'C', 'text': 'An elevator has been installed'},
                {'label': 'D', 'text': 'The outside of the building has been repainted'},
                {'label': 'E', 'text': 'Extra seats have been added'},
            ],
            'items': [
                {'number': 11, 'prompt': 'Which TWO changes have been made during refurbishment? (first)'},
                {'number': 12, 'prompt': 'Which TWO changes have been made during refurbishment? (second)'},
            ]
        },
        {
            'range': [13, 14],
            'type': 'multiple_choice_multi',
            'instructions': 'Questions 13-14. Choose TWO letters, A-E. Which TWO facilities does the theatre currently offer to the public?',
            'choices': [
                {'label': 'A', 'text': 'rooms for hire'},
                {'label': 'B', 'text': 'backstage tours'},
                {'label': 'C', 'text': 'hire of costumes'},
                {'label': 'D', 'text': 'a bookshop'},
                {'label': 'E', 'text': 'a café'},
            ],
            'items': [
                {'number': 13, 'prompt': 'Which TWO facilities does the theatre currently offer? (first)'},
                {'number': 14, 'prompt': 'Which TWO facilities does the theatre currently offer? (second)'},
            ]
        },
        {
            'range': [15, 16],
            'type': 'multiple_choice_multi',
            'instructions': 'Questions 15-16. Choose TWO letters, A-E. Which TWO workshops does the theatre currently offer?',
            'choices': [
                {'label': 'A', 'text': 'sound'},
                {'label': 'B', 'text': 'acting'},
                {'label': 'C', 'text': 'making puppets'},
                {'label': 'D', 'text': 'make-up'},
                {'label': 'E', 'text': 'lighting'},
            ],
            'items': [
                {'number': 15, 'prompt': 'Which TWO workshops does the theatre currently offer? (first)'},
                {'number': 16, 'prompt': 'Which TWO workshops does the theatre currently offer? (second)'},
            ]
        },
        {
            'range': [17, 20],
            'type': 'map_labeling',
            'instructions': 'Questions 17-20. Label the plan below. Write the correct letter, A-G, next to questions 17-20. Ground floor plan of theatre.',
            'choices': [
                {'label': 'A', 'text': ''}, {'label': 'B', 'text': ''}, {'label': 'C', 'text': ''},
                {'label': 'D', 'text': ''}, {'label': 'E', 'text': ''}, {'label': 'F', 'text': ''},
                {'label': 'G', 'text': ''},
            ],
            'items': [
                {'number': 17, 'prompt': 'box office'},
                {'number': 18, 'prompt': "theatre manager's office"},
                {'number': 19, 'prompt': 'lighting box'},
                {'number': 20, 'prompt': "artistic director's office"},
            ]
        }
    ]
})

reg(11, 2, 3, {
    'type': 'split',
    'groups': [
        {
            'range': [21, 26],
            'type': 'multiple_choice',
            'instructions': 'Section 3. Questions 21-26. Choose the correct letter, A, B or C. Rocky Bay field trip.',
            'items': [
                {'number': 21, 'prompt': 'What do the students agree should be included in their aims?'},
                {'number': 22, 'prompt': 'What equipment did they forget to take on the field trip?'},
                {'number': 23, 'prompt': "In Helen's procedure section, Colin suggests a change in"},
                {'number': 24, 'prompt': 'What do they say about the method they used to measure wave speed?'},
                {'number': 25, 'prompt': 'What mistake did Helen make when first drawing the map?'},
                {'number': 26, 'prompt': 'What do they decide to do next with their map?'},
            ]
        },
        {
            'range': [27, 28],
            'type': 'multiple_choice_multi',
            'instructions': 'Questions 27-28. Choose TWO letters, A-E. Which TWO problems affecting organisms in the splash zone are mentioned?',
            'choices': [
                {'label': 'A', 'text': 'lack of water'},
                {'label': 'B', 'text': 'strong winds'},
                {'label': 'C', 'text': 'lack of food'},
                {'label': 'D', 'text': 'high temperatures'},
                {'label': 'E', 'text': 'large waves'},
            ],
            'items': [
                {'number': 27, 'prompt': 'Which TWO problems affecting organisms in splash zone? (first)'},
                {'number': 28, 'prompt': 'Which TWO problems affecting organisms in splash zone? (second)'},
            ]
        },
        {
            'range': [29, 30],
            'type': 'multiple_choice_multi',
            'instructions': 'Questions 29-30. Choose TWO letters, A-E. Which TWO reasons for possible error will they include in their report?',
            'choices': [
                {'label': 'A', 'text': 'inaccurate records of the habitat of organisms'},
                {'label': 'B', 'text': 'influence on behaviour of organisms by observer'},
                {'label': 'C', 'text': 'incorrect identification of some organisms'},
                {'label': 'D', 'text': 'making generalisations from a small sample'},
                {'label': 'E', 'text': 'missing some organisms when counting'},
            ],
            'items': [
                {'number': 29, 'prompt': 'Which TWO reasons for possible error? (first)'},
                {'number': 30, 'prompt': 'Which TWO reasons for possible error? (second)'},
            ]
        }
    ]
})

reg(11, 2, 4, {
    'type': 'note_completion',
    'instructions': 'Section 4. Questions 31-40. Complete the notes below. Write ONE WORD ONLY for each answer.',
    'context': (
        'DESIGNING A PUBLIC BUILDING: CONCERT HALL\n\n'
        'Introduction\n'
        'The designer of a public building may need to consider the building\'s:\n'
        '• function\n'
        '• physical and 31_____ context\n'
        '• symbolic meaning\n\n'
        'Location and concept of the Concert Hall\n'
        '• On the site of a disused 32_____\n'
        '• Beside a 33_____\n'
        '• The design is based on the concept of a mysterious box\n\n'
        'Building design\n'
        '• Approached by a 34_____ for pedestrians\n'
        '• The building is the shape of a 35_____\n'
        '• One exterior wall acts as a large 36_____\n'
        '• In the auditorium:\n'
        '  - the floor is built on huge pads made of 37_____\n'
        '  - the walls are 38_____\n'
        '  - ceiling panels and 39_____ on walls allow adjustment of acoustics\n\n'
        'Evaluation\n'
        '• Some critics say the 40_____ style of the building is inappropriate'
    ),
    'items': [
        (31, 'Physical and _____ context'),
        (32, 'On site of a disused _____'),
        (33, 'Beside a _____'),
        (34, 'Approached by a _____ for pedestrians'),
        (35, 'Building is shape of a _____'),
        (36, 'Exterior wall acts as a large _____'),
        (37, 'Floor pads made of _____'),
        (38, 'The walls are _____'),
        (39, 'Ceiling panels and _____ allow acoustics adjustment'),
        (40, 'Critics say the _____ style is inappropriate'),
    ]
})


# Cambridge 11, Test 2 — Reading item prompts
reg_r(11, 2, 3, 'Most of one side of the Mary Rose lay undamaged under the sea')
reg_r(11, 2, 17, 'Paragraph D')
reg_r(11, 2, 21, "Diamond believes settlers cut down Rapa Nui's forests, clearing land for 21_____")
reg_r(11, 2, 22, 'When islanders were no longer able to build the 22_____ they needed for fishing')
reg_r(11, 2, 23, "They began using the island's 23_____ as a food source")
reg_r(11, 2, 24, 'Methods of transporting the statues needed a great deal of 24_____')
reg_r(11, 2, 25, 'On what points do Hunt and Lipo disagree with Diamond? (first answer)')
reg_r(11, 2, 26, 'On what points do Hunt and Lipo disagree with Diamond? (second answer)')


# ---------------------------------------------------------------------------
# Cambridge 11, Test 3
# ---------------------------------------------------------------------------

reg(11, 3, 1, {
    'type': 'split',
    'groups': [
        {
            'range': [1, 6],
            'type': 'multiple_choice',
            'instructions': 'Section 1. Questions 1-6. Choose the correct letter, A, B or C. Free activities in the Burnham area.',
            'items': [
                {'number': 1, 'prompt': "The 'Family Welcome' event in the art gallery begins at"},
                {'number': 2, 'prompt': "The film shown in the 'Family Welcome' event is about"},
                {'number': 3, 'prompt': 'When do most of the free concerts take place?'},
                {'number': 4, 'prompt': 'Where will the 4 pm concert of Latin American music take place?'},
                {'number': 5, 'prompt': 'The boat race begins at'},
                {'number': 6, 'prompt': 'One of the boat race teams'},
            ]
        },
        {
            'range': [7, 10],
            'type': 'sentence_completion',
            'instructions': 'Questions 7-10. Complete the sentences below. Write ONE WORD ONLY for each answer. Paxton Nature Reserve.',
            'items': [
                {'number': 7, 'prompt': 'Paxton is a good place for seeing rare _____'},
                {'number': 8, 'prompt': 'This is a particularly good time for seeing certain unusual _____'},
                {'number': 9, 'prompt': 'Visitors will be able to learn about _____ and then collect some'},
                {'number': 10, 'prompt': 'Part of the _____ has been made suitable for swimming'},
            ]
        }
    ]
})

reg(11, 3, 2, {
    'type': 'split',
    'groups': [
        {
            'range': [11, 15],
            'type': 'multiple_choice',
            'instructions': 'Section 2. Questions 11-15. Choose the correct letter, A, B or C. Changes in Barford over the last 50 years.',
            'items': [
                {'number': 11, 'prompt': "In Shona's opinion, why do fewer people use buses in Barford these days?"},
                {'number': 12, 'prompt': 'What change in the road network is known to have benefited the town most?'},
                {'number': 13, 'prompt': 'What is the problem affecting shopping in the town centre?'},
                {'number': 14, 'prompt': 'What does Shona say about medical facilities in Barford?'},
                {'number': 15, 'prompt': 'The largest number of people are employed in'},
            ]
        },
        {
            'range': [16, 20],
            'type': 'matching_information',
            'instructions': 'Questions 16-20. What is planned for each of the following facilities? Choose FIVE answers from the box and write the correct letter, A-G, next to questions 16-20.',
            'choices': [
                {'label': 'A', 'text': 'It will move to a new location'},
                {'label': 'B', 'text': 'It will have its opening hours extended'},
                {'label': 'C', 'text': 'It will be refurbished'},
                {'label': 'D', 'text': 'It will be used for a different purpose'},
                {'label': 'E', 'text': 'It will have its opening hours reduced'},
                {'label': 'F', 'text': 'It will have new management'},
                {'label': 'G', 'text': 'It will be expanded'},
            ],
            'items': [
                {'number': 16, 'prompt': 'railway station car park'},
                {'number': 17, 'prompt': 'cinema'},
                {'number': 18, 'prompt': 'indoor market'},
                {'number': 19, 'prompt': 'library'},
                {'number': 20, 'prompt': 'nature reserve'},
            ]
        }
    ]
})

reg(11, 3, 3, {
    'type': 'split',
    'groups': [
        {
            'range': [21, 26],
            'type': 'note_completion',
            'instructions': 'Section 3. Questions 21-26. Complete the table below. Write ONE WORD ONLY for each answer.',
            'context': (
                'Creative writing project — illustrations\n\n'
                'Subject of drawing | Change to be made\n'
                'A 21_____ surrounded by trees | Add Malcolm and a 22_____ noticing him\n'
                'People who are 23_____ outside the forest | Add Malcolm sitting on a tree trunk\n'
                '24_____ | Add Malcolm sitting on a tree trunk\n'
                'Ice-skaters on 25_____ covered with ice | Add a 26_____ on each person'
            ),
            'items': [
                (21, 'A _____ surrounded by trees'),
                (22, 'Add Malcolm and a _____ noticing him'),
                (23, 'People who are _____ outside the forest'),
                (24, 'Add a person who is _____'),
                (25, 'Ice-skaters on _____ covered with ice'),
                (26, 'Add a _____ on each person'),
            ]
        },
        {
            'range': [27, 30],
            'type': 'matching_information',
            'instructions': 'Questions 27-30. Who is going to write each of the following parts of the report? Write the correct letter, A-D, next to questions 27-30.',
            'choices': [
                {'label': 'A', 'text': 'Helen only'},
                {'label': 'B', 'text': 'Jeremy only'},
                {'label': 'C', 'text': 'both Helen and Jeremy'},
                {'label': 'D', 'text': 'neither Helen nor Jeremy'},
            ],
            'items': [
                {'number': 27, 'prompt': 'how they planned the project'},
                {'number': 28, 'prompt': 'how they had ideas for their stories'},
                {'number': 29, 'prompt': 'an interpretation of their stories'},
                {'number': 30, 'prompt': 'comments on the illustrations'},
            ]
        }
    ]
})

reg(11, 3, 4, {
    'type': 'note_completion',
    'instructions': 'Section 4. Questions 31-40. Complete the notes below. Write ONE WORD ONLY for each answer.',
    'context': (
        'Ethnography: research which explores human cultures\n\n'
        'It can be used in business:\n'
        '• to investigate customer needs and 31_____\n'
        '• to help companies develop new designs\n\n'
        'Examples of ethnographic research\n\n'
        'Kitchen equipment\n'
        '• Researchers found cooks could not easily see the 32_____ in measuring cups\n\n'
        'Cell phones\n'
        '• In Uganda, customers paid to use cell phones of entrepreneurs\n'
        '• These customers wanted to check the 33_____ use\n\n'
        'Computer companies\n'
        '• Need to develop 34_____ to improve communication between staff\n\n'
        'Hospitals\n'
        '• Nurses needed to access information about 35_____ in different parts of the hospital\n\n'
        'Airlines\n'
        '• Respondents recorded information about their 36_____ while travelling\n\n'
        'Principles of ethnographic research\n'
        '• Researcher does not start with a hypothesis\n'
        '• Participants selected by criteria such as age, 37_____ or product used\n'
        '• Participants must feel 38_____ about taking part\n'
        '• There is usually direct 39_____ of the participants\n'
        '• Lot of time needed for the 40_____ of data'
    ),
    'items': [
        (31, 'Investigate customer needs and _____'),
        (32, 'Could not easily see the _____ in measuring cups'),
        (33, 'Customers wanted to check the _____ use'),
        (34, 'Need to develop _____ to improve communication'),
        (35, 'Nurses needed information about _____ in hospital'),
        (36, 'Recorded information about their _____ while travelling'),
        (37, 'Selected by criteria such as age, _____'),
        (38, 'Participants must feel _____ about taking part'),
        (39, 'Usually direct _____ of participants'),
        (40, 'Time needed for the _____ of data'),
    ]
})


# ---------------------------------------------------------------------------
# Cambridge 12, Test 4
# ---------------------------------------------------------------------------

reg(12, 4, 1, {
    'type': 'note_completion',
    'instructions': 'Section 1. Questions 1-10. Complete the notes below. Write ONE WORD AND/OR A NUMBER for each answer.',
    'context': (
        'Cycle Tour Leader: Applicant Enquiry\n\n'
        'Example\nName: Margaret\n\n'
        'About the applicant:\n'
        '• Currently has a 1_____ job\n'
        '• Will soon start work as a 2_____\n'
        '• Has led cycle trips in 3_____\n'
        '• Currently doing voluntary work with members of a 4_____ club\n'
        '• Available for five months from: 5_____\n'
        '• Interested in tour route that includes local 6_____ making\n\n'
        'Contact details:\n'
        '• Address: 7_____ Road\n'
        '• Postcode: 8_____\n\n'
        'Interview:\n'
        '• Interview at 2.30 pm on 9_____\n'
        '• Will plan a short 10_____'
    ),
    'items': [
        (1, 'Currently has a _____ job'),
        (2, 'Will soon start work as a _____'),
        (3, 'Has led cycle trips in _____'),
        (4, 'Voluntary work with members of a _____ club'),
        (5, 'Available for five months from: _____'),
        (6, 'Interested in _____ making on route'),
        (7, 'Address: _____ Road'),
        (8, 'Postcode: _____'),
        (9, 'Interview at 2.30 pm on _____'),
        (10, 'Will plan a short _____'),
    ]
})

reg(12, 4, 2, {
    'type': 'split',
    'groups': [
        {
            'range': [11, 14],
            'type': 'multiple_choice',
            'instructions': 'Section 2. Questions 11-14. Choose the correct letter, A, B or C. Visiting the Sheepmarket area.',
            'items': [
                {'number': 11, 'prompt': 'Which is the most rapidly-growing group of residents in the Sheepmarket area?'},
                {'number': 12, 'prompt': 'The speaker recommends the side streets in the Sheepmarket for their'},
                {'number': 13, 'prompt': 'Clothes sold in the area'},
                {'number': 14, 'prompt': 'Car parking is free in some car parks if you'},
            ]
        },
        {
            'range': [15, 20],
            'type': 'map_labeling',
            'instructions': 'Questions 15-20. Label the map below. Write the correct letter, A-I, next to questions 15-20. Art and History in the Sheepmarket.',
            'choices': [
                {'label': 'A', 'text': ''}, {'label': 'B', 'text': ''}, {'label': 'C', 'text': ''},
                {'label': 'D', 'text': ''}, {'label': 'E', 'text': ''}, {'label': 'F', 'text': ''},
                {'label': 'G', 'text': ''}, {'label': 'H', 'text': ''}, {'label': 'I', 'text': ''},
            ],
            'items': [
                {'number': 15, 'prompt': 'The Reynolds House'},
                {'number': 16, 'prompt': 'The Thumb'},
                {'number': 17, 'prompt': 'The Museum'},
                {'number': 18, 'prompt': 'The Contemporary Art Gallery'},
                {'number': 19, 'prompt': 'The Warner Gallery'},
                {'number': 20, 'prompt': 'Nucleus'},
            ]
        }
    ]
})

reg(12, 4, 3, {
    'type': 'split',
    'groups': [
        {
            'range': [21, 24],
            'type': 'note_completion',
            'instructions': 'Section 3. Questions 21-24. Complete the table below. Write ONE WORD ONLY for each answer. Presentation on film adaptations of Shakespeare\'s plays.',
            'context': (
                'Stages of presentation | Work still to be done\n'
                'Introduce Giannetti\'s book: a system of 21_____ | No further work needed\n'
                'Ask class to suggest the 22_____ examples of adaptations | Prepare some 23_____\n'
                'Present Rachel Malchow\'s ideas | No further work needed\n'
                'Discuss relationship between adaptations and 24_____ issues at time of making the film | -'
            ),
            'items': [
                (21, "Introduce Giannetti's book: a system of _____"),
                (22, 'Ask class to suggest the _____ examples of adaptations'),
                (23, 'Prepare some _____'),
                (24, 'Discuss relationship between adaptations and _____ issues'),
            ]
        },
        {
            'range': [25, 30],
            'type': 'matching_information',
            'instructions': 'Questions 25-30. What do the speakers say about each of the following films? Choose SIX answers from the box and write the correct letter, A-G, next to questions 25-30.',
            'choices': [
                {'label': 'A', 'text': 'clearly shows the historical period'},
                {'label': 'B', 'text': 'contains only parts of the play'},
                {'label': 'C', 'text': 'is too similar to another kind of film'},
                {'label': 'D', 'text': 'turned out to be unpopular with audiences'},
                {'label': 'E', 'text': 'presents the play in a different period from the original'},
                {'label': 'F', 'text': 'is faithful to the original but set in a different country'},
                {'label': 'G', 'text': 'uses an experimental approach to the original text'},
            ],
            'items': [
                {'number': 25, 'prompt': 'Ran'},
                {'number': 26, 'prompt': 'Much Ado About Nothing'},
                {'number': 27, 'prompt': 'Romeo & Juliet'},
                {'number': 28, 'prompt': 'Hamlet'},
                {'number': 29, 'prompt': "Prospero's Books"},
                {'number': 30, 'prompt': 'Looking for Richard'},
            ]
        }
    ]
})

reg(12, 4, 4, {
    'type': 'note_completion',
    'instructions': 'Section 4. Questions 31-40. Complete the notes below. Write ONE WORD ONLY for each answer.',
    'context': (
        'Noise in Cities\n\n'
        'Past research: focused on noise level (measured in decibels) and people\'s responses\n\n'
        'Noise \'maps\':\n'
        '• show that highest noise levels are usually on roads\n'
        '• do not show other sources of noise, e.g. when windows are open or people\'s neighbours are in their 31_____\n'
        '• ignore variations in people\'s perceptions of noise\n'
        '• have made people realise that noise is a 32_____ issue that must be dealt with\n\n'
        'Problems caused by noise:\n'
        '• sleep disturbance\n'
        '• increase in amount of stress\n'
        '• effect on the 33_____ of schoolchildren\n\n'
        'Different types of noise:\n'
        '• Some noises can be considered pleasant, e.g. the sound of a 34_____ in a town\n'
        '• To investigate, researchers may use methods from 35_____ sciences, e.g. questionnaires\n\n'
        'What people want:\n'
        '• Plenty of activity in urban environments which allow people to relax\n'
        '• want 36_____ areas with interesting sound\n\n'
        'Understanding sound as an art form:\n'
        'We need to know:\n'
        '• how sound relates to 37_____ and background\n'
        '• what can be learnt from psychology about 38_____ and sound\n'
        '• whether physics can help us understand the 39_____ of sound\n\n'
        'Virtual reality programs:\n'
        '• advantage: can predict the effect of buildings\n'
        '• current disadvantage: they are 40_____'
    ),
    'items': [
        (31, "Neighbours are in their _____"),
        (32, 'Noise is a _____ issue that must be dealt with'),
        (33, 'Effect on the _____ of schoolchildren'),
        (34, 'Pleasant sound, e.g. the sound of a _____ in a town'),
        (35, 'Methods from _____ sciences, e.g. questionnaires'),
        (36, 'People want _____ areas'),
        (37, 'How sound relates to _____ and background'),
        (38, 'What can be learnt from psychology about _____'),
        (39, 'Help us understand the _____ of sound'),
        (40, 'VR programs are currently _____'),
    ]
})


# Cambridge 11, Test 3 — Reading item prompts
reg_r(11, 3, 3, 'Only 3_____ were allowed to produce silk')
reg_r(11, 3, 4, 'Only 4_____ were allowed to wear silk')
reg_r(11, 3, 5, 'Silk was used as a form of 5_____ (e.g. farmers paid taxes in silk)')
reg_r(11, 3, 6, 'Evidence found of 6_____ made from silk around 168 AD')
reg_r(11, 3, 7, 'Merchants brought back 7_____ and precious metals from the West')
reg_r(11, 3, 8, '550 AD: 8_____ hid silkworm eggs in canes and took them to Constantinople')
reg_r(11, 3, 9, '20th century: 9_____ and other manmade fibres caused decline in silk production')
reg_r(11, 3, 11, 'Most tradesmen only went along certain sections of the Silk Road')
reg_r(11, 3, 23, 'Pronghorns rely on their eyesight and 23_____ to avoid predators')
reg_r(11, 3, 24, "One population's winter home is on the 24_____")
reg_r(11, 3, 25, 'Their migration route between the two areas contains three 25_____')
reg_r(11, 3, 26, 'The pronghorn route lies in a narrow 26_____ of land')


# ---------------------------------------------------------------------------
# Cambridge 3 — listening specs + reading item overrides
# ---------------------------------------------------------------------------

# ---------- Cambridge 3, Test 1 ----------
reg(3, 1, 1, {
    'type': 'note_completion',
    'instructions': 'Section 1. Questions 1-10. Complete the notes below. Write NO MORE THAN THREE WORDS AND/OR A NUMBER for each answer.',
    'context': (
        'ACCOMMODATION DETAILS\n\n'
        'Location: Hills Road area, in the 1_____ of the city\n'
        'Monthly cost range: £2_____\n'
        'Special feature: 3_____\n\n'
        'Flat details:\n'
        'Monthly rent: £4_____\n'
        'Not included in rent: 5_____ and 6_____\n'
        'Best time to view: 7_____\n'
        'References needed from: 8_____\n'
        'Notice period: 9_____\n'
        'Deposit: 10_____'
    ),
    'items': [
        (1, 'Location: in the _____ of the city'),
        (2, 'Monthly cost range: £_____'),
        (3, 'Special feature: _____'),
        (4, 'Monthly rent: £_____'),
        (5, 'Not included in rent (1st): _____'),
        (6, 'Not included in rent (2nd): _____'),
        (7, 'Best time to view: _____'),
        (8, 'References needed from: _____'),
        (9, 'Notice period: _____'),
        (10, 'Deposit: _____'),
    ]
})

reg(3, 1, 2, {
    'type': 'split',
    'groups': [
        {
            'range': [11, 17],
            'type': 'note_completion',
            'instructions': 'Section 2. Questions 11-20. Questions 11-12: Write NO MORE THAN THREE WORDS for each answer. Questions 13-17: Complete the table. Write NO MORE THAN THREE WORDS OR A NUMBER.',
            'context': (
                'Questions 11-12\n'
                '11 Who is Mrs Sutton worried about?\n'
                '12 What is the name for a group of family doctors working in the same building together?\n\n'
                'Health Centre Comparison Table\n'
                'Dean End: 13_____ doctors. Appointment system 15_____ than South Hay. Dr Jones good with 16_____ patients.\n'
                'South Hay: 14_____ doctors. Building less modern. Dr Williams helps people with 17_____.'
            ),
            'items': [
                {'number': 11, 'prompt': 'Who is Mrs Sutton worried about?'},
                {'number': 12, 'prompt': 'What is the name for a group of family doctors working in the same building together?'},
                {'number': 13, 'prompt': 'Dean End Health Centre: number of doctors'},
                {'number': 14, 'prompt': 'South Hay Health Centre: number of doctors'},
                {'number': 15, 'prompt': 'Dean End: appointment system is _____ than South Hay'},
                {'number': 16, 'prompt': 'Dr Jones is good with _____ patients'},
                {'number': 17, 'prompt': 'Dr Williams helps people with _____'},
            ]
        },
        {
            'range': [18, 18],
            'type': 'note_completion',
            'instructions': 'Question 18. Write NO MORE THAN TWO WORDS OR A NUMBER.',
            'items': [
                {'number': 18, 'prompt': "Doctors start seeing patients from _____ o'clock"},
            ]
        },
        {
            'range': [19, 19],
            'type': 'multiple_choice_multi',
            'instructions': 'Question 19. Choose TWO letters A-E. Which TWO groups of patients receive free medication?',
            'choices': [
                {'label': 'A', 'text': 'people over 17 years old'},
                {'label': 'B', 'text': 'unemployed people'},
                {'label': 'C', 'text': 'non-UK residents'},
                {'label': 'D', 'text': 'people over 60 years old'},
                {'label': 'E', 'text': 'pregnant women'},
            ],
            'items': [
                {'number': 19, 'prompt': 'Which TWO groups of patients receive free medication?'},
            ]
        },
        {
            'range': [20, 20],
            'type': 'note_completion',
            'instructions': 'Question 20. Write NO MORE THAN TWO WORDS OR A NUMBER.',
            'items': [
                {'number': 20, 'prompt': 'Charge for one item of medication: about £_____'},
            ]
        },
    ]
})

reg(3, 1, 3, {
    'type': 'note_completion',
    'instructions': 'Section 3. Questions 21-30. Complete the notes below. Write NUMBERS AND/OR NO MORE THAN THREE WORDS for each answer.',
    'context': (
        "Student's Experience Working in Africa\n\n"
        'Subject studied at university: 21_____\n'
        'Area worked in: 22_____\n'
        'Years of service: 23_____\n'
        'Organisation: 24_____\n'
        'Type of community: 25_____\n'
        'Subject taught: 26_____\n'
        'Class level: Form 27_____\n'
        'Personal difficulty: felt 28_____\n'
        "What students liked most: their 29_____\n"
        'Value of experience: 30_____'
    ),
    'items': [
        (21, 'Subject studied at university: _____'),
        (22, 'Area worked in: _____'),
        (23, 'Years of service: _____'),
        (24, 'Organisation name: _____'),
        (25, 'Type of community: _____'),
        (26, 'Subject taught: _____'),
        (27, 'Class level: Form _____'),
        (28, 'Personal difficulty: felt _____'),
        (29, "What students liked most: their _____"),
        (30, 'Value of experience: _____'),
    ]
})


# ---------- Cambridge 3, Test 2 ----------
reg(3, 2, 1, {
    'type': 'split',
    'groups': [
        {
            'range': [1, 5],
            'type': 'note_completion',
            'instructions': 'Section 1. Questions 1-10. Questions 1-5. Complete the table. Write NO MORE THAN THREE WORDS OR A NUMBER for each answer. Programme of Activities for First Day.',
            'context': (
                'Time | Place | Event\n'
                'Example: 10.00 | [Main Hall] | Meet the Principal and staff\n'
                '10.15 | 1_____ | Talk by 2_____\n'
                '10.45 | | Talk by 3_____\n'
                '4_____ | Classroom 5 | 5_____ test'
            ),
            'items': [
                {'number': 1, 'prompt': 'Place for 10.00 event (Meet the Principal): _____'},
                {'number': 2, 'prompt': 'Person giving talk at 10.15: _____'},
                {'number': 3, 'prompt': 'Person giving talk at 10.45: _____'},
                {'number': 4, 'prompt': 'Time of Classroom 5 event: _____'},
                {'number': 5, 'prompt': 'Type of test in Classroom 5: _____ test'},
            ]
        },
        {
            'range': [6, 10],
            'type': 'map_labeling',
            'instructions': 'Questions 6-10. Label the rooms on the map. Choose from the box below.',
            'choices': [
                {'label': 'CL', 'text': 'Computer Laboratory'},
                {'label': 'DO', 'text': "Director's Office"},
                {'label': 'L', 'text': 'Library'},
                {'label': 'MH', 'text': 'Main Hall'},
                {'label': 'S', 'text': 'Storeroom'},
                {'label': 'SAR', 'text': 'Self Access Room'},
                {'label': 'SCR', 'text': 'Student Common Room'},
                {'label': 'SR', 'text': 'Staff Room'},
            ],
            'items': [
                {'number': 6, 'prompt': 'Room 6 on school map'},
                {'number': 7, 'prompt': 'Room 7 on school map'},
                {'number': 8, 'prompt': 'Room 8 on school map'},
                {'number': 9, 'prompt': 'Room 9 on school map'},
                {'number': 10, 'prompt': 'Room 10 on school map'},
            ]
        },
    ]
})

reg(3, 2, 2, {
    'type': 'split',
    'groups': [
        {
            'range': [11, 15],
            'type': 'note_completion',
            'instructions': 'Section 2. Questions 11-20. Questions 11-15. Complete the table. Write NO MORE THAN THREE WORDS for each answer. Types of help available to students.',
            'context': (
                'TYPE OF HELP | EXAMPLES\n'
                'FINANCIAL: grants, 11_____, childcare\n'
                '12_____: nurseries, 13_____, using the library, individual interests\n'
                '14_____: 15_____'
            ),
            'items': [
                {'number': 11, 'prompt': 'Financial help (in addition to grants and childcare): _____'},
                {'number': 12, 'prompt': 'Second type of help (includes nurseries): _____'},
                {'number': 13, 'prompt': 'Academic help with _____ (deadline type)'},
                {'number': 14, 'prompt': 'Third type of help: _____'},
                {'number': 15, 'prompt': 'Example of third type of help: _____'},
            ]
        },
        {
            'range': [16, 20],
            'type': 'note_completion',
            'instructions': 'Questions 16-20. Complete the notes. Write NUMBERS OR NO MORE THAN THREE WORDS for each answer.',
            'context': (
                'Student Welfare Service\n\n'
                'Contact person: Ms 16_____\n'
                'Phone number: 17_____\n'
                'Office hours: 18_____\n'
                'Access: by 19_____\n'
                'If full: put on 20_____'
            ),
            'items': [
                {'number': 16, 'prompt': 'Contact person surname: _____'},
                {'number': 17, 'prompt': 'Phone number: _____'},
                {'number': 18, 'prompt': 'Office hours: _____'},
                {'number': 19, 'prompt': 'Access: by _____'},
                {'number': 20, 'prompt': 'If no appointment available: put on _____'},
            ]
        },
    ]
})

reg(3, 2, 3, {
    'type': 'split',
    'groups': [
        {
            'range': [21, 24],
            'type': 'multiple_choice',
            'instructions': 'Section 3. Questions 21-30. Questions 21-24. Choose the correct letters A-C.',
            'items': [
                {'number': 21, 'prompt': 'At the start of the tutorial, the tutor emphasises the importance of'},
                {'number': 22, 'prompt': "An example of a person who doesn't 'fit in' is someone who"},
                {'number': 23, 'prompt': 'An important part of teamwork is having trust in your'},
                {'number': 24, 'prompt': 'The tutor says that finding out personal information is'},
            ]
        },
        {
            'range': [25, 29],
            'type': 'note_completion',
            'instructions': 'Questions 25-29. Complete the notes. Write NO MORE THAN THREE WORDS for each answer.',
            'context': (
                'History of Personality Questionnaires\n\n'
                'Current use: 25_____\n'
                'First used by the: 26_____\n'
                'Early application: the 27_____\n'
                'Now used in _____ of companies: 28_____\n'
                'Developed by: 29_____'
            ),
            'items': [
                {'number': 25, 'prompt': 'Current use of personality questionnaires: _____'},
                {'number': 26, 'prompt': 'First used by the _____'},
                {'number': 27, 'prompt': 'Early application: the _____'},
                {'number': 28, 'prompt': 'Now used in _____ of companies'},
                {'number': 29, 'prompt': 'Questionnaires developed by: _____'},
            ]
        },
        {
            'range': [30, 30],
            'type': 'multiple_choice',
            'instructions': 'Question 30. Choose the correct letter A-C.',
            'items': [
                {'number': 30, 'prompt': 'What is the tutor trying to do in the tutorial?'},
            ]
        },
    ]
})

reg(3, 2, 4, {
    'type': 'split',
    'groups': [
        {
            'range': [31, 32],
            'type': 'note_completion',
            'instructions': 'Section 4. Questions 31-40. Questions 31-32. Complete the notes. Write NO MORE THAN THREE WORDS AND/OR A NUMBER for each answer.',
            'items': [
                {'number': 31, 'prompt': 'Type of education explored (primary/secondary/etc.): _____'},
                {'number': 32, 'prompt': 'Age group studied: _____ year olds'},
            ]
        },
        {
            'range': [33, 34],
            'type': 'diagram_labeling',
            'instructions': 'Questions 33-34. Label the diagrams. Write NO MORE THAN THREE WORDS for each answer. Introduction to Hat-Making.',
            'items': [
                {'number': 33, 'prompt': 'Cut into centre and _____ the cut'},
                {'number': 34, 'prompt': 'Stick flaps to _____ of circle'},
            ]
        },
        {
            'range': [35, 37],
            'type': 'note_completion',
            'instructions': 'Questions 35-37. Complete the notes. Write NO MORE THAN THREE WORDS for each answer.',
            'items': [
                {'number': 35, 'prompt': 'Design first created: _____'},
                {'number': 36, 'prompt': 'Design in _____ form'},
                {'number': 37, 'prompt': 'Colours used: _____'},
            ]
        },
        {
            'range': [38, 40],
            'type': 'matching_information',
            'instructions': 'Questions 38-40. Indicate who made each hat below. Write the appropriate letter A-E.',
            'choices': [
                {'label': 'A', 'text': 'Person A'},
                {'label': 'B', 'text': 'Person B'},
                {'label': 'C', 'text': 'Person C'},
                {'label': 'D', 'text': 'Person D'},
                {'label': 'E', 'text': 'Person E'},
            ],
            'items': [
                {'number': 38, 'prompt': 'Theresa'},
                {'number': 39, 'prompt': 'Muriel'},
                {'number': 40, 'prompt': 'Fabrice'},
            ]
        },
    ]
})

# c3t2 reading item overrides
reg_r(3, 2, 1, 'Bush flies are easier to control than buffalo flies.')
reg_r(3, 2, 2, 'Four thousand species of dung beetle were initially brought to Australia by the CSIRO.')
reg_r(3, 2, 3, 'Dung beetles were brought to Australia by the CSIRO over a fourteen-year period.')
reg_r(3, 2, 4, 'At least twenty-six of the introduced species have become established in Australia.')
reg_r(3, 2, 5, 'The dung beetles cause an immediate improvement to the quality of a cow pasture.')
reg_r(3, 2, 6, 'South African species tunnel: _____ (label the tunnel type)')
reg_r(3, 2, 7, 'French species tunnel: _____ (label the tunnel type)')
reg_r(3, 2, 8, 'Spanish species tunnel: _____ (label the tunnel type)')
reg_r(3, 2, 9, 'Spanish species — preferred climate: _____')
reg_r(3, 2, 10, 'Spanish species — start of active period: _____')
reg_r(3, 2, 11, 'Spanish species — number of generations per year: _____')
reg_r(3, 2, 12, 'South African ball roller — preferred climate: _____')
reg_r(3, 2, 13, 'South African ball roller — complementary species: _____')
reg_r(3, 2, 14, 'Section A')
reg_r(3, 2, 15, 'Section B')
reg_r(3, 2, 16, 'Section C')
reg_r(3, 2, 17, 'Section D')
reg_r(3, 2, 18, 'Section F')
reg_r(3, 2, 19, 'Agricultural practice that leads to deforestation')
reg_r(3, 2, 20, 'Agricultural practice that leads to degraded water supply')
reg_r(3, 2, 21, 'Environmental damage caused by more intensive farming')
reg_r(3, 2, 22, 'Environmental damage caused by expansion of monoculture')
reg_r(3, 2, 28, 'From the list below choose the most suitable title for Reading Passage 2.')
reg_r(3, 2, 29, 'It would be a good idea to specify the role definitions of soldiers more clearly.')
reg_r(3, 2, 30, 'Accountants may be similar to one another because they have the same type of job.')
reg_r(3, 2, 31, 'It is probably a good idea to keep dress as a role sign even nowadays.')
reg_r(3, 2, 32, 'The decline in emphasis on marriage rituals should be reversed.')
reg_r(3, 2, 33, 'Today furniture operates as a role sign in the same way as dress has always done.')
reg_r(3, 2, 34, 'It is a good idea to remove role ambiguity.')
reg_r(3, 2, 35, 'Job descriptions eliminate role ambiguity for managers.')
reg_r(3, 2, 36, 'A new headmaster who enlarges his office and puts in expensive carpeting is using the office as a _____')
reg_r(3, 2, 37, 'The graduation ceremony in many universities is an important _____')
reg_r(3, 2, 38, 'The wig which judges wear in UK courts is a _____')
reg_r(3, 2, 39, "The parents of students in a school are part of the headmaster's _____")
reg_r(3, 2, 40, 'This text is taken from')


# ---------- Cambridge 3, Test 3 ----------
reg(3, 3, 1, {
    'type': 'note_completion',
    'instructions': 'Section 1. Questions 1-10. Complete the notes below. Write NO MORE THAN THREE WORDS AND/OR A NUMBER for each answer.',
    'context': (
        'RESTAURANT BOOKING FOR OFFICE PARTY\n\n'
        'Restaurant options:\n'
        '  • 1_____\n'
        '  • 2_____\n'
        '  • 3_____\n\n'
        'Chosen restaurant phone number: 4_____\n'
        'Special requirement: 5_____\n'
        'Special dish suggested: 6_____\n'
        'Deposit required: £7_____\n'
        'Task before event: 8_____\n'
        'Date of event: 9_____\n'
        'Where to advertise event: 10_____'
    ),
    'items': [
        (1, 'Restaurant option 1 (name): _____'),
        (2, 'Restaurant option 2 (name): _____'),
        (3, 'Restaurant option 3 (name): _____'),
        (4, 'Chosen restaurant phone: _____'),
        (5, 'Special requirement: _____'),
        (6, 'Special dish suggested: _____'),
        (7, 'Deposit: £_____'),
        (8, 'Task to complete before event: _____'),
        (9, 'Date of event: _____'),
        (10, 'Where event advertised: _____'),
    ]
})

reg(3, 3, 2, {
    'type': 'split',
    'groups': [
        {
            'range': [11, 16],
            'type': 'note_completion',
            'instructions': 'Section 2. Questions 11-20. Questions 11-16. Complete the table. Write NO MORE THAN THREE WORDS OR A NUMBER for each answer. Sports Centre membership information.',
            'context': (
                'MEMBERSHIP OF SPORTS CENTRE\n'
                'Cost: 11 £_____ per 12 _____\n'
                'Where to enrol: 13 _____\n'
                'Bring: Union card, Photo, Fee\n\n'
                'Always bring sports 14_____ when you come to 15_____ or use facilities.\n'
                'Opening hours: 9am-10pm on 16_____; 10am-6pm on Saturdays.'
            ),
            'items': [
                {'number': 11, 'prompt': 'Cost per session/period: £_____'},
                {'number': 12, 'prompt': 'Cost period (per _____): _____'},
                {'number': 13, 'prompt': 'Where to enrol: _____'},
                {'number': 14, 'prompt': 'Always bring your sports _____'},
                {'number': 15, 'prompt': "When you come to _____ (book/reserve)"},
                {'number': 16, 'prompt': 'Full hours (9am-10pm) on: _____'},
            ]
        },
        {
            'range': [17, 20],
            'type': 'map_labeling',
            'instructions': 'Questions 17-20. Label the buildings on the map of the Sports Complex. Choose from the box.',
            'choices': [
                {'label': 'Arts Studio', 'text': 'Arts Studio'},
                {'label': 'Football Pitch', 'text': 'Football Pitch'},
                {'label': 'Tennis Courts', 'text': 'Tennis Courts'},
                {'label': 'Dance Studio', 'text': 'Dance Studio'},
                {'label': 'Fitness Room', 'text': 'Fitness Room'},
                {'label': 'Reception', 'text': 'Reception'},
                {'label': 'Squash Courts', 'text': 'Squash Courts'},
            ],
            'items': [
                {'number': 17, 'prompt': 'Building 17 on sports complex map'},
                {'number': 18, 'prompt': 'Building 18 on sports complex map'},
                {'number': 19, 'prompt': 'Building 19 on sports complex map'},
                {'number': 20, 'prompt': 'Building 20 on sports complex map'},
            ]
        },
    ]
})

reg(3, 3, 3, {
    'type': 'note_completion',
    'instructions': 'Section 3. Questions 21-30. Complete the form below. Write NO MORE THAN THREE WORDS AND/OR NUMBER for each answer.',
    'context': (
        'TOY EVALUATION FORM\n\n'
        'Designer / Contact: 21_____\n'
        'Target age group: 22_____ years old\n'
        'Product name: 23_____\n'
        'Dimensions (cm): 24_____\n'
        'Advantages:\n'
        '  • 25_____\n'
        '  • 26_____\n'
        '  • 27_____\n'
        'Main problem: 28_____\n'
        'Material: 29_____\n'
        'Available from: 30_____'
    ),
    'items': [
        (21, 'Designer / Contact name: _____'),
        (22, 'Target age group: _____ years old'),
        (23, 'Product name: _____'),
        (24, 'Dimensions (cm): _____'),
        (25, 'Advantage (1): _____'),
        (26, 'Advantage (2): _____'),
        (27, 'Advantage (3): _____'),
        (28, 'Main problem: _____'),
        (29, 'Material: _____'),
        (30, 'Available from: _____'),
    ]
})

reg(3, 3, 4, {
    'type': 'split',
    'groups': [
        {
            'range': [31, 33],
            'type': 'note_completion',
            'instructions': 'Section 4. Questions 31-40. Questions 31-33. Complete the table. Write NO MORE THAN TWO WORDS for each answer. "New" meat comparisons.',
            'context': (
                '"NEW" MEAT | CAN BE COMPARED TO | PROBLEM\n'
                'Kangaroo | 31_____ | 32_____\n'
                'Crocodile | Chicken | Fatty\n'
                'Ostrich | 33_____ | —'
            ),
            'items': [
                {'number': 31, 'prompt': 'Kangaroo compared to: _____'},
                {'number': 32, 'prompt': 'Kangaroo problem: _____'},
                {'number': 33, 'prompt': 'Ostrich compared to: _____'},
            ]
        },
        {
            'range': [34, 36],
            'type': 'note_completion',
            'instructions': 'Questions 34-36. Complete the table. Write NO MORE THAN THREE WORDS for each answer. Ostrich products and uses.',
            'context': (
                'OSTRICH PRODUCT | USE\n'
                'Ostrich feathers | tribal ceremonial dress; 34_____; decorated hats\n'
                'Ostrich hide | 35_____\n'
                'Ostrich 36_____ | biltong'
            ),
            'items': [
                {'number': 34, 'prompt': 'Ostrich feathers use (in addition to ceremonial dress and decorated hats): _____'},
                {'number': 35, 'prompt': 'Ostrich hide use: _____'},
                {'number': 36, 'prompt': 'Ostrich _____ (product used as biltong)'},
            ]
        },
        {
            'range': [37, 40],
            'type': 'multiple_choice',
            'instructions': 'Questions 37-40. Choose the correct letters A-C.',
            'items': [
                {'number': 37, 'prompt': 'Ostrich meat'},
                {'number': 38, 'prompt': 'One problem with ostrich farming in Britain is'},
                {'number': 39, 'prompt': 'Ostrich chicks reared on farms'},
                {'number': 40, 'prompt': 'The speaker suggests ostrich farms are profitable because'},
            ]
        },
    ]
})

# c3t3 reading item overrides
reg_r(3, 3, 1, 'The twentieth-century collections come mainly from mainstream societies such as the US and Europe.')
reg_r(3, 3, 2, 'The Department of Ethnography focuses mainly on modern societies.')
reg_r(3, 3, 3, 'The Department concentrates on collecting single unrelated objects of great value.')
reg_r(3, 3, 4, 'The textile collection of the Department of Ethnography is the largest in the world.')
reg_r(3, 3, 5, 'Traditional societies are highly inventive in terms of technology.')
reg_r(3, 3, 6, 'Many small-scale societies have survived and adapted in spite of predictions to the contrary.')
reg_r(3, 3, 7, 'Bolivian textiles')
reg_r(3, 3, 8, 'Indian coracles')
reg_r(3, 3, 9, 'airport art')
reg_r(3, 3, 10, 'Arctic kayaks')
reg_r(3, 3, 11, 'necessities of life of an Arabian farmer')
reg_r(3, 3, 12, 'tents from the Middle East')
reg_r(3, 3, 13, 'Section A')
reg_r(3, 3, 14, 'Section B')
reg_r(3, 3, 15, 'Section D')
reg_r(3, 3, 16, 'The reason for the simplicity of the Indian way of life is that Amazonia has always been unable to support a more complex society.')
reg_r(3, 3, 17, 'There is a crucial popular misconception about the human history of Amazonia.')
reg_r(3, 3, 18, 'There are lessons to be learned from similar ecosystems in other parts of the world.')
reg_r(3, 3, 19, 'Most ecologists were aware that the areas of Amazonia they were working in had been shaped by human settlement.')
reg_r(3, 3, 20, 'The indigenous Amazonian Indians are necessary to the well-being of the forest.')
reg_r(3, 3, 21, 'It would be possible for certain parts of Amazonia to support a higher population.')
reg_r(3, 3, 29, 'Seasonal Affective Disorder is disrupting children\'s education in Russia.')
reg_r(3, 3, 30, 'Serotonin is an essential cause of human aggression.')
reg_r(3, 3, 31, "Scientific evidence links 'happy associations with weather' to human mood.")
reg_r(3, 3, 32, 'A link between depression and the time of year has been established.')
reg_r(3, 3, 33, 'Melatonin levels increase at certain times of the year.')
reg_r(3, 3, 34, 'Positively charged ions can influence eating habits.')
reg_r(3, 3, 35, 'Which THREE conditions have been scientifically proved to have a psychological effect on humans? (answer 1 of 3)')
reg_r(3, 3, 36, 'Which THREE conditions have been scientifically proved to have a psychological effect on humans? (answer 2 of 3)')
reg_r(3, 3, 37, 'Which THREE conditions have been scientifically proved to have a psychological effect on humans? (answer 3 of 3)')


# ---------- Cambridge 3, Test 4 ----------
reg(3, 4, 1, {
    'type': 'split',
    'groups': [
        {
            'range': [1, 2],
            'type': 'note_completion',
            'instructions': 'Section 1. Questions 1-10. Questions 1-2. Write NO MORE THAN THREE WORDS AND/OR A NUMBER for each answer.',
            'items': [
                {'number': 1, 'prompt': 'Journey time: _____ hours'},
                {'number': 2, 'prompt': 'Distance / other detail: _____'},
            ]
        },
        {
            'range': [3, 5],
            'type': 'map_labeling',
            'instructions': 'Questions 3-5. Label the map. Choose your answers from the box. Write the appropriate letters A-E.',
            'choices': [
                {'label': 'A', 'text': 'State Bank'},
                {'label': 'B', 'text': "St George's Hospital"},
                {'label': 'C', 'text': 'Garage'},
                {'label': 'D', 'text': 'Library'},
                {'label': 'E', 'text': 'University'},
            ],
            'items': [
                {'number': 3, 'prompt': 'Location 3 on map'},
                {'number': 4, 'prompt': 'Location 4 on map'},
                {'number': 5, 'prompt': 'Location 5 on map'},
            ]
        },
        {
            'range': [6, 10],
            'type': 'note_completion',
            'instructions': 'Questions 6-10. Write NO MORE THAN THREE WORDS OR A NUMBER for each answer. Gifts to buy.',
            'context': (
                'Gift for Susan | Gift for baby\n'
                'What to buy: 6_____ | 7_____\n'
                'Where to buy: 8_____ | 9_____\n'
                'Price: $15 | $10_____'
            ),
            'items': [
                {'number': 6, 'prompt': 'Gift for Susan: _____'},
                {'number': 7, 'prompt': 'Gift for baby: _____'},
                {'number': 8, 'prompt': 'Where to buy Susan\'s gift: _____'},
                {'number': 9, 'prompt': 'Where to buy baby\'s gift: _____'},
                {'number': 10, 'prompt': 'Approximate price for baby gift: $_____'},
            ]
        },
    ]
})

reg(3, 4, 2, {
    'type': 'split',
    'groups': [
        {
            'range': [11, 15],
            'type': 'note_completion',
            'instructions': 'Section 2. Questions 11-20. Questions 11-15. Complete the table. Write NO MORE THAN THREE WORDS for each answer. Product evaluation.',
            'context': (
                'PRODUCT EVALUATION TABLE\n\n'
                'Unbreakable Vacuum Flask:\n'
                '  Advantages: contains no 11_____; steel guaranteed 20 years; keeps warm for 12_____\n'
                '  Disadvantages: expensive; leaves 13_____\n\n'
                'Whistle Key Holder:\n'
                '  Advantages: press-button light; 14_____\n'
                '  Disadvantages: unpleasant noise; doesn\'t work through 15_____'
            ),
            'items': [
                {'number': 11, 'prompt': 'Vacuum Flask: contains no _____ (material)'},
                {'number': 12, 'prompt': 'Vacuum Flask: keeps warm for _____'},
                {'number': 13, 'prompt': 'Vacuum Flask disadvantage: leaves _____'},
                {'number': 14, 'prompt': 'Whistle Key Holder advantage: _____'},
                {'number': 15, 'prompt': "Whistle Key Holder: doesn't work through _____"},
            ]
        },
        {
            'range': [16, 16],
            'type': 'multiple_choice',
            'instructions': 'Question 16. Choose the correct letter A-C. Recommendation for Whistle Key Holder.',
            'items': [
                {'number': 16, 'prompt': 'Recommendation for Whistle Key Holder (A=must buy, B=maybe, C=never)'},
            ]
        },
        {
            'range': [17, 20],
            'type': 'note_completion',
            'instructions': 'Questions 17-20. Army Flashlight and Decoy Camera features.',
            'context': (
                'Army Flashlight (squeeze light):\n'
                '  Useful for: 17_____\n'
                '  Works: 18_____\n'
                '  Problem: has 19_____\n\n'
                'Decoy Camera:\n'
                '  Feature: realistic 20_____'
            ),
            'items': [
                {'number': 17, 'prompt': 'Army Flashlight useful for: _____'},
                {'number': 18, 'prompt': 'Army Flashlight works: _____'},
                {'number': 19, 'prompt': 'Army Flashlight problem: has _____'},
                {'number': 20, 'prompt': 'Decoy Camera feature: realistic _____'},
            ]
        },
    ]
})

reg(3, 4, 3, {
    'type': 'split',
    'groups': [
        {
            'range': [21, 23],
            'type': 'multiple_choice',
            'instructions': 'Section 3. Questions 21-30. Questions 21-23. Choose the correct letters A-C.',
            'items': [
                {'number': 21, 'prompt': "Amina's project is about a local"},
                {'number': 22, 'prompt': 'Dr Bryson particularly liked'},
                {'number': 23, 'prompt': 'Amina was surprised because she'},
            ]
        },
        {
            'range': [24, 26],
            'type': 'multiple_choice',
            'instructions': 'Questions 24-26. What suggestions does Dr Bryson make? Write A (keep), B (rewrite), C (remove completely).',
            'items': [
                {'number': 24, 'prompt': 'Information on housing: _____ (A=keep, B=rewrite, C=remove)'},
                {'number': 25, 'prompt': 'Interview data: _____ (A=keep, B=rewrite, C=remove)'},
                {'number': 26, 'prompt': 'Chronology: _____ (A=keep, B=rewrite, C=remove)'},
            ]
        },
        {
            'range': [27, 30],
            'type': 'note_completion',
            'instructions': 'Questions 27-30. Complete the notes. Write NO MORE THAN THREE WORDS AND/OR A NUMBER for each answer.',
            'context': (
                "Dr Bryson's recommendations for further resources:\n\n"
                'Recommended publication: 27_____\n'
                'Person to contact: 28_____\n'
                'Service available: 29_____\n'
                'Deadline: 30_____'
            ),
            'items': [
                {'number': 27, 'prompt': 'Recommended publication: _____'},
                {'number': 28, 'prompt': 'Person / role to contact: _____'},
                {'number': 29, 'prompt': 'Service available: _____'},
                {'number': 30, 'prompt': 'Deadline: _____'},
            ]
        },
    ]
})

reg(3, 4, 4, {
    'type': 'split',
    'groups': [
        {
            'range': [31, 34],
            'type': 'note_completion',
            'instructions': 'Section 4. Questions 31-40. Questions 31-34. Write NUMBERS AND/OR NO MORE THAN FOUR WORDS for each answer.',
            'items': [
                {'number': 31, 'prompt': 'Between what times is the road traffic lightest?'},
                {'number': 32, 'prompt': 'Who will notice the noise most?'},
                {'number': 33, 'prompt': 'Which day of the week has the least traffic?'},
                {'number': 34, 'prompt': 'What will be the extra cost of modifying houses?'},
            ]
        },
        {
            'range': [35, 35],
            'type': 'multiple_choice',
            'instructions': 'Question 35. Choose the correct letter A-D. The noise levels at the site can reach',
            'items': [
                {'number': 35, 'prompt': 'The noise levels at the site can reach'},
            ]
        },
        {
            'range': [36, 38],
            'type': 'note_completion',
            'instructions': 'Questions 36-38. Complete the table showing where noise-reducing devices could be fitted. Write W (walls), D (doors), or C (ceilings).',
            'items': [
                {'number': 36, 'prompt': 'double thickness plaster board'},
                {'number': 37, 'prompt': 'mechanical ventilation'},
                {'number': 38, 'prompt': 'air conditioning'},
            ]
        },
        {
            'range': [39, 40],
            'type': 'multiple_choice',
            'instructions': 'Questions 39-40. Choose the correct letters A-D.',
            'items': [
                {'number': 39, 'prompt': 'Which is the correct construction for acoustic double glazing?'},
                {'number': 40, 'prompt': 'What is the best layout for the houses?'},
            ]
        },
    ]
})

# c3t4 reading item overrides
reg_r(3, 4, 1, 'Manufacturers must sell cleaner cars.')
reg_r(3, 4, 2, 'Authorities want to have power to enforce anti-pollution laws.')
reg_r(3, 4, 3, 'Drivers will be charged according to the roads they use.')
reg_r(3, 4, 4, 'Moving vehicles will be monitored for their exhaust emissions.')
reg_r(3, 4, 5, 'Commuters are encouraged to share their vehicles with others.')
reg_r(3, 4, 6, 'According to British research, a mere twelve per cent of vehicles tested produced over fifty per cent of total pollution produced by the sample group.')
reg_r(3, 4, 7, 'It is currently possible to measure the pollution coming from individual vehicles whilst they are moving.')
reg_r(3, 4, 8, 'Residents of Los Angeles are now tending to reduce the yearly distances they travel by car.')
reg_r(3, 4, 9, 'Car-pooling has steadily become more popular in Los Angeles in recent years.')
reg_r(3, 4, 10, 'Charging drivers for entering certain parts of the city has been successfully done in Cambridge, England.')
reg_r(3, 4, 16, 'In which TWO of the following years were laws passed allowing British women to vote?')
reg_r(3, 4, 17, 'Three ways the WSPU raised money — newspapers: mainly through selling _____')
reg_r(3, 4, 18, 'Merchandising: selling goods produced in their _____')
reg_r(3, 4, 19, 'Additional fund-raising: for example, _____')
reg_r(3, 4, 20, 'In 1903 women in Australia were still not allowed to vote.')
reg_r(3, 4, 21, 'The main organs of communication for the WSPU were its two newspapers.')
reg_r(3, 4, 22, 'The work of the WSPU was mainly confined to London and the south.')
reg_r(3, 4, 23, "The WSPU's newspapers were mainly devoted to society news and gossip.")
reg_r(3, 4, 24, 'The Woman\'s Exhibition in 1909 met with great opposition from Parliament.')
reg_r(3, 4, 25, 'The Museum of London exhibition includes some of the goods sold by the movement.')
reg_r(3, 4, 26, 'The opponents of the suffragettes made films opposing the movement.')
reg_r(3, 4, 27, 'The writer of the article finds the exhibition to be')
reg_r(3, 4, 31, 'A different method of _____ was used in each programme.')
reg_r(3, 4, 32, 'Throughout this time _____ was calculated on a weekly basis.')
reg_r(3, 4, 33, 'In the participative programme, supervision of all workers was _____.')
reg_r(3, 4, 34, 'Supervisory staff were given training in _____.')
reg_r(3, 4, 35, 'Work groups were found to be _____ by 30%.')
reg_r(3, 4, 36, 'The work force was _____ by 25%.')
reg_r(3, 4, 37, 'Fig 1: label with the most appropriate letter A-I')
reg_r(3, 4, 38, 'Fig 2: label with the most appropriate letter A-I')
reg_r(3, 4, 39, 'Fig 3: label with the most appropriate letter A-I')
reg_r(3, 4, 40, 'Fig 4: label with the most appropriate letter A-I')


# ---------------------------------------------------------------------------
# Cambridge 2 — reading item overrides (test 2 only, no listening stubs)
# ---------------------------------------------------------------------------

# c2t2 reading Q6-Q40 — all had "Question N" or "N _____" stubs
reg_r(2, 2, 6, 'Teams of employees participated in a _____ exercise')
reg_r(2, 2, 7, 'Information used to compare _____ processes')
reg_r(2, 2, 8, 'Development of _____ to increase hotel capacity')
reg_r(2, 2, 9, 'Increase hotel capacity to improve _____ as well as quality')
reg_r(2, 2, 10, 'An older program known as _____ was introduced at SAH')
reg_r(2, 2, 11, 'In this program, _____ is sought from customers and staff')
reg_r(2, 2, 12, '_____ suggestions are implemented within 48 hours')
reg_r(2, 2, 13, 'Other suggestions investigated for up to _____')
reg_r(2, 2, 14, 'Language problems become public when they have _____, such as fatal accidents')
reg_r(2, 2, 15, 'Evidence of the language barrier gained from _____ of materials used by scientists')
reg_r(2, 2, 16, 'Example of British linguistic insularity: English used for materials such as _____')
reg_r(2, 2, 17, 'Example of a part of the world where people may have difficulty negotiating English: _____')
reg_r(2, 2, 18, "According to the passage, 'They don't talk the same language' can refer to problems in")
reg_r(2, 2, 19, 'The case of the poisonous mushrooms suggests that American doctors')
reg_r(2, 2, 20, 'According to the writer, the linguistic insularity of British businesses')
reg_r(2, 2, 21, 'Way 1 British companies solved the language barrier: _____')
reg_r(2, 2, 22, 'Way 2: _____')
reg_r(2, 2, 23, 'Way 3: _____')
reg_r(2, 2, 24, 'Way 4: _____')
reg_r(2, 2, 25, 'According to the writer, English-speaking people need to be aware that')
reg_r(2, 2, 26, 'A suitable title for Reading Passage 2 would be')
reg_r(2, 2, 27, 'Paragraph B')
reg_r(2, 2, 28, 'Paragraph C')
reg_r(2, 2, 29, 'Paragraph D')
reg_r(2, 2, 30, 'Paragraph E')
reg_r(2, 2, 36, 'In the past, many port cities did more trade within their own country than with overseas ports.')
reg_r(2, 2, 37, 'Most people in a port city are engaged in international trade and finance.')
reg_r(2, 2, 38, 'Ports attract many subsidiary and independent industries.')
reg_r(2, 2, 39, 'Ports have to establish a common language of trade.')
reg_r(2, 2, 40, 'Ports often have river connections.')


# ---------------------------------------------------------------------------
# Cambridge 5 — reading item overrides (test 3 only)
# ---------------------------------------------------------------------------

# c5t3 P1 Q1-4 — "Which paragraph (A-F) contains the following information?" (matching_information)
reg_r(5, 3, 1, 'details of the range of family types involved in an education programme')
reg_r(5, 3, 2, 'reasons why a child\'s early years are so important')
reg_r(5, 3, 3, 'reasons why an education programme failed to have the desired effect')
reg_r(5, 3, 4, 'a description of the positive outcomes of an education programme')

# c5t3 P2 Q18 — YES/NO/NOT GIVEN (Nile delta passage)
reg_r(5, 3, 18, 'Coastal erosion occurred along Egypt\'s Mediterranean coast before the building of the Aswan dams.')

# c5t3 P2 Q22-23 — YES/NO/NOT GIVEN (Nile delta)
reg_r(5, 3, 22, 'Sediment in the irrigation canals on the Nile delta causes flooding.')
reg_r(5, 3, 23, 'Water is pumped from the irrigation canals into the lagoons.')


# ---------------------------------------------------------------------------
# Cambridge 8 — listening specs (test 3 only, all 40 items are stubs)
# ---------------------------------------------------------------------------

# S1 Q1-10: accommodation agency registration form
reg(8, 3, 1, {
    'type': 'note_completion',
    'instructions': 'Section 1. Questions 1-10. Complete the form below. Write ONE WORD AND/OR A NUMBER for each answer.',
    'context': (
        'ACCOMMODATION AGENCY — REGISTRATION FORM\n\n'
        'Contact details\n'
        'Phone number: 1_____\n'
        'Email address: 2_____\n'
        'Occupation: 3_____\n'
        'Years in current job: 4_____\n\n'
        'Property requirements\n'
        'Area preferred: 5_____\n'
        'Type of property: 6_____\n'
        'Location (near): 7_____\n'
        'Specific area/road: 8_____\n'
        'Also considering: 9_____ flat\n'
        'Maximum monthly rent: £10_____'
    ),
    'items': [
        (1, 'Phone number: _____'),
        (2, 'Email address: _____'),
        (3, 'Occupation: _____'),
        (4, 'Years in current job: _____'),
        (5, 'Area preferred: _____'),
        (6, 'Type of property: _____'),
        (7, 'Location (near): _____'),
        (8, 'Specific area/road: _____'),
        (9, 'Also considering: _____ flat'),
        (10, 'Maximum monthly rent: £_____'),
    ]
})

# S2 Q11-20: museum programme
# Q11-13 are MCQ (AK: B, C, A); Q14-20 are note_completion
reg(8, 3, 2, {
    'type': 'split',
    'groups': [
        {
            'range': [11, 13],
            'type': 'note_completion',
            'instructions': 'Questions 11-13. Choose the correct letter, A, B or C.',
            'context': (
                'Museum visit — choose correct letter (A, B or C)\n'
                'Q11: 11_____\n'
                'Q12: 12_____\n'
                'Q13: 13_____'
            ),
            'items': [
                (11, 'Museum visit question 11 — correct letter (A/B/C): _____'),
                (12, 'Museum visit question 12 — correct letter (A/B/C): _____'),
                (13, 'Museum visit question 13 — correct letter (A/B/C): _____'),
            ]
        },
        {
            'range': [14, 20],
            'type': 'note_completion',
            'instructions': 'Questions 14-20. Complete the notes below. Write ONE WORD AND/OR A NUMBER for each answer.',
            'context': (
                'MUSEUM PROGRAMME NOTES\n\n'
                'Main venue: 14_____\n'
                'Special exhibition: 15_____\n'
                'Admission: £16_____\n'
                'Photography display: 17_____\n'
                'Display location: 18_____\n\n'
                'Facilities\n'
                'Refreshments: 19_____\n'
                'Reference room: 20_____'
            ),
            'items': [
                (14, 'Main venue: _____'),
                (15, 'Special exhibition title: _____'),
                (16, 'Exhibition admission: £_____'),
                (17, 'Photography display title: _____'),
                (18, 'Display location: _____'),
                (19, 'Refreshment facility: _____'),
                (20, 'Reference/information room: _____'),
            ]
        }
    ]
})

# S3 Q21-30: academic discussion (dialectology fieldwork)
# Q21-26 are MCQ (AK: A, C, B, C, A, B); Q27-30 are note_completion
reg(8, 3, 3, {
    'type': 'split',
    'groups': [
        {
            'range': [21, 26],
            'type': 'note_completion',
            'instructions': 'Questions 21-26. Choose the correct letter, A, B or C.',
            'context': (
                'Discussion about fieldwork research — choose correct letter (A, B or C)\n'
                'Q21: 21_____\n'
                'Q22: 22_____\n'
                'Q23: 23_____\n'
                'Q24: 24_____\n'
                'Q25: 25_____\n'
                'Q26: 26_____'
            ),
            'items': [
                (21, 'Research discussion Q21 — correct letter (A/B/C): _____'),
                (22, 'Research discussion Q22 — correct letter (A/B/C): _____'),
                (23, 'Research discussion Q23 — correct letter (A/B/C): _____'),
                (24, 'Research discussion Q24 — correct letter (A/B/C): _____'),
                (25, 'Research discussion Q25 — correct letter (A/B/C): _____'),
                (26, 'Research discussion Q26 — correct letter (A/B/C): _____'),
            ]
        },
        {
            'range': [27, 30],
            'type': 'note_completion',
            'instructions': 'Questions 27-30. Complete the notes below. Write ONE WORD ONLY for each answer.',
            'context': (
                'FIELDWORK RESEARCH NOTES\n\n'
                'Fieldwork locations: 27_____\n'
                'Key research requirement: 28_____\n'
                'Participant group: 29_____\n'
                'Feature studied: 30_____'
            ),
            'items': [
                (27, 'Fieldwork locations: _____'),
                (28, 'Key research requirement: _____'),
                (29, 'Participant group: _____'),
                (30, 'Feature studied: _____'),
            ]
        }
    ]
})

# S4 Q31-40: setting up business systems (OCR available for Q35-40)
# Q31-34 are MCQ (AK: B, B, B, A); Q35-40 are note_completion
reg(8, 3, 4, {
    'type': 'split',
    'groups': [
        {
            'range': [31, 34],
            'type': 'note_completion',
            'instructions': 'Questions 31-34. Choose the correct letter, A, B or C.',
            'context': (
                'Business systems lecture — choose correct letter (A, B or C)\n'
                'Q31: 31_____\n'
                'Q32: 32_____\n'
                'Q33: 33_____\n'
                'Q34: 34_____'
            ),
            'items': [
                (31, 'Business systems Q31 — correct letter (A/B/C): _____'),
                (32, 'Business systems Q32 — correct letter (A/B/C): _____'),
                (33, 'Business systems Q33 — correct letter (A/B/C): _____'),
                (34, 'Business systems Q34 — correct letter (A/B/C): _____'),
            ]
        },
        {
            'range': [35, 40],
            'type': 'note_completion',
            'instructions': 'Questions 35-40. Complete the notes below. Write ONE WORD ONLY for each answer.',
            'context': (
                'SETTING UP SYSTEMS BASED ON AN EXISTING PROCESS\n\n'
                'Two mistakes a manager makes:\n'
                '  • tries to improve on the original process\n'
                '  • creates an ideal 35_____ from the best parts of several processes\n\n'
                'Cause of problems\n'
                '  • information was inaccurate\n'
                '  • comparison between the business settings was invalid\n'
                '  • disadvantages were overlooked, e.g. effect of changes on 36_____ of employees\n\n'
                'Solution\n'
                '  • change 37_____\n'
                '  • impose rigorous 38_____\n'
                '  • copy original very closely:\n'
                '    — physical features of the 39_____\n'
                '    — the 40_____ of original employees'
            ),
            'items': [
                (35, 'Two mistakes — ideal _____ from best parts of processes'),
                (36, 'Disadvantages overlooked: effect on _____ of employees'),
                (37, 'Solution — change _____'),
                (38, 'Solution — impose rigorous _____'),
                (39, 'Copy physical features of the _____'),
                (40, 'Copy the _____ of original employees'),
            ]
        }
    ]
})


# ---------------------------------------------------------------------------
# OCR-based extraction for tests with per-page files
# ---------------------------------------------------------------------------

def extract_listening_from_ocr(ocr_dir: Path, book: int, test: int) -> list:
    """Extract listening sections from OCR directory with per-page files."""
    sections = []

    # Try to find section pages
    all_pages = sorted([f for f in ocr_dir.iterdir() if re.match(r'p-\d+-L\.txt', f.name)])

    for p in all_pages:
        content = p.read_text()
        if 'SECTION' in content or 'Section' in content:
            print(f'    Found section marker in {p.name}')

    return sections


# ---------------------------------------------------------------------------
# Build listening groups from spec
# ---------------------------------------------------------------------------

def build_listening_group(section_num: int, spec: dict, existing_section: dict) -> dict:
    """Build a listening section from a spec dict."""
    section = dict(existing_section)  # preserve audioUrl, context header, etc.

    if spec['type'] == 'split':
        section['groups'] = spec['groups']
        # Fix items in groups that use (num, prompt) tuples
        for g in section['groups']:
            new_items = []
            for it in g.get('items', []):
                if isinstance(it, tuple):
                    new_items.append({'number': it[0], 'prompt': it[1]})
                else:
                    new_items.append(it)
            g['items'] = new_items
    else:
        # Single group
        items = []
        for it in spec.get('items', []):
            if isinstance(it, tuple):
                items.append({'number': it[0], 'prompt': it[1]})
            else:
                items.append(it)

        q_start = section['questionRange'][0]
        q_end = section['questionRange'][1]

        g = {
            'range': [q_start, q_end],
            'type': spec['type'],
            'instructions': spec.get('instructions', ''),
            'items': items,
        }
        if 'context' in spec:
            g['context'] = spec['context']
        if 'choices' in spec:
            g['choices'] = spec['choices']

        section['groups'] = [g]

    return section


# ---------------------------------------------------------------------------
# Main fix logic
# ---------------------------------------------------------------------------

def fix_test(book: int, test: int, dry_run=False):
    path = REPO / f'src/data/cambridge/books/cambridge-{book}/test-{test}.json'
    if not path.exists():
        print(f'  SKIP: {path} not found')
        return False

    data = load_json(path)
    ak_r = data.get('answerKey', {}).get('reading', {})
    changed = False

    # --- Fix reading groups ---
    reading = data.get('reading', [])
    new_reading = []
    for passage in reading:
        orig_groups = passage.get('groups', [])
        # Only re-split if passage has a single group or groups have many stubs
        total_items = sum(len(g.get('items', [])) for g in orig_groups)
        total_stubs = sum(
            sum(1 for it in g.get('items', []) if is_stub(it.get('prompt')))
            for g in orig_groups
        )
        stub_pct = total_stubs / total_items if total_items > 0 else 0

        # Re-split if: single group covering full range, OR >40% stubs
        q_range = passage.get('questionRange', [1, 13])
        need_split = (
            len(orig_groups) == 1 and
            orig_groups[0].get('range') == q_range
        ) or stub_pct > 0.3

        if need_split:
            passage = fix_reading_passage(passage, ak_r)
            changed = True
        new_reading.append(passage)
    data['reading'] = new_reading

    # --- Apply READING_ITEMS overrides to stub prompts ---
    for passage in data['reading']:
        for g in passage.get('groups', []):
            for it in g.get('items', []):
                key = (book, test, it['number'])
                if key in READING_ITEMS and is_stub(it.get('prompt', '')):
                    it['prompt'] = READING_ITEMS[key]
                    changed = True

    # --- Fix listening groups ---
    listening = data.get('listening', [])
    new_listening = []
    for section in listening:
        snum = section['number']
        spec = LISTENING_DATA.get((book, test, snum))

        if spec:
            section = build_listening_group(snum, spec, section)
            changed = True
        else:
            # Check if groups already have stubs and we can improve
            has_stubs = any(
                is_stub(it.get('prompt'))
                for g in section.get('groups', [])
                for it in g.get('items', [])
            )
            if has_stubs:
                print(f'    ⚠ No spec for c{book}t{test} S{snum} — stubs remain')

        new_listening.append(section)
    data['listening'] = new_listening

    if changed and not dry_run:
        save_json(path, data)
        return True
    elif dry_run:
        print(f'  [dry-run] Would update {path}')
        return True
    return False


def fix_all(books=None, tests=None, dry_run=False):
    PARTIAL = [
        (2, 2), (3, 1), (3, 2), (3, 3), (3, 4),
        (5, 3), (7, 1), (7, 2), (7, 3), (7, 4),
        (8, 3), (9, 1), (9, 2), (10, 1), (10, 2), (10, 3),
        (11, 1), (11, 2), (11, 3), (11, 4),
        (12, 1), (12, 2), (12, 4),
    ]
    for b, t in PARTIAL:
        if books and b not in books:
            continue
        if tests and t not in tests:
            continue
        print(f'Processing cambridge-{b} test-{t}...')
        fix_test(b, t, dry_run=dry_run)


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--book', type=int, nargs='+')
    parser.add_argument('--test', type=int, nargs='+')
    parser.add_argument('--dry-run', action='store_true')
    args = parser.parse_args()
    fix_all(books=args.book, tests=args.test, dry_run=args.dry_run)
