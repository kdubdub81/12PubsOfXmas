// Quiz questions — Ireland general knowledge.
// Each question: q = question text, o = four options (A, B, C, D), a = index of the correct option (0 = A, 1 = B, 2 = C, 3 = D).
// Edit freely. Add more rounds by adding another entry to ROUNDS.

export const ROUNDS = {
  1: {
    title: "Ireland Quiz",
    questions: [
      { q: "How many counties are there on the island of Ireland (north and south combined)?",
        o: ["26", "28", "32", "36"], a: 2 },
      { q: "What is the longest river in Ireland?",
        o: ["The Liffey", "The Shannon", "The Boyne", "The Lee"], a: 1 },
      { q: "Roughly what was the population of the Republic of Ireland in 2026?",
        o: ["About 3.5 million", "About 4.5 million", "About 5.5 million", "About 6.5 million"], a: 2 },
      { q: "In what year did the Easter Rising take place in Dublin?",
        o: ["1798", "1916", "1922", "1949"], a: 1 },
      { q: "Which symbol appears on Irish euro coins?",
        o: ["A shamrock", "A Celtic cross", "A harp", "A salmon"], a: 2 },
      { q: "In 1759 Arthur Guinness signed a lease on the St James's Gate brewery. How many years was it for?",
        o: ["99 years", "999 years", "5,000 years", "9,000 years"], a: 3 },
      { q: "The Book of Kells is on display at which Dublin institution?",
        o: ["Trinity College", "Dublin Castle", "The National Gallery", "Christ Church Cathedral"], a: 0 },
      { q: "How tall is Carrauntoohil, Ireland's highest mountain?",
        o: ["752 m", "1,038 m", "1,345 m", "1,610 m"], a: 1 },
      { q: "What is the Irish title for the head of government?",
        o: ["Tánaiste", "Uachtarán", "Ceann Comhairle", "Taoiseach"], a: 3 },
      { q: "Croke Park, home of Gaelic games, holds roughly how many spectators?",
        o: ["About 42,000", "About 62,000", "About 82,000", "About 102,000"], a: 2 },
      { q: "How many times has Ireland won the Eurovision Song Contest?",
        o: ["3", "5", "7", "9"], a: 2 },
      { q: "What is the order of colours on the Irish flag, starting from the flagpole?",
        o: ["Orange, white, green", "Green, white, orange", "Green, orange, white", "White, green, orange"], a: 1 },
      { q: "Before the Great Famine, the 1841 census counted roughly how many people on the island of Ireland?",
        o: ["About 2 million", "About 4 million", "About 6 million", "About 8 million"], a: 3 },
      { q: "Which Irish writer wrote the novel 'Ulysses'?",
        o: ["Oscar Wilde", "Samuel Beckett", "James Joyce", "W.B. Yeats"], a: 2 },
      { q: "The Spire on Dublin's O'Connell Street is roughly how tall?",
        o: ["60 m", "90 m", "120 m", "150 m"], a: 2 },
      { q: "Who was the first President of Ireland?",
        o: ["Éamon de Valera", "Douglas Hyde", "Michael Collins", "Seán T. O'Kelly"], a: 1 },
      { q: "In what year did Ireland join the European Economic Community (now the EU)?",
        o: ["1957", "1973", "1986", "1995"], a: 1 },
      { q: "The Cliffs of Moher are in which county?",
        o: ["Kerry", "Galway", "Donegal", "Clare"], a: 3 },
      { q: "The Wild Atlantic Way coastal touring route is roughly how long?",
        o: ["About 900 km", "About 1,500 km", "About 2,500 km", "About 4,000 km"], a: 2 },
      { q: "In which city on the island of Ireland was the Titanic built?",
        o: ["Cork", "Dublin", "Belfast", "Derry"], a: 2 },
    ],
  },
  // Final quiz: no questions to write. Players put the pubs in order, using the real names
  // the admin enters during the day (admin page → Pubs → "Real name").
  2: { title: "Name the Pubs", type: "order" },
};
