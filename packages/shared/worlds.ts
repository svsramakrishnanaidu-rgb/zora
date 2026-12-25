import type { Path, World } from "@/packages/shared/types";

export const WORLDS: World[] = [
  {
    id: 1,
    path: "dsa",
    name: "Syntax Valley",
    tagline: {
      en: "Values, decisions, loops and functions. The first spark of logic.",
      te: "విలువలు, నిర్ణయాలు, లూప్‌లు మరియు ఫంక్షన్‌లు. తర్కం మొదటి మెరుపు.",
      hi: "मान, निर्णय, लूप और फंक्शन. तर्क की पहली चिंगारी.",
    },
    boss: "The Syntax Guardian",
    accent: "#00bfff",
    quests: ["D01", "D02", "D03", "D04", "D05", "D06"],
  },
  {
    id: 2,
    path: "dsa",
    name: "Array Woods",
    tagline: {
      en: "Scan, pair, accumulate. Two indices are stronger than one.",
      te: "స్కాన్, జోడి, సంచయం. రెండు సూచికలు ఒకటి కంటే బలమైనవి.",
      hi: "स्कैन, जोड़ी, संचय. दो सूचकांक एक से मजबूत होते हैं.",
    },
    boss: "The Pair Warden",
    accent: "#00f5ff",
    quests: ["D07", "D08", "D09", "D10", "D11", "D12"],
  },
  {
    id: 3,
    path: "dsa",
    name: "Search Summit",
    tagline: {
      en: "Order makes speed possible. Find the boundary, not the item.",
      te: "క్రమం వేగాన్ని ఇస్తుంది. వస్తువు కాదు, హద్దును కనుగొనండి.",
      hi: "क्रम गति देता है. वस्तु नहीं, सीमा खोजें.",
    },
    boss: "The Bound Sentinel",
    accent: "#8b5cf6",
    quests: ["D13", "D14", "D15", "D16", "D17", "D18"],
  },
  {
    id: 4,
    path: "dsa",
    name: "Structure Keep",
    tagline: {
      en: "Pick the structure that matches how the data is used.",
      te: "డేటా ఎలా ఉపయోగించబడుతుందో అలాంటి నిర్మాణాన్ని ఎంచుకోండి.",
      hi: "डेटा जैसे उपयोग होता है वैसा ढांचा चुनें.",
    },
    boss: "The Structure Titan",
    accent: "#ffd166",
    quests: ["D19", "D20", "D21", "D22", "D23", "D24"],
  },
  {
    id: 5,
    path: "dsa",
    name: "Graph Highlands",
    tagline: {
      en: "Recursion, trees and neighbours. Mark what you have seen.",
      te: "రికర్షన్, ట్రీలు మరియు పొరుగువారు. చూసినదాన్ని గుర్తించండి.",
      hi: "रिकर्सन, ट्री और पड़ोसी. जो देखा उसे चिह्नित करें.",
    },
    boss: "The Network Dragon",
    accent: "#22c55e",
    quests: ["D25", "D26", "D27", "D28", "D29", "D30"],
  },
  {
    id: 6,
    path: "dsa",
    name: "Strategy Citadel",
    tagline: {
      en: "Bits, heaps, greed and dynamic programming. Justify every base case.",
      te: "బిట్స్, హీప్స్, గ్రీడీ మరియు డైనమిక్ ప్రోగ్రామింగ్. ప్రతి బేస్ కేసును వివరించండి.",
      hi: "बिट, हीप, ग्रीडी और डायनामिक प्रोग्रामिंग. हर बेस केस समझाएं.",
    },
    boss: "The Algorithm Monarch",
    accent: "#ef4444",
    quests: ["D31", "D32", "D33", "D34", "D35", "D36"],
  },
  {
    id: 1,
    path: "fullstack",
    name: "Markup Meadow",
    tagline: {
      en: "Build the visible page with semantic HTML that everyone can use.",
      te: "అందరూ ఉపయోగించగల అర్థవంతమైన HTML తో కనిపించే పేజీని నిర్మించండి.",
      hi: "सबके लिए उपयोगी सेमांटिक HTML से दिखने वाला पेज बनाएं.",
    },
    boss: "The Markup Warden",
    accent: "#00bfff",
    quests: ["W01", "W02", "W03", "W04", "W05", "W06"],
  },
  {
    id: 2,
    path: "fullstack",
    name: "Style Springs",
    tagline: {
      en: "Colour, space, corners and layout. Measure what the browser computes.",
      te: "రంగు, స్థలం, మూలలు మరియు లేఅవుట్. బ్రౌజర్ లెక్కించేది కొలవండి.",
      hi: "रंग, जगह, कोने और लेआउट. ब्राउज़र जो गणना करता है उसे मापें.",
    },
    boss: "The Style Sentinel",
    accent: "#8b5cf6",
    quests: ["W07", "W08", "W09", "W10", "W11", "W12"],
  },
  {
    id: 3,
    path: "fullstack",
    name: "Script Harbor",
    tagline: {
      en: "Make the page react. Events call functions, functions return state.",
      te: "పేజీ స్పందించేలా చేయండి. ఈవెంట్లు ఫంక్షన్‌లను పిలుస్తాయి.",
      hi: "पेज को प्रतिक्रिया देना सिखाएं. इवेंट फंक्शन बुलाते हैं.",
    },
    boss: "The Script Warden",
    accent: "#00f5ff",
    quests: ["W13", "W14", "W15", "W16", "W17", "W18"],
  },
  {
    id: 4,
    path: "fullstack",
    name: "Data Ridge",
    tagline: {
      en: "Transform records into views. JSON, filters, pages and lookup.",
      te: "రికార్డులను వ్యూలుగా మార్చండి. JSON, ఫిల్టర్లు, పేజీలు.",
      hi: "रिकॉर्ड को व्यू में बदलें. JSON, फ़िल्टर, पेज और लुकअप.",
    },
    boss: "The Data Titan",
    accent: "#ffd166",
    quests: ["W19", "W20", "W21", "W22", "W23", "W24"],
  },
  {
    id: 5,
    path: "fullstack",
    name: "API Outpost",
    tagline: {
      en: "Routes, validation, status codes and owner checks.",
      te: "రూట్లు, వాలిడేషన్, స్టేటస్ కోడ్‌లు మరియు యజమాని తనిఖీలు.",
      hi: "रूट, वैलिडेशन, स्टेटस कोड और मालिक जांच.",
    },
    boss: "The Gateway Beast",
    accent: "#22c55e",
    quests: ["W25", "W26", "W27", "W28", "W29", "W30"],
  },
  {
    id: 6,
    path: "fullstack",
    name: "Launch Castle",
    tagline: {
      en: "Ship the working board: search, rank, join and export.",
      te: "పనిచేసే బోర్డును పంపండి: శోధన, ర్యాంక్, జాయిన్.",
      hi: "काम करने वाला बोर्ड भेजें: खोज, रैंक, जॉइन.",
    },
    boss: "The Launch Sovereign",
    accent: "#ef4444",
    quests: ["W31", "W32", "W33", "W34", "W35", "W36"],
  },
];

export const WORLD_NAMES: Record<Path, string[]> = {
  dsa: ["Syntax Valley", "Array Woods", "Search Summit", "Structure Keep", "Graph Highlands", "Strategy Citadel"],
  fullstack: ["Markup Meadow", "Style Springs", "Script Harbor", "Data Ridge", "API Outpost", "Launch Castle"],
};

export function worldFor(path: Path, id: number): World | undefined {
  return WORLDS.find((w) => w.path === path && w.id === id);
}

export const RANKS = [
  { level: 0, name: "Unawakened", short: "0" },
  { level: 1, name: "E Rank", short: "E" },
  { level: 11, name: "D Rank", short: "D" },
  { level: 21, name: "C Rank", short: "C" },
  { level: 36, name: "B Rank", short: "B" },
  { level: 51, name: "A Rank", short: "A" },
  { level: 66, name: "S Rank", short: "S" },
  { level: 81, name: "SS Rank", short: "SS" },
  { level: 91, name: "SSS Rank", short: "SSS" },
  { level: 100, name: "Sovereign Developer", short: "Sovereign" },
];

export function rankFor(level: number): { name: string; short: string } {
  let found = RANKS[0];
  for (const r of RANKS) if (level >= r.level) found = r;
  return { name: found.name, short: found.short };
}
