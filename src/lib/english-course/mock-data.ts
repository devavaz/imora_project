import type { CourseUnit, CourseChapter } from "./types";

export const CHAPTERS: Record<string, CourseChapter> = {
  basics: { label: "Everyday Basics" },
  social: { label: "Social Life" },
  world: { label: "The World Around" },
};

export const UNITS: CourseUnit[] = [
  {
    id: "daily-routines",
    title: "Daily Routines",
    glyph: "☀️",
    chapter: "basics",
    rule: "Talk about your morning, your meals and your habits.",
    activities: [
      {
        slug: "flashcards",
        kind: "flashcards",
        title: "Flashcards",
        stepNumber: 1,
        items: {
          kind: "flashcards",
          cards: [
            { word: "alarm", definition: "A sound that wakes you up in the morning.", example: "I set my alarm for 6:30 every day." },
            { word: "commute", definition: "The trip you take to go to work or school.", example: "My commute takes about 40 minutes by bus." },
            { word: "routine", definition: "Something you do regularly, in the same way.", example: "Exercise is part of my daily routine." },
            { word: "schedule", definition: "A plan that shows when things will happen.", example: "I have a busy schedule this week." },
            { word: "habit", definition: "Something you do often, sometimes without thinking.", example: "Reading before bed is a good habit." },
            { word: "chore", definition: "A small job you do regularly at home.", example: "Doing the dishes is my least favourite chore." },
          ],
        },
      },
      {
        slug: "pronunciation",
        kind: "pronunciation",
        title: "Pronunciation",
        stepNumber: 2,
        items: {
          kind: "pronunciation",
          words: [
            { word: "alarm", phonetic: "/əˈlɑːrm/" },
            { word: "commute", phonetic: "/kəˈmjuːt/" },
            { word: "routine", phonetic: "/ruːˈtiːn/" },
            { word: "schedule", phonetic: "/ˈʃedʒuːl/" },
            { word: "habit", phonetic: "/ˈhæbɪt/" },
            { word: "chore", phonetic: "/tʃɔːr/" },
          ],
        },
      },
      {
        slug: "dictation",
        kind: "dictation",
        title: "Dictation",
        stepNumber: 3,
        items: {
          kind: "dictation",
          sentences: [
            { sentence: "I set my alarm for six thirty." },
            { sentence: "My commute takes forty minutes." },
            { sentence: "Exercise is part of my routine." },
            { sentence: "I have a busy schedule this week." },
            { sentence: "Reading before bed is a good habit." },
            { sentence: "Doing the dishes is a daily chore." },
          ],
        },
      },
      {
        slug: "comprehension",
        kind: "comprehension",
        title: "Think In English",
        stepNumber: 4,
        items: {
          kind: "comprehension",
          data: {
            passage:
              "Tom wakes up at 6:30 every morning. He drinks coffee and reads the news before his commute. He takes the bus to work, which takes about 40 minutes. After work, he goes to the gym as part of his routine. In the evening, he cooks dinner and does a few household chores. Before bed, he reads for 30 minutes — a habit he started last year. He says this routine helps him feel organised and calm.",
            questions: [
              {
                question: "What time does Tom wake up?",
                options: ["5:30", "6:30", "7:00", "6:00"],
                answer: 1,
              },
              {
                question: "How does Tom get to work?",
                options: ["By car", "By train", "By bus", "He walks"],
                answer: 2,
              },
              {
                question: "What does Tom do after work?",
                options: ["He watches TV", "He goes to the gym", "He visits friends", "He goes shopping"],
                answer: 1,
              },
              {
                question: "When did Tom start his reading habit?",
                options: ["Last month", "Two years ago", "Last year", "When he was a child"],
                answer: 2,
              },
            ],
          },
        },
      },
    ],
  },
  {
    id: "at-the-market",
    title: "At the Market",
    glyph: "🛒",
    chapter: "basics",
    rule: "Buy things, ask for prices and describe what you need.",
    activities: [
      {
        slug: "flashcards",
        kind: "flashcards",
        title: "Flashcards",
        stepNumber: 1,
        items: {
          kind: "flashcards",
          cards: [
            { word: "aisle", definition: "A path between rows of shelves in a shop.", example: "You can find bread in aisle three." },
            { word: "receipt", definition: "A piece of paper showing what you bought and paid.", example: "Keep the receipt in case you want to return it." },
            { word: "bargain", definition: "Something you buy for less than the usual price.", example: "These shoes were a real bargain." },
            { word: "cashier", definition: "The person who takes your payment at a shop.", example: "The cashier gave me the wrong change." },
            { word: "discount", definition: "A reduction in the usual price.", example: "Students get a ten per cent discount." },
            { word: "queue", definition: "A line of people waiting for something.", example: "There was a long queue at the checkout." },
          ],
        },
      },
      {
        slug: "pronunciation",
        kind: "pronunciation",
        title: "Pronunciation",
        stepNumber: 2,
        items: {
          kind: "pronunciation",
          words: [
            { word: "aisle", phonetic: "/aɪl/" },
            { word: "receipt", phonetic: "/rɪˈsiːt/" },
            { word: "bargain", phonetic: "/ˈbɑːrɡɪn/" },
            { word: "cashier", phonetic: "/kæˈʃɪər/" },
            { word: "discount", phonetic: "/ˈdɪskaʊnt/" },
            { word: "queue", phonetic: "/kjuː/" },
          ],
        },
      },
      {
        slug: "dictation",
        kind: "dictation",
        title: "Dictation",
        stepNumber: 3,
        items: {
          kind: "dictation",
          sentences: [
            { sentence: "You can find bread in aisle three." },
            { sentence: "Keep the receipt in case you return it." },
            { sentence: "These shoes were a real bargain." },
            { sentence: "The cashier gave me the wrong change." },
            { sentence: "Students get a ten per cent discount." },
            { sentence: "There was a long queue at the checkout." },
          ],
        },
      },
      {
        slug: "comprehension",
        kind: "comprehension",
        title: "Think In English",
        stepNumber: 4,
        items: {
          kind: "comprehension",
          data: {
            passage:
              "Sara goes to the market every Saturday. She always makes a list before she leaves the house. Today she needs vegetables, rice and chicken. She walks through the aisles and picks up what she needs. At the fruit stand, she finds a bargain — fresh mangoes at half price. She joins the queue at the checkout. The cashier scans her items and gives her the receipt. The total is less than she expected because of the discount on the mangoes.",
            questions: [
              {
                question: "When does Sara go to the market?",
                options: ["Every day", "Every Saturday", "Once a month", "On Sundays"],
                answer: 1,
              },
              {
                question: "What was the bargain Sara found?",
                options: ["Cheap rice", "Half-price mangoes", "Free chicken", "Discounted vegetables"],
                answer: 1,
              },
              {
                question: "Why was her total less than expected?",
                options: ["She forgot some items", "The cashier made a mistake", "The mangoes had a discount", "She used a coupon"],
                answer: 2,
              },
            ],
          },
        },
      },
    ],
  },
  {
    id: "making-friends",
    title: "Making Friends",
    glyph: "🤝",
    chapter: "social",
    rule: "Introduce yourself, ask questions and keep a conversation going.",
    activities: [
      {
        slug: "flashcards",
        kind: "flashcards",
        title: "Flashcards",
        stepNumber: 1,
        items: {
          kind: "flashcards",
          cards: [
            { word: "introduce", definition: "To tell someone your name or tell two people each other's names.", example: "Let me introduce you to my friend." },
            { word: "interests", definition: "Activities or subjects that you enjoy.", example: "We share the same interests in music." },
            { word: "conversation", definition: "A talk between two or more people.", example: "We had a great conversation about travel." },
            { word: "invitation", definition: "When someone asks you to go somewhere or do something.", example: "I got an invitation to a birthday party." },
            { word: "acquaintance", definition: "Someone you have met but do not know well.", example: "He is an acquaintance from work, not a close friend." },
            { word: "socialise", definition: "To spend time with other people for fun.", example: "She likes to socialise after class." },
          ],
        },
      },
      {
        slug: "pronunciation",
        kind: "pronunciation",
        title: "Pronunciation",
        stepNumber: 2,
        items: {
          kind: "pronunciation",
          words: [
            { word: "introduce", phonetic: "/ˌɪntrəˈdjuːs/" },
            { word: "interests", phonetic: "/ˈɪntrəsts/" },
            { word: "conversation", phonetic: "/ˌkɒnvəˈseɪʃn/" },
            { word: "invitation", phonetic: "/ˌɪnvɪˈteɪʃn/" },
            { word: "acquaintance", phonetic: "/əˈkweɪntəns/" },
            { word: "socialise", phonetic: "/ˈsəʊʃəlaɪz/" },
          ],
        },
      },
      {
        slug: "dictation",
        kind: "dictation",
        title: "Dictation",
        stepNumber: 3,
        items: {
          kind: "dictation",
          sentences: [
            { sentence: "Let me introduce you to my friend." },
            { sentence: "We share the same interests in music." },
            { sentence: "We had a great conversation about travel." },
            { sentence: "I got an invitation to a party." },
            { sentence: "He is an acquaintance from work." },
            { sentence: "She likes to socialise after class." },
          ],
        },
      },
      {
        slug: "comprehension",
        kind: "comprehension",
        title: "Think In English",
        stepNumber: 4,
        items: {
          kind: "comprehension",
          data: {
            passage:
              "Alex moved to a new city last month. He does not know many people yet, so he tries to socialise whenever he can. Last week, a colleague introduced him to a group of people who play football on Saturdays. They had a long conversation about their favourite teams. At the end, someone gave him an invitation to a barbecue this weekend. Alex was happy — he went from having zero acquaintances to a full weekend plan in one conversation.",
            questions: [
              {
                question: "Why does Alex try to socialise?",
                options: ["He is bored", "He does not know many people", "His doctor told him to", "He likes football"],
                answer: 1,
              },
              {
                question: "How did Alex meet the football group?",
                options: ["Online", "At the gym", "A colleague introduced him", "At the barbecue"],
                answer: 2,
              },
              {
                question: "What was Alex invited to?",
                options: ["A football match", "A birthday", "A barbecue", "A work meeting"],
                answer: 2,
              },
            ],
          },
        },
      },
    ],
  },
];
