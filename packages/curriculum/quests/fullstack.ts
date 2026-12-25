import type { Quest } from "@/packages/shared/types";

export const FULLSTACK_QUESTS: Quest[] = [
  {
    id: "fs-01",
    code: "W01",
    path: "fullstack",
    world: 1,
    index: 1,
    title: { en: "Your first page", te: "నీ మొదటి పేజీ", hi: "आपका पहला पेज" },
    goal: {
      en: "Create an h1 heading that says Quest Board.",
      te: "Quest Board అనే h1 శీర్షికను సృష్టించండి.",
      hi: "Quest Board कहने वाली h1 हेडिंग बनाएं.",
    },
    concept: {
      en: "HTML describes the meaning of content. The h1 element is the page's main heading, and a screen reader reads it first. Tags wrap content: they open with <h1> and close with </h1>. Browsers turn this structure into the visible page. If you forget the closing tag, the browser guesses where the element ends, and the guess is often wrong.",
    },
    hint: {
      en: "A heading opens with <h1> and closes with </h1>. Put the text between them.",
      te: "శీర్షిక <h1> తో మొదలై </h1> తో ముగుస్తుంది. టెక్స్ట్ మధ్యలో పెట్టండి.",
      hi: "हेडिंग <h1> से खुलती है और </h1> से बंद होती है. टेक्स्ट बीच में रखें.",
    },
    xp: 5,
    lang: "html",
    kind: "markup",
    starter: `<main>
  Could this be a heading?
</main>
`,
    checks: [{ selector: "h1", text: "Quest Board" }],
  },
  {
    id: "fs-02",
    code: "W02",
    path: "fullstack",
    world: 1,
    index: 2,
    title: { en: "Add a subtitle", te: "ఉపశీర్షిక జోడించండి", hi: "उपशीर्षक जोड़ें" },
    goal: {
      en: "Keep the heading and add a paragraph that says Choose a quest. Include the period.",
      te: "శీర్షికను ఉంచి, Choose a quest. అనే పేరాగ్రాఫ్ జోడించండి. చుక్క కూడా ఉండాలి.",
      hi: "हेडिंग रखें और Choose a quest. कहने वाला पैराग्राफ जोड़ें. बिंदु भी रखें.",
    },
    concept: {
      en: "A paragraph carries running text, and the browser adds space above and below it. The p element is a block, so it starts on a new line. Small punctuation details matter in this game because the checker compares the rendered text, not your intentions.",
    },
    hint: {
      en: "Add a p element below the heading and put the sentence inside it.",
      te: "శీర్షిక కింద p మూలకాన్ని జోడించి వాక్యాన్ని లోపల పెట్టండి.",
      hi: "हेडिंग के नीचे p एलिमेंट जोड़ें और वाक्य अंदर रखें.",
    },
    xp: 5,
    lang: "html",
    kind: "markup",
    starter: `<h1>Quest Board</h1>
`,
    checks: [
      { selector: "h1", text: "Quest Board" },
      { selector: "p", text: "Choose a quest." },
    ],
  },
  {
    id: "fs-03",
    code: "W03",
    path: "fullstack",
    world: 1,
    index: 3,
    title: { en: "Build a list", te: "జాబితా నిర్మించండి", hi: "सूची बनाएं" },
    goal: {
      en: "Create an unordered list with two items, Learn and Build, in that order.",
      te: "Learn మరియు Build అనే రెండు అంశాలతో క్రమం లేని జాబితా సృష్టించండి.",
      hi: "Learn और Build, इसी क्रम में, दो आइटम वाली अनियत सूची बनाएं.",
    },
    concept: {
      en: "A list is structure the browser and screen readers understand. The ul element means the order does not matter, and each li is one item. Use ol instead when the order carries meaning, such as steps. Lists also give you free bullet points and indentation without extra styling.",
    },
    hint: {
      en: "Each li belongs inside the ul. Close every tag.",
      te: "ప్రతి li తప్పనిసరిగా ul లోపల ఉండాలి. ప్రతి ట్యాగ్ మూసివేయండి.",
      hi: "हर li ul के अंदर होना चाहिए. हर टैग बंद करें.",
    },
    xp: 5,
    lang: "html",
    kind: "markup",
    starter: `<h2>Today</h2>

<ul>
</ul>
`,
    checks: [
      { selector: "ul li", count: 2, texts: ["Learn", "Build"] },
    ],
  },
  {
    id: "fs-04",
    code: "W04",
    path: "fullstack",
    world: 1,
    index: 4,
    title: { en: "Jump link", te: "జంప్ లింక్", hi: "जंप लिंक" },
    goal: {
      en: "Make a link labeled Start that jumps to the element with id board.",
      te: "id board ఉన్న మూలకానికి వెళ్లే Start లింక్ చేయండి.",
      hi: "id board वाले एलिमेंट पर जाने वाला Start लिंक बनाएं.",
    },
    concept: {
      en: "A link has two parts: the text people read and the destination in href. A hash destination, such as #board, moves to the element that owns that id on the same page. This is how skip links help keyboard users jump past long menus, and it is the simplest form of browser navigation.",
    },
    hint: {
      en: "Use an anchor with href pointing to a hash fragment. Give the target element that id.",
      te: "href లో # ఫ్రాగ్మెంట్ ఉన్న anchor వాడండి. లక్ష్య మూలకానికి ఆ id ఇవ్వండి.",
      hi: "href में # फ्रैगमेंट वाला anchor उपयोग करें. लक्ष्य एलिमेंट को वह id दें.",
    },
    xp: 5,
    lang: "html",
    kind: "markup",
    starter: `<nav>
  <a>Start</a>
</nav>

<section>
  Quests
</section>
`,
    checks: [
      { selector: "a", text: "Start", attr: ["href", "#board"] },
      { selector: "#board" },
    ],
  },
  {
    id: "fs-05",
    code: "W05",
    path: "fullstack",
    world: 1,
    index: 5,
    title: { en: "Name the field", te: "ఫీల్డ్‌కు పేరు పెట్టండి", hi: "फ़ील्ड का नाम दें" },
    goal: {
      en: "Add a visible label named Quest for the input with id quest.",
      te: "id quest ఉన్న ఇన్‌పుట్‌కు Quest అనే కనిపించే లేబుల్ జోడించండి.",
      hi: "id quest वाले इनपुट के लिए Quest नाम वाला दिखने वाला लेबल जोड़ें.",
    },
    concept: {
      en: "A placeholder disappears when someone types, so it cannot be the only label. The label element stays visible, and its for attribute must match the input id, which links the two. Screen readers then announce the field name, and clicking the label focuses the input. This one attribute is the difference between a usable form and a mystery box.",
    },
    hint: {
      en: "A label uses a for attribute equal to the input id.",
      te: "label లో for అట్రిబ్యూట్ ఇన్‌పుట్ id కి సమానంగా ఉండాలి.",
      hi: "label का for एट्रिब्यूट इनपुट id के बराबर होना चाहिए.",
    },
    xp: 5,
    lang: "html",
    kind: "markup",
    starter: `<form>
  <span>Quest</span>
  <input id="quest">
</form>
`,
    checks: [
      { selector: "label", text: "Quest", attr: ["for", "quest"] },
      { selector: "input#quest" },
    ],
  },
  {
    id: "fs-06",
    code: "W06",
    path: "fullstack",
    world: 1,
    index: 6,
    title: { en: "The entry form", te: "ప్రవేశ ఫారం", hi: "एंट्री फ़ॉर्म" },
    goal: {
      en: "Build a form with a required text input named task and a submit button labeled Add.",
      te: "name task ఉన్న అవసరమైన టెక్స్ట్ ఇన్‌పుట్ మరియు Add అనే సబ్మిట్ బటన్ ఉన్న ఫారం చేయండి.",
      hi: "name task वाला आवश्यक टेक्स्ट इनपुट और Add लिखा सबमिट बटन वाला फ़ॉर्म बनाएं.",
    },
    concept: {
      en: "A form groups fields that travel together. The name attribute becomes the key when the data is submitted, so a field without a name is invisible to the server. required lets the browser block an empty submit before any code runs. A button inside a form submits by default, and type submit makes that purpose clear. This boss is the same structure real task boards use.",
    },
    hint: {
      en: "Use a form, a label and a text input with name and required, then a button with type submit.",
      te: "form, label, name మరియు required ఉన్న టెక్స్ట్ ఇన్‌పుట్, తర్వాత type submit బటన్ వాడండి.",
      hi: "form, label, name और required वाला टेक्स्ट इनपुट, फिर type submit बटन उपयोग करें.",
    },
    xp: 5,
    boss: true,
    lang: "html",
    kind: "markup",
    starter: `<form>
  <input id="task">
  <button>Add</button>
</form>
`,
    checks: [
      { selector: "form" },
      { selector: "form input#task", attr: ["name", "task"] },
      { selector: "form input#task", attr: ["required", "*"] },
      { selector: "form input#task", attr: ["type", "text"] },
      { selector: "form button", text: "Add", attr: ["type", "submit"] },
    ],
  },
  {
    id: "fs-07",
    code: "W07",
    path: "fullstack",
    world: 2,
    index: 1,
    title: { en: "Royal ink", te: "రాజ నీలం", hi: "शाही स्याही" },
    goal: {
      en: "Set the article text color to #6633cc.",
      te: "ఆర్టికల్ టెక్స్ట్ రంగును #6633cc గా పెట్టండి.",
      hi: "आर्टिकल का टेक्स्ट रंग #6633cc करें.",
    },
    concept: {
      en: "CSS rules choose elements with selectors and then set properties. A type selector such as article matches every article on the page. Color sets the text colour and inherits into children, so the heading and paragraph both change. The browser stores the final value as rgb, which is why the checker compares the computed colour, not your source text.",
    },
    hint: {
      en: "Write a rule for the article selector and set its color property to the hex value.",
      te: "article సెలెక్టర్ కోసం రూల్ రాసి color ప్రాపర్టీకి హెక్స్ విలువ ఇవ్వండి.",
      hi: "article सेलेक्टर के लिए नियम लिखें और color प्रॉपर्टी को हेक्स मान दें.",
    },
    xp: 5,
    lang: "css",
    kind: "style",
    starter: `article {
  /* Set the text colour. */
}
`,
    checks: [{ selector: "article", prop: "color", accept: ["rgb(102, 51, 204)"] }],
  },
  {
    id: "fs-08",
    code: "W08",
    path: "fullstack",
    world: 2,
    index: 2,
    title: { en: "Room to breathe", te: "గాలి స్థలం", hi: "सांस लेने की जगह" },
    goal: {
      en: "Give the article 20 pixels of inner spacing on all four sides.",
      te: "ఆర్టికల్‌కు నాలుగు వైపులా 20 పిక్సెల్ లోపలి స్థలం ఇవ్వండి.",
      hi: "आर्टिकल को चारों ओर 20 पिक्सेल अंदरूनी जगह दें.",
    },
    concept: {
      en: "Padding is space inside the border, so it pushes content away from the edge and keeps the background behind it. Margin is space outside. One value for padding applies to all four sides; two values mean vertical then horizontal. The browser resolves the shorthand, so padding-top, right, bottom and left all read 20px.",
    },
    hint: {
      en: "Set padding on the article selector. One length with px applies to all sides.",
      te: "article సెలెక్టర్‌పై padding పెట్టండి. px తో ఒక విలువ నాలుగు వైపులా వర్తిస్తుంది.",
      hi: "article सेलेक्टर पर padding सेट करें. px के साथ एक मान चारों ओर लागू होता है.",
    },
    xp: 5,
    lang: "css",
    kind: "style",
    starter: `article {
  /* Add inner spacing. */
}
`,
    checks: [
      { selector: "article", prop: "padding-top", accept: ["20px"] },
      { selector: "article", prop: "padding-left", accept: ["20px"] },
      { selector: "article", prop: "padding-bottom", accept: ["20px"] },
      { selector: "article", prop: "padding-right", accept: ["20px"] },
    ],
  },
  {
    id: "fs-09",
    code: "W09",
    path: "fullstack",
    world: 2,
    index: 3,
    title: { en: "Soft corners", te: "మెత్తని మూలలు", hi: "मुलायम कोने" },
    goal: {
      en: "Round all four corners by 12px and set the background to #eeeeff.",
      te: "నాలుగు మూలలను 12px గా గుండ్రంగా చేసి, బ్యాక్‌గ్రౌండ్ #eeeeff పెట్టండి.",
      hi: "चारों कोने 12px गोल करें और बैकग्राउंड #eeeeff रखें.",
    },
    concept: {
      en: "Border radius cuts the corners of the box. A single radius applies to all four corners in order: top left, top right, bottom right, bottom left. Background color sits behind the text and inside the padding. When you use both, the page starts to look like a card instead of a plain paragraph.",
    },
    hint: {
      en: "Use border-radius for the corners and background-color for the fill.",
      te: "మూలల కోసం border-radius, నింపడానికి background-color వాడండి.",
      hi: "कोनों के लिए border-radius, भरने के लिए background-color उपयोग करें.",
    },
    xp: 5,
    lang: "css",
    kind: "style",
    starter: `article {
  /* Round the corners and add a light fill. */
}
`,
    checks: [
      { selector: "article", prop: "border-top-left-radius", accept: ["12px"] },
      { selector: "article", prop: "border-bottom-right-radius", accept: ["12px"] },
      { selector: "article", prop: "background-color", accept: ["rgb(238, 238, 255)"] },
    ],
  },
  {
    id: "fs-10",
    code: "W10",
    path: "fullstack",
    world: 2,
    index: 4,
    title: { en: "Flex alignment", te: "ఫ్లెక్స్ అమరిక", hi: "फ्लेक्स संरेखण" },
    goal: {
      en: "Make the article a flex container and center its content on both axes.",
      te: "ఆర్టికల్‌ను ఫ్లెక్స్ కంటైనర్‌గా చేసి, కంటెంట్‌ను రెండు అక్షాల్లో మధ్యలో ఉంచండి.",
      hi: "आर्टिकल को फ्लेक्स कंटेनर बनाएं और सामग्री को दोनों अक्षों पर केंद्र में रखें.",
    },
    concept: {
      en: "Flexbox places items along one axis, and you control the other axis too. justify-content handles the main axis; align-items handles the cross axis. With display flex, both axes exist, so center on both produces true centering. Flex also stops the child from collapsing margins, which is why it feels more predictable than old float layouts.",
    },
    hint: {
      en: "Set display to flex, then justify-content and align-items to center.",
      te: "display ను flex పెట్టి, justify-content మరియు align-items రెండింటినీ center పెట్టండి.",
      hi: "display को flex करें, फिर justify-content और align-items दोनों center करें.",
    },
    xp: 5,
    lang: "css",
    kind: "style",
    starter: `article {
  /* Arrange the children. */
}
`,
    checks: [
      { selector: "article", prop: "display", accept: ["flex"] },
      { selector: "article", prop: "justify-content", accept: ["center"] },
      { selector: "article", prop: "align-items", accept: ["center"] },
    ],
  },
  {
    id: "fs-11",
    code: "W11",
    path: "fullstack",
    world: 2,
    index: 5,
    title: { en: "Grid tiles", te: "గ్రిడ్ పలకలు", hi: "ग्रिड टाइल" },
    goal: {
      en: "Use a two column CSS grid with equal flexible tracks and a 12px gap.",
      te: "రెండు సమాన ఫ్లెక్సిబుల్ కాలమ్‌ల CSS గ్రిడ్ మరియు 12px గ్యాప్ వాడండి.",
      hi: "दो बराबर लचीले कॉलम वाला CSS ग्रिड और 12px गैप उपयोग करें.",
    },
    concept: {
      en: "Grid controls rows and columns at the same time. The fr unit shares the free space, so 1fr 1fr makes two equal columns. The gap separates tracks without padding the outer edges. The browser resolves fr into pixels when it lays out the page, so the checker counts the tracks instead of comparing the shrunk text.",
    },
    hint: {
      en: "Use display grid, two 1fr columns and a 12px gap.",
      te: "display grid, రెండు 1fr కాలమ్‌లు మరియు 12px gap వాడండి.",
      hi: "display grid, दो 1fr कॉलम और 12px gap उपयोग करें.",
    },
    xp: 5,
    lang: "css",
    kind: "style",
    starter: `article {
  /* Make a two track grid. */
}
`,
    checks: [
      { selector: "article", prop: "display", accept: ["grid"] },
      { selector: "article", prop: "grid-tracks", accept: ["2"] },
      { selector: "article", prop: "gap", accept: ["12px"] },
    ],
  },
  {
    id: "fs-12",
    code: "W12",
    path: "fullstack",
    world: 2,
    index: 6,
    title: { en: "Responsive card", te: "ప్రతిస్పందించే కార్డు", hi: "उत्तरदायी कार्ड" },
    goal: {
      en: "Set width to 90%, cap it at 480px and include padding in the total width.",
      te: "వెడల్పు 90% పెట్టండి, 480px తో పరిమితి పెట్టండి, padding మొత్తం వెడల్పులో చేర్చండి.",
      hi: "चौड़ाई 90% करें, 480px पर सीमा लगाएं और padding को कुल चौड़ाई में शामिल करें.",
    },
    concept: {
      en: "A card should shrink on small screens and stop growing on large ones. Width 90% follows the parent, max-width 480px sets the ceiling, and box-sizing border-box keeps padding inside that ceiling. Without border-box, padding adds to the width and the card overflows its container at narrow sizes.",
    },
    hint: {
      en: "Combine width, max-width and box-sizing. Use border-box.",
      te: "width, max-width మరియు box-sizing కలపండి. border-box వాడండి.",
      hi: "width, max-width और box-sizing मिलाएं. border-box उपयोग करें.",
    },
    xp: 5,
    boss: true,
    lang: "css",
    kind: "style",
    starter: `article {
  /* Keep the card inside its parent. */
}
`,
    checks: [
      { selector: "article", prop: "box-sizing", accept: ["border-box"] },
      { selector: "article", prop: "max-width", accept: ["480px"] },
      { selector: "article", prop: "width-ratio", accept: ["0.90"] },
    ],
  },
];
