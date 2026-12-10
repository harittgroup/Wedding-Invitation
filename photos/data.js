/* Gallery settings. Media comes from index.json (built from the Drive folder). */
window.GALLERY = {
  couple: "Pulkit & Varsha",
  date: "2 December 2026",
  place: "Bharatpur",
  cover: "1XBgJpXNFGHe5D5WhIy176fuQysT2E_Rp",   // Drive file id of the cover photo
  artLive: true,
  // Friends show after the family in People (Harsh, Dec 10); any new name goes before them.
  friends: ['Harsh', 'Shiv', 'Yash', 'Rishi', 'Ajay', 'Priyanshu'],
  arcLive: true,
  art: { both: "IMG_1341.JPG", occ: { haldi: ["NTEF6341.jpg", "IMG_0075.JPG"], bhaat: ["IMG_0455.JPG", "BVID5003.jpg"], lagan: ["IMG_0552.JPG", "IMG_0495.JPG"], wedding: ["IMG_1341.JPG", "IMG_1345.JPG"], sangeet: ["IMG_1592.JPG", "IMG_1597.JPG"], anniversary: ["KBXT4132.JPG", "KGUP9874.JPG"] } }, // default banner, card (owner picks on photos/choose override)
  faces: { groom: ["1XBgJpXNFGHe5D5WhIy176fuQysT2E_Rp", 1], bride: ["1XBgJpXNFGHe5D5WhIy176fuQysT2E_Rp", 0] },   // reference photo + face number for the couple
  skip: [],             // time windows kept out of the album, e.g. [["2026-12-01T05:00", "2026-12-02T05:00"]]
  occasions: [          // from/to are IST wall-clock times; photos are placed by when they were taken
    { id: "haldi",   name: "Haldi & Mehndi", line: "Turmeric, henna and a lot of laughter", from: "2026-11-29T05:00", to: "2026-11-30T05:00", cover: null, tone: [43, 78], theme: { deep: "#3a2406", acc: "#c48a12", tint: "#fbf0d6" } },
    { id: "bhaat",   name: "Bhaat",          line: "The morning the family arrived with blessings", from: "2026-11-30T05:00", to: "2026-11-30T15:00", cover: null, tone: [32, 70], theme: { deep: "#3b1a08", acc: "#b5622a", tint: "#f9e9d8" } },
    { id: "lagan",   name: "Lagan",          line: "Blessings before the big day",          from: "2026-11-30T15:00", to: "2026-12-01T05:00", cover: null, tone: [24, 62], theme: { deep: "#3d0b0b", acc: "#b0281f", tint: "#f9e3de" } },
    { id: "anniversary", name: "Anniversary", line: "1 December, Mom and Dad's anniversary", from: "2026-12-01T05:00", to: "2026-12-02T05:00", cover: null, tone: [12, 45], theme: { deep: "#2f0f14", acc: "#b0465b", tint: "#f8e4e8" } },
    { id: "wedding", name: "Wedding",        line: "Seven vows, two families, one story",   from: "2026-12-02T05:00", to: "2026-12-04T05:00", cover: null, tone: [350, 52], theme: { deep: "#2a0d14", acc: "#7a1a2c", tint: "#f6e5e1" } },
    { id: "sangeet", name: "Sangeet",        line: "The night everyone danced",             from: "2026-12-04T05:00", to: "2026-12-06T05:00", cover: null, tone: [322, 30], theme: { deep: "#1f0f30", acc: "#6c3fa2", tint: "#efe5f7" } }
  ]
};
