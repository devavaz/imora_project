#!/usr/bin/env python3
"""
Careful layout polish for completion groups — special-case fixes only.

Unlike an aggressive orphan-stripper, this only rewrites known-bad contexts
where blanks were appended as trailing lines or tables had wrong structure.
Every rewrite must keep full N_____ coverage for the group range.
"""
from __future__ import annotations

import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2] / "src/data/cambridge/books"
BLANK_RE = re.compile(r"(?<!\d)(\d+)_____")


def blank_nums(ctx: str, lo: int, hi: int) -> list[int]:
    return [int(n) for n in BLANK_RE.findall(ctx or "") if lo <= int(n) <= hi]


def coverage_ok(ctx: str, lo: int, hi: int) -> bool:
    return set(range(lo, hi + 1)).issubset(set(blank_nums(ctx, lo, hi)))


def normalize_blanks(text: str) -> str:
    """Light normalize so coverage checks see N_____ consistently."""
    if not text:
        return text
    s = text
    s = re.sub(r"£\s*\((\d+)\)\s*(?:_{2,}|\.{3,}|…+)", r"£\1_____", s)
    s = re.sub(r"\((\d+)\)\s*(?:_{2,}|\.{3,}|…+)", r"\1_____", s)
    s = re.sub(r"(\d+)\s*\$\s*(?:_{2,}|\.{3,}|…+)", r"\1_____", s)
    s = re.sub(r"(\d+)\s*£\s*(?:_{2,}|\.{3,}|…+)", r"\1_____", s)
    s = re.sub(r"(\d+)\s*(?:_{2,}|\.{3,}|…+)", r"\1_____", s)
    s = re.sub(r"_{2,}", "_____", s)
    s = re.sub(r"\.{3,}", "_____", s)
    s = re.sub(r"…+", "_____", s)
    s = re.sub(r"_____\s*\((\d+)\)", r"\1_____", s)
    return s


# (book/test.json, skill, section_number, type, range_start) -> new context
# section_number matches listening[].number / reading passage number
SPECIAL: dict[tuple, str] = {}


def _add(key: tuple, ctx: str) -> None:
    SPECIAL[key] = ctx.strip() + "\n"


# ── Cambridge 19 Test 2 S1 Guitar Group ─────────────────────────────────────
_add(
    ("cambridge-19/test-2.json", "listening", 1, "note_completion", 1),
    """
Guitar Group

Coordinator: Gary 1_____
Level: 2_____
Place: the 3_____
4_____ Street
First floor, Room T347
Time: Thursday morning at 5_____
Recommended website: 'The perfect 6_____'
""",
)
_add(
    ("cambridge-19/test-2.json", "listening", 1, "table_completion", 7),
    """
A typical 45-minute guitar lesson

Time | Activity | Notes
5 minutes | tuning guitars | using an app or by 7_____
10 minutes | strumming chords using our thumbs | keeping time while the teacher is 8_____
15 minutes | playing songs | often listening to a 9_____ of a song
10 minutes | playing single notes and simple tunes | playing together, then 10_____
""",
)

# ── Cambridge 18 Test 2 S1 restaurant jobs ──────────────────────────────────
_add(
    ("cambridge-18/test-2.json", "listening", 1, "table_completion", 6),
    """
Location | Job title | Responsibilities include | Pay and conditions
Wivenhoe Street | Breakfast supervisor | Making sure 6_____ is clean | Start work at 5.30 a.m.
Wivenhoe Street | Breakfast supervisor | Checking portions, etc. are correct | Starting salary 8_____ per hour
City Road | Junior chef | Checking 7_____ | Annual salary £23,000
City Road | Junior chef | Maintaining stock and organising 9_____ | No work on a 10_____
""",
)

# ── Cambridge 18 Test 3 S1 camera club competition table ────────────────────
_add(
    ("cambridge-18/test-3.json", "listening", 1, "table_completion", 5),
    """
Photography competitions

Title of competition | Instructions | Feedback
5_____ | A scene in the home | The picture's composition was not good
6_____ | 7_____ is essential | 8_____ was selected for the show
Moving animals | 9_____ animals | The 10_____ was wrong
""",
)

# ── Cambridge 13 Test 1 S1 cookery ──────────────────────────────────────────
_add(
    ("cambridge-13/test-1.json", "listening", 1, "table_completion", 1),
    """
COOKERY CLASSES

Cookery Class | Focus | Other Information
Example | how to choose and cook with seasonal products | small classes
The Food Studio | how to 1_____ and cook with seasonal products | also offers 2_____ classes; clients who return get a 3_____ discount
Bond's Cookery School | food that is 4_____ | includes recipes to strengthen your 5_____; they have a free 6_____ every Thursday
The 7_____ Centre | mainly 8_____ food | located near the 9_____; a special course in skills with a 10_____ is sometimes available
""",
)

# ── Cambridge 16 Test 4 S1 holiday rental ───────────────────────────────────
_add(
    ("cambridge-16/test-4.json", "listening", 1, "note_completion", 1),
    """
Holiday rental

Owners' names: Jack Fitzgerald and Shirley Fitzgerald

Granary Cottage
• available for week beginning 1_____ May
• cost for the week: £2_____

3_____ Cottage
• cost for the week: £480
• building was originally a 4_____
• walk through doors from living room into a 5_____
• several 6_____ spaces at the front
• bathroom has a shower
• central heating and stove that burns 7_____
• views of old 8_____ from living room
• view of hilltop 9_____ from the bedroom

Payment
• deposit: £144
• deadline for final payment: end of 10_____
""",
)

# ── Cambridge 16 Test 3 S4 knitting ─────────────────────────────────────────
_add(
    ("cambridge-16/test-3.json", "listening", 4, "note_completion", 31),
    """
Hand knitting

Interest in knitting
• Knitting has a long history around the world.
• We imagine someone like a 31_____ knitting.
• A few 32_____ ago, knitting was expected to disappear.
• The number of knitting classes is now increasing.
• People are buying more 33_____ for knitting nowadays.

Benefits of knitting
• gives support in times of 34_____ difficulty
• requires only 35_____ skills and little money to start
• reduces stress in a busy life

Early knitting
• The origins are not known.
• Findings show early knitted items to be 36_____ in shape.
• The first needles were made of natural materials such as wood and 37_____.
• Early yarns felt 38_____ to touch.
• Wool became the most popular yarn for spinning.
• Geographical areas had their own 39_____ of knitting.
• Everyday tasks like looking after 40_____ were done while knitting.
""",
)

# ── Cambridge 16 Test 4 S4 dodo ─────────────────────────────────────────────
_add(
    ("cambridge-16/test-4.json", "listening", 4, "note_completion", 31),
    """
The history of the dodo

Overview
• The dodo was a flightless bird that lived on the island of Mauritius.
• Mauritius had a rich ecology, with no predators.

Arrival of humans
• Portuguese sailors first discovered the island.
• Dutch sailors arrived in 1598.
• The dodos were friendly and had no fear of humans.
• The sailors hunted the dodos for food.
• The Dutch also exported 31_____ from the island.
• They established a permanent 32_____ on Mauritius.

Description
• The dodos had a lot of 33_____ on their bodies, which made them slow.
• The dodo had a large 34_____ and beak.
• The dodos were slow in their 35_____ on land.
• They had poor 36_____ and could be easily caught.
• They had small 37_____ which were not fully developed.
• They had a good sense of 38_____ to find food.

Extinction
• Humans introduced other animals like dogs, cats and pigs.
• The eggs were eaten by 39_____ that escaped from the ships.
• The arrival of farming meant the 40_____ was destroyed.
""",
)

# ── Cambridge 10 Test 2 S4 business ─────────────────────────────────────────
_add(
    ("cambridge-10/test-2.json", "listening", 4, "note_completion", 31),
    """
Business markets
• Greater 31_____ among companies
• Increase in power of large 32_____ companies
• More competition among 33_____ companies

External influences on businesses
• More discussion with 34_____ before making business decisions
• Environmental concerns which may lead to more 35_____

Business structures
• More teams will be formed to work on a particular 36_____
• Businesses may need to offer hours that are 37_____ or the chance to work remotely

Management styles
• Increasing need for managers to provide good 38_____
• Changes influenced by 39_____ taking senior roles

Changes in the economy
• Service sector continues to be important
• Increasing value of intellectual property
• More and more 40_____ workers
""",
)

# ── Cambridge 10 Test 2 S1 transport survey postcode ─────────────────────────
_add(
    ("cambridge-10/test-2.json", "listening", 1, "note_completion", 1),
    """
Transport Survey

Example: Travelled to town today: by bus

Name: 1_____
Address: 2_____ White Stone Road
Area: Bradfield
Postcode: 3_____
Occupation: 4_____
Reason for visit to town: to go to the 5_____

Suggestions for improvement:
• 6_____ on busy roads (for cycling)
• have more footpaths
• more frequent 7_____ service
• being able to leave 8_____ at work
• the opportunity to have cycling 9_____
• reduced 10_____ for public transport
""",
)

# ── Cambridge 10 Test 4 S4 nanotech ─────────────────────────────────────────
_add(
    ("cambridge-10/test-4.json", "listening", 4, "note_completion", 34),
    """
Uses of Nanotechnology

• Nanotechnology could allow the development of stronger 34_____

Transport
• Planes would be much lighter in weight.
• Travel to 35_____ will be made available to the masses.

Technology
• Computers will be even smaller, faster, and will have a greater 36_____.
• 37_____ energy will become more affordable.

The Environment
• Nano-robots could rebuild the ozone layer.
• Pollutants such as 38_____ could be removed from water more easily.
• There will be no 39_____ from manufacturing.

Health and Medicine
• New methods of food production could eradicate famine.
• Analysis of medical 40_____ will be speeded up.
• Life expectancy could be increased.
""",
)

# ── Cambridge 7 Test 1 airport ──────────────────────────────────────────────
_add(
    ("cambridge-7/test-1.json", "listening", 1, "note_completion", 1),
    """
Transport from Airport to Milton

Example: Distance: 147 miles

Options:
• 1_____ (example: taxi)
• Car hire
  – don't want to drive
  – expensive
• Greyhound bus
  – $15 single, $27.50 return
  – direct to the 2_____
  – only one departure a day; departs at 3_____
• Airport Shuttle
  – 4_____ service
  – every 2 hours
  – $35 single, $65 return
  – need to 5_____
""",
)

# ── Cambridge 3 Test 1 S2 health centres ────────────────────────────────────
_add(
    ("cambridge-3/test-1.json", "listening", 2, "note_completion", 11),
    """
Questions 11–12
11 Who is Mrs Sutton worried about? 11_____
12 What is the name for a group of family doctors working in the same building together? 12_____

Health Centre Comparison
Dean End: 13_____ doctors. Appointment system 15_____ than South Hay. Dr Jones good with 16_____ patients.
South Hay: 14_____ doctors. Building less modern. Dr Williams helps people with 17_____.
""",
)

# ── Cambridge 11 Test 1 S1 public room ──────────────────────────────────────
_add(
    ("cambridge-11/test-1.json", "listening", 1, "note_completion", 1),
    """
HIRING A PUBLIC ROOM

Example: the Main Hall — seats 200

Room and cost
• 1_____ Room — seats 100
• Cost of Main Hall for Saturday evening: £2_____
• £250 deposit (3_____ payment is required)
• Cost includes use of tables and chairs and also a 4_____
• Additional charge for use of the kitchen: £25

Before the event
• Need to obtain a music 5_____
• Need to contact caretaker (Mr Evans) in advance to arrange 6_____
• Must give the 7_____ of the caretaker a copy of the entrance ticket

During the event
• The club should have 8_____ available near the entrance
• The club is responsible for 9_____ after the event
• The club must make sure that all 10_____ are closed at the end of the event
""",
)

# ── Cambridge 12 Test 1 S1 family excursions cost ───────────────────────────
_add(
    ("cambridge-12/test-1.json", "listening", 1, "note_completion", 1),
    """
FAMILY EXCURSIONS

Cruise on a lake
• Travel on an old steamship
• Can take photos of the 1_____ that surround the lake

Farm visit
• Children can help feed the sheep
• Visit can include a 40-minute ride on a 2_____

Cycle trip
• Cyclists explore the 3_____ forest
• A cycle path suitable for all 4_____
• Cycles can be hired from 5_____ (must book)

Cost
• Adults: £15
• Children under 5: free
• Students and pensioners: 6_____
• Family ticket (2 adults + 2 children): 7_____

Booking
• Book online or by 8_____
• Booking is free for groups of more than 9_____
• Total cost for whole family of cruise and farm visit: $10_____
""",
)

# ── Cambridge 19 Test 1 S1 park ─────────────────────────────────────────────
_add(
    ("cambridge-19/test-1.json", "listening", 1, "note_completion", 1),
    """
Hinchingbrooke Country Park

The park
• total area: 1_____ hectares
• Habitats: wetland, grassland and woodland
• Wetland: lakes, ponds and a 2_____
• Wildlife includes birds, insects and animals

Subjects studied in educational visits include
• Science: Children look at 3_____ about plants, etc.
• Geography: includes learning to use a 4_____ and compass
• History: changes in land use
• Leisure and tourism

What the park provides
• For families: play area, café and 5_____
• For schools: educational materials and 6_____
• For walkers: marked 7_____ of different lengths
• For cyclists: 8_____ bikes are available for hire

Special event this year
• 9_____ Festival (cost per child: £9_____)
• Nature photography competition for under-16s
""",
)

# Wait - Q9 cost and Q9 festival conflict. Check real answers for c19 t1
# Don't invent wrong Q9/Q10 - only fix if we know. Skip if uncertain.
SPECIAL.pop(("cambridge-19/test-1.json", "listening", 1, "note_completion", 1), None)

# ── Cambridge 8 Test 2 S1 insurance table ───────────────────────────────────
_add(
    ("cambridge-8/test-2.json", "listening", 1, "table_completion", 4),
    """
Item | Damage | Cost to repair/replace
Television | The 4_____ needs to be replaced | not known
The 5_____ cabinet | The 6_____ of the cabinet is damaged | $7_____
Dining room table | A 8_____ is split | $89
Set of china | Six 9_____ were broken | about $10_____ in total
""",
)

# ── Cambridge 5 Test 1 S1 any-order items ───────────────────────────────────
_add(
    ("cambridge-5/test-1.json", "listening", 1, "note_completion", 1),
    """
Transport: 1_____
Group size: 2_____
Date: 3_____
Location: 4_____
Items required (any order): 5_____ and 6_____
Cost: 7_____
Days away: 8_____
Grade of difficulty: 9_____
Booking reference: 10_____
""",
)

# ── Cambridge 6 Test 1 S2 theatre ───────────────────────────────────────────
_add(
    ("cambridge-6/test-1.json", "listening", 2, "table_completion", 17),
    """
Play | Dates | Starting time | Tickets available | Price
Royal Hunt of the Sun | October 13th to 17_____ | 18_____ pm | for 19_____ and _____ | £20_____
""",
)

# ── Cambridge 6 Test 3 S3 music survey ──────────────────────────────────────
_add(
    ("cambridge-6/test-3.json", "listening", 3, "note_completion", 25),
    """
Marketing Survey: Music Preferences

Age group of interviewee
• 25 or under
• 45 or over

Music preferences
• Pop
• Folk
• 25_____
• 26_____
• Easy listening

Medium for listening to music
• Radio
• CD

Source of music
• Music shops
• 28_____
• Internet

Places for listening to music
• Disco
• Pub
• 27_____
• 29_____
• Concert hall
• 30_____
""",
)

# ── Gold-1 Beechen festival ─────────────────────────────────────────────────
_add(
    ("gold-1/test-1.json", "listening", 1, "table_completion", 1),
    """
Beechen Festival

Date | Time | Activity | Place | Comments
Example | | Concert | |
June 20th | 2_____ | 1_____ tour | the 3_____ | includes a visit to an old flour mill
June 21st | all day | children's 4_____ competition | Beechen Community Centre | 5_____
June 21st | evening | fireworks | by the 6_____ |
""",
)

# ── Gold-1 theatre booking (doubled numbers) ────────────────────────────────
_add(
    ("gold-1/test-36.json", "listening", 1, "note_completion", 1),
    """
THEATRE ROYAL PLYMOUTH — Booking Form

Example: Performance: The Impostor

Date: Saturday 1_____
Time: 2_____
Tickets: three adults and one child
Seats in: the 3_____
Seat row/number(s): 4_____
Method of delivery: post
Total payment: £39

Card details:
• Type: 5_____
• Number: 6_____
• Name: Mr J. 7_____

Address: 8_____ Street, London
Postcode: 9_____

Additional requests:
• put on the mailing list
• book 10_____
""",
)

# ── Cambridge 4 Test 3 reading linguistic table ─────────────────────────────
_add(
    ("cambridge-4/test-3.json", "reading", 3, "table_completion", 32),
    """
METHODS OF OBTAINING LINGUISTIC DATA | ADVANTAGES | DISADVANTAGES
Linguist as informant | 32_____ | not objective enough
Non-linguist as informant | — | the number of factors to be considered
Necessary with 33_____ and child speech | — | —
Recording an informant | allows linguists' claims to be checked | 34_____ of sound
Videoing an informant | allows speakers' 35_____ to be observed | 36_____ might miss certain things
""",
)

# ── Cambridge 1 Test 1 S3 essay notes Q31 ───────────────────────────────────
_add(
    ("cambridge-1/test-1.json", "listening", 3, "note_completion", 26),
    """
Essay 1: about 26_____
Written work to be: 27_____
Exam type for module 1: 28_____
Exam type for module 2: 29_____
Library book: 30_____
Library issue: 31_____
""",
)

# ── Cambridge 1 Test 3 S3 law Q33 ───────────────────────────────────────────
_add(
    ("cambridge-1/test-3.json", "listening", 3, "note_completion", 28),
    """
Law change: 28_____
New tool: 29_____
Booking location: 30_____
Accommodation affected: 31_____
Transport affected: 32_____
What the student recommends: 33_____
""",
)


def apply_generic_orphan_fold(ctx: str, lo: int, hi: int) -> str | None:
    """
    If the last non-empty line is a single blank N and N already appears earlier,
    drop the duplicate. If N only appears on a trailing narrative line and a
    prior line is the natural host (contains the same content words without a
    blank), fold into that line.
    """
    lines = ctx.split("\n")
    # trim trailing empties
    while lines and not lines[-1].strip():
        lines.pop()
    if len(lines) < 2:
        return None
    last = lines[-1].strip()
    ms = list(BLANK_RE.finditer(last))
    if len(ms) != 1:
        return None
    n = int(ms[0].group(1))
    if not (lo <= n <= hi):
        return None
    # only fold clear narrative orphans
    if not re.match(
        r"^(They |Who |What |Method of |how to |A few |More competition |"
        r"Responsibilities include:|Linguist as |Nanotechnology |June )",
        last,
        re.I,
    ):
        return None
    body = "\n".join(lines[:-1])
    if f"{n}_____" in body:
        # duplicate trailing — drop
        return body
    # Try fold into a line that matches words around the blank
    # "A few 32_____ ago" <- "A few decades ago"
    m = re.match(r"^(.*?)\s*\d+_____\s*(.*)$", last)
    if not m:
        return None
    before, after = m.group(1).strip(), m.group(2).strip()
    if len(before) < 3:
        return None
    new_lines = body.split("\n")
    for i, line in enumerate(new_lines):
        if "_____" in line:
            continue
        if before.lower() in line.lower():
            # replace token(s) after `before` with blank
            pat = re.compile(re.escape(before) + r"(\s+)(\S+(?:\s+\S+){0,2})", re.I)
            if pat.search(line):
                new_lines[i] = pat.sub(before + r"\g<1>" + f"{n}_____", line, count=1)
                if f"{n}_____" in new_lines[i]:
                    return "\n".join(new_lines)
    # insert before end at numeric position
    insert_at = len(new_lines)
    for i, line in enumerate(new_lines):
        if re.search(rf"(?<!\d){n-1}_____", line):
            insert_at = i + 1
            break
    bullet = last if last.startswith("•") else ("• " + last if not last.startswith("|") else last)
    new_lines.insert(insert_at, bullet)
    return "\n".join(new_lines)


def main() -> None:
    changed = 0
    log: list[str] = []
    for path in sorted(ROOT.glob("*/test-*.json")):
        rel = f"{path.parent.name}/{path.name}"
        data = json.loads(path.read_text())
        file_changed = False
        for skill in ("listening", "reading"):
            for sec in data.get(skill) or []:
                sec_n = sec.get("number") or 0
                for g in sec.get("groups") or []:
                    t = g.get("type")
                    if t not in {
                        "note_completion",
                        "table_completion",
                        "form_completion",
                        "summary_completion",
                        "flow_chart_completion",
                    }:
                        continue
                    lo, hi = g["range"]
                    key = (rel, skill, sec_n, t, lo)
                    orig = g.get("context") or ""
                    new = None
                    tag = ""
                    if key in SPECIAL:
                        new = SPECIAL[key]
                        tag = "special"
                    else:
                        folded = apply_generic_orphan_fold(orig, lo, hi)
                        if folded and folded != orig:
                            new = folded
                            tag = "orphan-fold"
                    if new is None:
                        continue
                    new = normalize_blanks(new)
                    if not coverage_ok(new, lo, hi):
                        miss = sorted(set(range(lo, hi + 1)) - set(blank_nums(new, lo, hi)))
                        log.append(f"SKIP {rel} {skill} S{sec_n} {t} {g['range']} missing {miss}")
                        continue
                    if new.rstrip() != orig.rstrip():
                        g["context"] = new.rstrip() + "\n"
                        file_changed = True
                        nums = blank_nums(new, lo, hi)
                        order = "asc" if nums == sorted(nums) else f"order={nums}"
                        log.append(f"OK {tag} {rel} {skill} S{sec_n} {t} {g['range']} {order}")
        if file_changed:
            path.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n")
            changed += 1

    print(f"Updated {changed} files, {len(log)} actions")
    for line in log:
        print(line)

    # Report remaining out-of-order listening groups with trailing narrative
    remaining = []
    for path in sorted(ROOT.glob("*/test-*.json")):
        data = json.loads(path.read_text())
        for skill in ("listening",):
            for sec in data.get(skill) or []:
                for g in sec.get("groups") or []:
                    if g.get("type") not in {
                        "note_completion",
                        "table_completion",
                        "form_completion",
                        "summary_completion",
                    }:
                        continue
                    lo, hi = g["range"]
                    ctx = g.get("context") or ""
                    if not coverage_ok(ctx, lo, hi):
                        remaining.append(
                            (
                                "incomplete",
                                path.parent.name + "/" + path.name,
                                sec.get("number"),
                                blank_nums(ctx, lo, hi),
                            )
                        )
                        continue
                    lines = [l for l in ctx.strip().split("\n") if l.strip()]
                    if not lines:
                        continue
                    last = lines[-1]
                    if BLANK_RE.search(last) and re.match(
                        r"^(They |Who |What |Method of |how to |A few |More competition |"
                        r"Responsibilities include:)",
                        last,
                        re.I,
                    ):
                        remaining.append(
                            (
                                "trailing-narrative",
                                path.parent.name + "/" + path.name,
                                sec.get("number"),
                                last[:80],
                            )
                        )
    print(f"\nRemaining issues: {len(remaining)}")
    for r in remaining[:40]:
        print(" ", r)


if __name__ == "__main__":
    main()
