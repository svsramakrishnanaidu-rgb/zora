import type { Lang, Quest } from "@/packages/shared/types";
import { localize } from "@/packages/shared/i18n";

export type Intent = "concept" | "how" | "hint" | "error" | "time" | "space" | "general";

// Local replies follow the same rule as live replies: 1 to 3 short lines,
// one idea or question at a time, and never the graded answer.
const COPY: Record<Lang, Record<Intent, (quest?: Quest) => string>> = {
  en: {
    concept: (quest) =>
      quest
        ? `Focus on this idea: ${localize(quest.concept, "en")}\nWhich part of it is still unclear?`
        : "Ask about a quest and I will explain its concept in short steps.",
    how: (quest) =>
      quest
        ? `Name the input and the result first.\nThen write one line that moves toward the result.\nWhat is the smallest example you can trace by hand?`
        : "Name the input, name the result, then write the smallest step between them.",
    hint: (quest) =>
      quest
        ? `Read the goal again: "${localize(quest.goal, "en")}"\nWhat one value must reach the caller?\nTrace one small input by hand before you change the code.`
        : "Open a quest first. The hint depends on the goal.",
    error: () =>
      "Read the failing case left to right: input, expected, then what your code returned.\nWhich line produced that value?",
    time: () => "Count the steps that grow with the input.\nOne loop over n items costs about n steps.\nWhat is the worst case for your code?",
    space: () => "Count the extra memory your code allocates.\nDoes any new array or map grow with n?\nCan one pass answer without a copy?",
    general: () => "I can explain the concept, describe how it works, or help you read a failing test.\nWhich part is unclear right now?",
  },
  te: {
    concept: (quest) =>
      quest
        ? `ఈ భావనపై దృష్టి పెట్టండి: ${localize(quest.concept, "te")}\nదీనిలో ఏ భాగం ఇంకా అర్థం కావట్లేదు?`
        : "ఏదైనా క్వెస్ట్ తెరిచి అడగండి, భావనను చిన్న అడుగులుగా వివరిస్తాను.",
    how: (quest) =>
      quest
        ? "మొదట ఇన్‌పుట్, కావాల్సిన ఫలితం రాయండి.\nఆ ఫలితం వైపు వెళ్లే ఒక లైన్ రాయండి.\nచేతితో ట్రేస్ చేయగల చిన్న ఉదాహరణ ఏది?"
        : "ఇన్‌పుట్, ఫలితం గుర్తించి, మధ్యలో చిన్న అడుగు రాయండి.",
    hint: (quest) =>
      quest
        ? `లక్ష్యాన్ని మళ్లీ చదవండి: "${localize(quest.goal, "te")}"\nకాలర్‌కి ఏ ఒక్క విలువ చేరాలి?\nకోడ్ మార్చే ముందు ఒక చిన్న ఇన్‌పుట్‌ను చేతితో ట్రేస్ చేయండి.`
        : "మొదట క్వెస్ట్ తెరవండి.",
    error: () => "ఫెయిల్ అయిన కేసును క్రమంగా చదవండి: ఇన్‌పుట్, ఆశించిన విలువ, నువ్వు ఇచ్చిన విలువ.\nఆ విలువ ఏ లైన్ నుంచి వచ్చింది?",
    time: () => "ఇన్‌పుట్‌తో పెరిగే అడుగులను లెక్కించండి.\nn అంశాల మీద ఒక లూప్ సుమారు n అడుగులు.\nనీ కోడ్‌కు చెత్త కేసు ఏది?",
    space: () => "నీ కోడ్ అదనంగా తీసుకునే మెమరీని లెక్కించండి.\nఏదైనా కొత్త అరే లేదా మ్యాప్ n తో పెరుగుతుందా?\nకాపీ లేకుండా ఒక పాస్‌తో చేయగలమా?",
    general: () => "భావన వివరించగలను, పనితీరు చెప్పగలను, ఫెయిల్ అయిన పరీక్ష చదవడంలో సహాయం చేయగలను.\nఇప్పుడు ఏ భాగం అర్థం కావట్లేదు?",
  },
  hi: {
    concept: (quest) =>
      quest
        ? `इस विचार पर ध्यान दें: ${localize(quest.concept, "hi")}\nइसमें कौन सा हिस्सा अभी साफ नहीं है?`
        : "कोई क्वेस्ट खोलकर पूछें, मैं अवधारणा छोटे चरणों में समझाऊंगा.",
    how: (quest) =>
      quest
        ? "पहले इनपुट और चाहिए वाला परिणाम लिखें.\nफिर उस परिणाम की ओर एक पंक्ति लिखें.\nहाथ से ट्रेस करने योग्य सबसे छोटा उदाहरण कौन सा है?"
        : "इनपुट और परिणाम पहचानें, फिर बीच का सबसे छोटा कदम लिखें.",
    hint: (quest) =>
      quest
        ? `लक्ष्य फिर पढ़ें: "${localize(quest.goal, "hi")}"\nकौन-सा एक मान कॉलर तक पहुंचना चाहिए?\nकोड बदलने से पहले एक छोटा इनपुट हाथ से ट्रेस करें.`
        : "पहले एक क्वेस्ट खोलें.",
    error: () => "असफल केस क्रम से पढ़ें: इनपुट, अपेक्षित मान, फिर आपका लौटाया मान.\nवह मान किस पंक्ति से आया?",
    time: () => "इनपुट के साथ बढ़ने वाले कदम गिनें.\nn आइटम पर एक लूप लगभग n कदम का है.\nआपके कोड का सबसे बुरा केस क्या है?",
    space: () => "आपका कोड कितनी अतिरिक्त मेमोरी लेता है, वह गिनें.\nकोई नई सरणी या map n के साथ बढ़ती है क्या?\nक्या बिना कॉपी एक पास में काम होगा?",
    general: () => "मैं अवधारणा समझा सकता हूं, तरीका बता सकता हूं, या असफल परीक्षण पढ़ने में मदद कर सकता हूं.\nअभी कौन सा हिस्सा स्पष्ट नहीं है?",
  },
};

export function localReply(intent: Intent, lang: Lang, quest?: Quest): string {
  const fn = COPY[lang]?.[intent] ?? COPY.en[intent];
  return fn(quest);
}

/** Keeps the error reply to three short lines: guidance, expected, actual. */
export function localErrorReply(expected: string, actual: string, lang: Lang): string {
  const base = COPY[lang]?.error ?? COPY.en.error;
  return `${base()}\nExpected: ${expected.slice(0, 80)}\nGot: ${actual.slice(0, 80)}`;
}
