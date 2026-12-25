import type { Quest } from "@/packages/shared/types";

export const DSA_QUESTS: Quest[] = [
  {
    id: "dsa-01",
    code: "D01",
    path: "dsa",
    world: 1,
    index: 1,
    title: { en: "Hello, World!", te: "హలో, వరల్డ్!", hi: "हैलो, वर्ल्ड!" },
    goal: {
      en: "Print Hello, World! to the console, exactly.",
      te: "కన్సోల్‌లో హలో, వరల్డ్! అని సరిగ్గా ముద్రించండి.",
      hi: "कंसोल पर हैलो, वर्ल्ड! बिल्कुल वैसा ही प्रिंट करें.",
    },
    concept: {
      en: "A program is a list of instructions a computer follows in order. The browser gives JavaScript one place to show text for developers: the console. console.log writes one value and moves to a new line. Text lives inside quotes, and every character matters, including the comma, the space and the exclamation mark. This quest is small on purpose. It proves your editor, your runner and your console all work before the logic gets harder.",
    },
    hint: {
      en: "Call console.log and put the exact message inside quotes between the parentheses.",
      te: "console.log ను పిలవండి మరియు కుండలీకరణాల మధ్య కోట్స్‌లో సరైన సందేశాన్ని పెట్టండి.",
      hi: "console.log बुलाएं और कोष्ठक के बीच उद्धरण में सही संदेश रखें.",
    },
    xp: 5,
    lang: "javascript",
    kind: "console",
    starter: `// Print the exact message, then run the code.
// The console shows what the player sees.

console.log("Hello there");
`,
    expectedOutput: "Hello, World!",
  },
  {
    id: "dsa-02",
    code: "D02",
    path: "dsa",
    world: 1,
    index: 2,
    title: { en: "Collect the coins", te: "నాణేలను సేకరించండి", hi: "सिक्के इकट्ठा करें" },
    goal: {
      en: "Return the sum of coins and bonus.",
      te: "కాయిన్స్ మరియు బోనస్ మొత్తాన్ని తిరిగి ఇవ్వండి.",
      hi: "सिक्कों और बोनस का योग लौटाएं.",
    },
    concept: {
      en: "A function is a named block of work. It can take inputs, called parameters, and send one result back to whoever called it. That result leaves through the return keyword. Without return, the function still does its work, but the caller receives undefined. The plus operator adds two numbers. This quest is the smallest complete function, and the missing return will be the most common mistake you meet all the way to Level 100.",
    },
    hint: {
      en: "A function sends a value back with return. Write return coins + bonus; inside the braces.",
      te: "ఫంక్షన్ విలువను return తో పంపుతుంది. బ్రేసెస్ లోపల return coins + bonus; రాయండి.",
      hi: "फंक्शन मान return से भेजता है. ब्रेस के अंदर return coins + bonus; लिखें.",
    },
    xp: 5,
    lang: "javascript",
    kind: "code",
    entry: "solve",
    signature: "solve(coins, bonus)",
    starter: `function solve(coins, bonus) {
  // Return the sum of both numbers.
  const total = coins + bonus;
}
`,
    tests: [
      { args: [3, 4], expected: 7 },
      { args: [0, 0], expected: 0 },
      { args: [10, 5], expected: 15 },
      { args: [-2, 5], expected: 3, hidden: true },
    ],
  },
  {
    id: "dsa-03",
    code: "D03",
    path: "dsa",
    world: 1,
    index: 3,
    title: { en: "The gatekeeper", te: "ద్వారపాలకుడు", hi: "द्वारपाल" },
    goal: {
      en: "Return true when level is at least 5, otherwise return false.",
      te: "లెవెల్ కనీసం 5 ఉంటే true, లేకపోతే false ఇవ్వండి.",
      hi: "लेवल कम से कम 5 हो तो true, वरना false लौटाएं.",
    },
    concept: {
      en: "A comparison asks a yes or no question. The operator >= means greater than or equal to, and it already produces a boolean, so no if statement is needed. A dungeon gate opens only when the player's level reaches the limit, and the boundary value counts as a pass. Read the requirement carefully: at least 5 includes 5 itself. Off by one errors at boundaries cause real bugs in pagination, permissions and access checks.",
    },
    hint: {
      en: "The comparison >= already gives a boolean. Return its result directly.",
      te: ">= పోలిక స్వయంగా boolean ఇస్తుంది. దాని ఫలితాన్ని నేరుగా return చేయండి.",
      hi: ">= तुलना खुद boolean देती है. उसका परिणाम सीधे return करें.",
    },
    xp: 5,
    lang: "javascript",
    kind: "code",
    entry: "solve",
    signature: "solve(level)",
    starter: `function solve(level) {
  // Return whether this player may enter the dungeon.
}
`,
    tests: [
      { args: [5], expected: true },
      { args: [4], expected: false },
      { args: [0], expected: false },
      { args: [12], expected: true },
      { args: [4.999], expected: false, hidden: true },
    ],
  },
  {
    id: "dsa-04",
    code: "D04",
    path: "dsa",
    world: 1,
    index: 4,
    title: { en: "Count your steps", te: "నీ అడుగులను లెక్కించు", hi: "अपने कदम गिनें" },
    goal: {
      en: "Return the sum of all integers from 1 through n, including n.",
      te: "1 నుండి n వరకు (n తో సహా) అన్ని పూర్ణాంకాల మొత్తం ఇవ్వండి.",
      hi: "1 से n तक (n सहित) सभी पूर्णांकों का योग लौटाएं.",
    },
    concept: {
      en: "A loop repeats work without repeating code. Start a running total at zero, then walk i from 1 to n and add each value. Because the loop ends at n, the boundary is included. Zero is an important case: with n equal to 0 the loop body never runs and the answer stays 0. Gauss found a formula for this sum, but the loop teaches the pattern you will reuse for every scan, filter and accumulation in this game.",
    },
    hint: {
      en: "Keep a total at 0. A for loop can count i from 1 to n. Return the total after the loop.",
      te: "మొత్తాన్ని 0 తో ప్రారంభించండి. for లూప్ 1 నుండి n వరకు లెక్కించగలదు. లూప్ తర్వాత return చేయండి.",
      hi: "कुल 0 से शुरू करें. for लूप 1 से n तक गिन सकता है. लूप के बाद return करें.",
    },
    xp: 5,
    lang: "javascript",
    kind: "code",
    entry: "solve",
    signature: "solve(n)",
    starter: `function solve(n) {
  // Add every step from 1 to n.
}
`,
    tests: [
      { args: [4], expected: 10 },
      { args: [1], expected: 1 },
      { args: [0], expected: 0 },
      { args: [10], expected: 55 },
      { args: [100], expected: 5050, hidden: true },
    ],
  },
  {
    id: "dsa-05",
    code: "D05",
    path: "dsa",
    world: 1,
    index: 5,
    title: { en: "Pack your bag", te: "నీ సంచిని సిద్ధం చేయి", hi: "अपना बैग भरें" },
    goal: {
      en: "Return the last item of the array. Return null when the array is empty.",
      te: "అరేలోని చివరి వస్తువును ఇవ్వండి. అరే ఖాళీగా ఉంటే null ఇవ్వండి.",
      hi: "सरणी का अंतिम आइटम लौटाएं. खाली हो तो null लौटाएं.",
    },
    concept: {
      en: "An array holds values in numbered positions, and the first position is 0. The last position is length minus one, not length. Asking for an index that does not exist gives undefined, which looks like an empty bag but is a different value. Check the length first. Empty collections cause more production errors than any other input, so handling them early becomes a habit.",
    },
    hint: {
      en: "Test the length first. The last index is items.length - 1.",
      te: "మొదట length ను పరీక్షించండి. చివరి ఇండెక్స్ items.length - 1.",
      hi: "पहले length जांचें. अंतिम इंडेक्स items.length - 1 है.",
    },
    xp: 5,
    lang: "javascript",
    kind: "code",
    entry: "solve",
    signature: "solve(items)",
    starter: `function solve(items) {
  // Return the last item, or null for an empty bag.
}
`,
    tests: [
      { args: [["key", "map"]], expected: "map" },
      { args: [[]], expected: null },
      { args: [["torch"]], expected: "torch" },
      { args: [[1, 2, 3, 4]], expected: 4, hidden: true },
    ],
  },
  {
    id: "dsa-06",
    code: "D06",
    path: "dsa",
    world: 1,
    index: 6,
    title: { en: "Valley guardian", te: "లోయ రక్షకుడు", hi: "घाटी रक्षक" },
    goal: {
      en: "Count the even numbers in a list of scores. Include zero.",
      te: "స్కోర్ల జాబితాలో సరి సంఖ్యలను లెక్కించండి. సున్నాను కూడా చేర్చండి.",
      hi: "स्कोर की सूची में सम संख्याएं गिनें. शून्य भी शामिल करें.",
    },
    concept: {
      en: "A number is even when the remainder after division by 2 is zero. The modulo operator, written with a percent sign, gives that remainder. A counter starts at 0 and grows once for each match. Zero is even and must be counted, while an empty list must score 0. This boss checks the whole first world: a loop, a condition, a counter and an edge case, all in one short function.",
    },
    hint: {
      en: "Use value % 2 === 0 to test one score. Add 1 to a counter for each match, then return the counter.",
      te: "ఒక స్కోర్ కోసం value % 2 === 0 వాడండి. ప్రతి సరిపోలికకు కౌంటర్‌కు 1 కలపండి.",
      hi: "एक स्कोर के लिए value % 2 === 0 जांचें. हर मैच पर काउंटर में 1 जोड़ें.",
    },
    xp: 5,
    boss: true,
    lang: "javascript",
    kind: "code",
    entry: "solve",
    signature: "solve(scores)",
    starter: `function solve(scores) {
  // Count the even values. Zero counts as even.
}
`,
    tests: [
      { args: [[1, 2, 4]], expected: 2 },
      { args: [[]], expected: 0 },
      { args: [[0, 3, 5, 8]], expected: 2 },
      { args: [[2, 2, 2]], expected: 3 },
      { args: [[1, 3, 5]], expected: 0, hidden: true },
      { args: [[-4, 7, 10]], expected: 2, hidden: true },
    ],
  },
  {
    id: "dsa-07",
    code: "D07",
    path: "dsa",
    world: 2,
    index: 1,
    title: { en: "Find the peak", te: "శిఖరాన్ని కనుగొనండి", hi: "शिखर खोजें" },
    goal: {
      en: "Return the largest number in a non-empty array.",
      te: "ఖాళీ కాని అరేలో అతిపెద్ద సంఖ్యను ఇవ్వండి.",
      hi: "खाली न होने वाली सरणी में सबसे बड़ी संख्या लौटाएं.",
    },
    concept: {
      en: "A scan compares each value against the best value so far. Start with the first element, not with zero, because all values may be negative. Negative numbers are the classic counterexample here: a zero start would wrongly win. This single pass is O(n) time and O(1) extra space, and it is the base for many later algorithms.",
    },
    hint: {
      en: "Start with the first element. Replace the best only when the new value is larger.",
      te: "మొదటి మూలకంతో ప్రారంభించండి. కొత్త విలువ పెద్దగా ఉంటే మాత్రమే best ను మార్చండి.",
      hi: "पहले तत्व से शुरू करें. नया मान बड़ा हो तभी best बदलें.",
    },
    xp: 5,
    lang: "javascript",
    kind: "code",
    entry: "solve",
    signature: "solve(values)",
    starter: `function solve(values) {
  // Return the maximum value.
}
`,
    tests: [
      { args: [[5, 8, 1]], expected: 8 },
      { args: [[-3, -9, -1]], expected: -1 },
      { args: [[7]], expected: 7 },
      { args: [[2, 2, 5]], expected: 5, hidden: true },
    ],
  },
  {
    id: "dsa-08",
    code: "D08",
    path: "dsa",
    world: 2,
    index: 2,
    title: { en: "Mirror message", te: "అద్దపు సందేశం", hi: "दर्पण संदेश" },
    goal: {
      en: "Reverse an ASCII string and return the result.",
      te: "ASCII స్ట్రింగ్‌ను తిరగరాసి ఇవ్వండి.",
      hi: "ASCII स्ट्रिंग को उलटकर लौटाएं.",
    },
    concept: {
      en: "Strings look simple but hide two ideas: position and copying. JavaScript strings cannot be changed in place, so a reverse builds a new string. You can walk from the end and append each character, or split into an array, reverse it and join it back with no separator. The separator matters: joining with a space would break the message.",
    },
    hint: {
      en: "Walk from the last character to the first, or use split, reverse and join.",
      te: "చివరి అక్షరం నుండి మొదటి దాని వరకు వెళ్లండి, లేదా split, reverse, join వాడండి.",
      hi: "अंतिम अक्षर से पहले तक जाएं, या split, reverse और join उपयोग करें.",
    },
    xp: 5,
    lang: "javascript",
    kind: "code",
    entry: "solve",
    signature: "solve(text)",
    starter: `function solve(text) {
  // Return the reversed text.
}
`,
    tests: [
      { args: ["fox"], expected: "xof" },
      { args: [""], expected: "" },
      { args: ["ab"], expected: "ba" },
      { args: ["a b"], expected: "b a", hidden: true },
    ],
  },
  {
    id: "dsa-09",
    code: "D09",
    path: "dsa",
    world: 2,
    index: 3,
    title: { en: "Twin pointers", te: "జంట సూచికలు", hi: "जुड़वां सूचक" },
    goal: {
      en: "Return true for a case sensitive palindrome. The empty string counts as a palindrome.",
      te: "కేస్ సెన్సిటివ్ పాలిండ్రోమ్ అయితే true ఇవ్వండి. ఖాళీ స్ట్రింగ్ కూడా పాలిండ్రోమ్.",
      hi: "केस संवेदी पैलिंड्रोम के लिए true लौटाएं. खाली स्ट्रिंग भी पैलिंड्रोम है.",
    },
    concept: {
      en: "Two pointers move from both ends toward the middle. While the characters match, step inward; the moment they differ, stop and return false. This is faster than reversing the string because it needs no copy and can stop early. Case sensitive means Level with a capital L is not equal to level. Empty and single character strings pass without any comparison.",
    },
    hint: {
      en: "Start one index at 0 and one at the end. Move both inward while the characters match.",
      te: "ఒక ఇండెక్స్ 0 వద్ద, మరొకటి చివరలో. అక్షరాలు సరిపోతుంటే రెండింటిని లోపలికి కదిలించండి.",
      hi: "एक इंडेक्स 0 पर, दूसरा अंत में. अक्षर मिलते रहें तो दोनों को अंदर बढ़ाएं.",
    },
    xp: 5,
    lang: "javascript",
    kind: "code",
    entry: "solve",
    signature: "solve(text)",
    starter: `function solve(text) {
  // Return true when text reads the same both ways.
}
`,
    tests: [
      { args: ["level"], expected: true },
      { args: [""], expected: true },
      { args: ["Level"], expected: false },
      { args: ["ab"], expected: false, hidden: true },
      { args: ["a"], expected: true, hidden: true },
    ],
  },
  {
    id: "dsa-10",
    code: "D10",
    path: "dsa",
    world: 2,
    index: 4,
    title: { en: "Running totals", te: "నడుస్తున్న మొత్తాలు", hi: "चलते योग" },
    goal: {
      en: "Return an array of cumulative sums, one entry per input value.",
      te: "ప్రతి ఇన్‌పుట్ విలువకు సంచిత మొత్తంతో అరే ఇవ్వండి.",
      hi: "हर इनपुट मान के लिए संचयी योग वाली सरणी लौटाएं.",
    },
    concept: {
      en: "A cumulative sum keeps one running value and writes it after each step. For [2, 5, -3] the results are 2, then 7, then 4. The third answer combines all three inputs. This pattern powers scores, balance histories and range queries. Build a new array instead of editing the input, so the caller keeps its data.",
    },
    hint: {
      en: "Keep a running sum. Push it into a new array after adding each value.",
      te: "నడుస్తున్న మొత్తాన్ని ఉంచండి. ప్రతి విలువను కలిపిన తర్వాత కొత్త అరేలో చేర్చండి.",
      hi: "चलता योग रखें. हर मान जोड़ने के बाद नई सरणी में जोड़ें.",
    },
    xp: 5,
    lang: "javascript",
    kind: "code",
    entry: "solve",
    signature: "solve(values)",
    starter: `function solve(values) {
  // Return the running totals.
}
`,
    tests: [
      { args: [[2, 5, -3]], expected: [2, 7, 4] },
      { args: [[]], expected: [] },
      { args: [[1]], expected: [1] },
      { args: [[-1, -1]], expected: [-1, -2], hidden: true },
    ],
  },
  {
    id: "dsa-11",
    code: "D11",
    path: "dsa",
    world: 2,
    index: 5,
    title: { en: "Sliding window", te: "జారే విండో", hi: "सरकती खिड़की" },
    goal: {
      en: "Return the largest sum of k consecutive values. The window always fits and k is positive.",
      te: "k వరుస విలువల అతిపెద్ద మొత్తాన్ని ఇవ్వండి. విండో ఎప్పుడూ సరిపోతుంది.",
      hi: "k लगातार मानों का सबसे बड़ा योग लौटाएं. विंडो हमेशा फिट होती है.",
    },
    concept: {
      en: "A sliding window avoids adding the same numbers twice. Sum the first k values once, then move the window one place: add the value that enters and subtract the value that leaves. Each step costs one addition and one subtraction, so the whole scan is O(n) instead of O(n times k). Keep the best sum seen so far.",
    },
    hint: {
      en: "Sum the first k values. Then slide: add the arriving value and subtract the leaving one.",
      te: "మొదటి k విలువలను కలపండి. తర్వాత జరపండి: కొత్త విలువ కలపండి, వెళ్లిన విలువ తీసివేయండి.",
      hi: "पहले k मान जोड़ें. फिर सरकाएं: आने वाला जोड़ें, जाने वाला घटाएं.",
    },
    xp: 5,
    lang: "javascript",
    kind: "code",
    entry: "solve",
    signature: "solve(values, k)",
    starter: `function solve(values, k) {
  // Return the largest sum of any k consecutive values.
}
`,
    tests: [
      { args: [[1, 3, 2, 5], 2], expected: 7 },
      { args: [[1, 2, 3], 3], expected: 6 },
      { args: [[-1, -2], 1], expected: -1 },
      { args: [[4, 4, 4], 2], expected: 8, hidden: true },
    ],
  },
  {
    id: "dsa-12",
    code: "D12",
    path: "dsa",
    world: 2,
    index: 6,
    title: { en: "Pair of keys", te: "తాళాల జోడీ", hi: "चाबियों की जोड़ी" },
    goal: {
      en: "Return two distinct indices whose values add to target, smaller index first. Return an empty array when no pair exists. At most one pair exists.",
      te: "విలువల మొత్తం target అయ్యే రెండు వేర్వేరు ఇండెక్స్‌లను ఇవ్వండి, చిన్నది ముందు. జోడీ లేకపోతే ఖాళీ అరే.",
      hi: "दो अलग इंडेक्स लौटाएं जिनके मान target बनते हैं, छोटा पहले. जोड़ी न हो तो खाली सरणी.",
    },
    concept: {
      en: "The slow way checks every pair, which is O(n squared). A map remembers each value you have already seen with its index. Before saving the current value, ask for target minus that value. One pass is enough, because the answer pair meets in the middle of the scan. Store the value only after the lookup, or one item may pair with itself.",
    },
    hint: {
      en: "For each value, look for target minus value in a map of earlier values. Save the current value after the lookup.",
      te: "ప్రతి విలువకు, ముందున్న విలువల మ్యాప్‌లో target - value వెతకండి. తర్వాత ప్రస్తుత విలువను దాచండి.",
      hi: "हर मान के लिए पुराने मानों के map में target - value खोजें. फिर मौजूदा मान सहेजें.",
    },
    xp: 5,
    boss: true,
    lang: "javascript",
    kind: "code",
    entry: "solve",
    signature: "solve(values, target)",
    starter: `function solve(values, target) {
  // Return the indices of the two values that add up to target.
}
`,
    tests: [
      { args: [[3, 1, 5], 6], expected: [1, 2] },
      { args: [[1, 2], 3], expected: [0, 1] },
      { args: [[1, 1, 1], 5], expected: [] },
      { args: [[2, 7, 11, 15], 9], expected: [0, 1], hidden: true },
      { args: [[0, 4, 3, 0], 0], expected: [0, 3], hidden: true },
    ],
  },
];
