export type AiLanguage = "en" | "te" | "hi" | "ta" | "kn" | "ml" | "bn" | "mr" | "mixed";

export const AI_LANGUAGES: { id: AiLanguage; label: string; instruction: string }[] = [
  { id: "en", label: "English", instruction: "Reply in clear English." },
  { id: "te", label: "తెలుగు (Telugu)", instruction: "Write the entire explanation in Telugu script. Keep only code identifiers and standard technical terms in English. Do not answer in English." },
  { id: "hi", label: "हिन्दी (Hindi)", instruction: "Write the entire explanation in Hindi (Devanagari). Keep only code identifiers and standard technical terms in English. Do not answer in English." },
  { id: "ta", label: "தமிழ் (Tamil)", instruction: "Write the entire explanation in Tamil script. Keep only code identifiers and standard technical terms in English. Do not answer in English." },
  { id: "kn", label: "ಕನ್ನಡ (Kannada)", instruction: "Write the entire explanation in Kannada script. Keep only code identifiers and standard technical terms in English. Do not answer in English." },
  { id: "ml", label: "മലയാളം (Malayalam)", instruction: "Write the entire explanation in Malayalam script. Keep only code identifiers and standard technical terms in English. Do not answer in English." },
  { id: "bn", label: "বাংলা (Bengali)", instruction: "Write the entire explanation in Bengali script. Keep only code identifiers and standard technical terms in English. Do not answer in English." },
  { id: "mr", label: "मराठी (Marathi)", instruction: "Write the entire explanation in Marathi (Devanagari). Keep only code identifiers and standard technical terms in English. Do not answer in English." },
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
