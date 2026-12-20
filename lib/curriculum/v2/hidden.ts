/**
 * Independent hidden cases for code tasks. Kept on the server only.
 * Grading runs the learner program on these inputs in addition to the public
 * checks. Results for hidden cases never expose the expected value.
 */
export type HiddenCase = { input: string; expected: string };

export const HIDDEN_CODE_CASES: Record<string, HiddenCase[]> = {
  "PY-001": [
    { input: "Zora", expected: "Hi Zora" },
    { input: "Mina", expected: "Hi Mina" },
  ],
  "PY-002": [
    { input: "7 / 8", expected: "15" },
    { input: "-4 / 4", expected: "0" },
  ],
  "PY-003": [
    { input: "17 / 5", expected: "[3,2]" },
    { input: "9 / 3", expected: "[3,0]" },
  ],
  "JS-001": [
    { input: "Zora", expected: "Study desk - Zora" },
    { input: "Mina", expected: "Study desk - Mina" },
  ],
  "JS-002": [
    { input: "7", expected: "lesson-7" },
    { input: "999", expected: "lesson-999" },
  ],
  "JS-003": [
    { input: "4", expected: "6" },
    { input: "0", expected: "10" },
  ],
  "TS-001": [
    { input: "Zora", expected: "Ticket counter - Zora" },
    { input: "Mina", expected: "Ticket counter - Mina" },
  ],
  "TS-002": [
    { input: "7", expected: "ticket-7" },
    { input: "999", expected: "ticket-999" },
  ],
  "TS-003": [
    { input: "5", expected: "6" },
    { input: "0", expected: "11" },
  ],
  "RB-063": [
    { input: "1", expected: "1" },
    { input: "51", expected: "400" },
  ],
  "C-001": [
    { input: "Zora", expected: "Hi Zora" },
    { input: "Mina", expected: "Hi Mina" },
  ],
  "C-002": [
    { input: "7 / 8", expected: "15" },
    { input: "-4 / 4", expected: "0" },
  ],
  "C-003": [
    { input: "17 / 5", expected: "[3,2]" },
    { input: "9 / 3", expected: "[3,0]" },
  ],
  "CPP-001": [
    { input: "Zora", expected: "Hi Zora" },
    { input: "Mina", expected: "Hi Mina" },
  ],
  "CPP-002": [
    { input: "7 / 8", expected: "15" },
    { input: "-4 / 4", expected: "0" },
  ],
  "CPP-003": [
    { input: "17 / 5", expected: "[3,2]" },
    { input: "9 / 3", expected: "[3,0]" },
  ],
  "JAVA-001": [
    { input: "Zora", expected: "Hi Zora" },
    { input: "Mina", expected: "Hi Mina" },
  ],
  "JAVA-002": [
    { input: "7 / 8", expected: "15" },
    { input: "-4 / 4", expected: "0" },
  ],
  "JAVA-003": [
    { input: "17 / 5", expected: "[3,2]" },
    { input: "9 / 3", expected: "[3,0]" },
  ],
  "PHP-001": [
    { input: "Zora", expected: "Paper shop - Zora" },
    { input: "Mina", expected: "Paper shop - Mina" },
  ],
  "PHP-002": [
    { input: "7", expected: "item-7" },
    { input: "999", expected: "item-999" },
  ],
  "PHP-003": [
    { input: "3", expected: "9" },
    { input: "12", expected: "0" },
  ],
  "CS-001": [
    { input: "Zora", expected: "Reading room - Zora" },
    { input: "Mina", expected: "Reading room - Mina" },
  ],
  "CS-002": [
    { input: "7", expected: "book-7" },
    { input: "999", expected: "book-999" },
  ],
  "CS-003": [
    { input: "3", expected: "10" },
    { input: "13", expected: "0" },
  ],
  "RB-001": [
    { input: "Zora", expected: "Art studio - Zora" },
    { input: "Mina", expected: "Art studio - Mina" },
  ],
  "RB-002": [
    { input: "7", expected: "workshop-7" },
    { input: "999", expected: "workshop-999" },
  ],
  "RB-003": [
    { input: "3", expected: "11" },
    { input: "14", expected: "0" },
  ],
  "GO-001": [
    { input: "Zora", expected: "Dispatch - Zora" },
    { input: "Mina", expected: "Dispatch - Mina" },
  ],
  "GO-002": [
    { input: "7", expected: "parcel-7" },
    { input: "999", expected: "parcel-999" },
  ],
  "GO-003": [
    { input: "3", expected: "12" },
    { input: "15", expected: "0" },
  ],
  "RS-001": [
    { input: "Zora", expected: "Sensor room - Zora" },
    { input: "Mina", expected: "Sensor room - Mina" },
  ],
  "RS-002": [
    { input: "7", expected: "device-7" },
    { input: "999", expected: "device-999" },
  ],
  "RS-003": [
    { input: "3", expected: "13" },
    { input: "16", expected: "0" },
  ],
  "KT-001": [
    { input: "Zora", expected: "Daily goals - Zora" },
    { input: "Mina", expected: "Daily goals - Mina" },
  ],
  "KT-002": [
    { input: "7", expected: "habit-7" },
    { input: "999", expected: "habit-999" },
  ],
  "KT-003": [
    { input: "3", expected: "14" },
    { input: "17", expected: "0" },
  ],
};
