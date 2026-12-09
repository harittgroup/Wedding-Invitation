/* Gallery settings. Media comes from index.json (built from the Drive folder). */
window.GALLERY = {
  couple: "Pulkit & Varsha",
  date: "2 December 2026",
  place: "Bharatpur",
  cover: "1XBgJpXNFGHe5D5WhIy176fuQysT2E_Rp",   // Drive file id of the cover photo
  faces: { groom: ["1XBgJpXNFGHe5D5WhIy176fuQysT2E_Rp", 1], bride: ["1XBgJpXNFGHe5D5WhIy176fuQysT2E_Rp", 0] },   // reference photo + face number for the couple
  skip: [],             // time windows kept out of the album, e.g. [["2026-12-01T05:00", "2026-12-02T05:00"]]
  occasions: [          // from/to are IST wall-clock times; photos are placed by when they were taken
    { id: "haldi",   name: "Haldi & Mehndi", line: "Turmeric, henna and a lot of laughter", from: "2026-11-29T05:00", to: "2026-11-30T05:00", cover: null, tone: [43, 78] },
    { id: "bhaat",   name: "Bhaat",          line: "The morning the family arrived with blessings", from: "2026-11-30T05:00", to: "2026-11-30T15:00", cover: null, tone: [32, 70] },
    { id: "lagan",   name: "Lagan",          line: "Blessings before the big day",          from: "2026-11-30T15:00", to: "2026-12-01T05:00", cover: null, tone: [24, 62] },
    { id: "wedding", name: "Wedding",        line: "Seven vows, two families, one story",   from: "2026-12-02T05:00", to: "2026-12-04T05:00", cover: null, tone: [350, 52] },
    { id: "sangeet", name: "Sangeet",        line: "The night everyone danced",             from: "2026-12-04T05:00", to: "2026-12-06T05:00", cover: null, tone: [322, 30] },
    { id: "anniversary", name: "Anniversary", line: "1 December, Mom and Dad's anniversary", from: "2026-12-01T05:00", to: "2026-12-02T05:00", cover: null, tone: [12, 45] }
  ]
};
