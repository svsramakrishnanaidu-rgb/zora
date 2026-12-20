import { gradeCodeTask } from "./lib/curriculum/v2/exec-graders";
const code = 'const name = process.argv[2] ?? "";\nconsole.log("Ticket counter - " + name);';
const r = await gradeCodeTask("TS-001", code);
console.log(JSON.stringify(r, null, 2));
