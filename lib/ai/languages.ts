export type AiLanguage = "en" | "te" | "hi" | "ta" | "kn" | "ml" | "bn" | "mr" | "mixed";

export const AI_LANGUAGES: { id: AiLanguage; label: string; instruction: string }[] = [
  { id: "en", label: "English", instruction: "Reply in clear English." },
  { id: "te", label: "తెలుగు (Telugu)", instruction: "Reply in Telugu script." },
  { id: "hi", label: "हिन्दी (Hindi)", instruction: "Reply in Hindi (Devanagari)." },
  { id: "ta", label: "தமிழ் (Tamil)", instruction: "Reply in Tamil script." },
  { id: "kn", label: "ಕನ್ನಡ (Kannada)", instruction: "Reply in Kannada script." },
  { id: "ml", label: "മലയാളം (Malayalam)", instruction: "Reply in Malayalam script." },
  { id: "bn", label: "বাংলা (Bengali)", instruction: "Reply in Bengali script." },
  { id: "mr", label: "मराठी (Marathi)", instruction: "Reply in Marathi (Devanagari)." },
  {
    id: "mixed",
    label: "Telugu + English",
    instruction:
      "Reply in natural Telugu-English code mixing, the way students in Hyderabad speak: English technical terms stay in English, the explanation around them is Telugu written in Telugu script.",
  },
];

export function languageFor(id: string | undefined) {
  return AI_LANGUAGES.find((item) => item.id === id) ?? AI_LANGUAGES[0];
}
