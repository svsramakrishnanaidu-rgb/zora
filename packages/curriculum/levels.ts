import type { Level, Band, BandId, CurriculumPath } from "@/packages/curriculum/types";

/**
 * The 126 progression levels. Sequence matters: index = level number.
 * Each entry is [title, "topic|topic|topic"].
 */
const RAW: [string, string][] = [
  // 0-9 Programming foundations
  ["Setup and the first program", "editor|terminal|running code"],
  ["Values, types and variables", "numbers|strings|booleans|let and const"],
  ["Operators and expressions", "arithmetic|comparison|logical operators|precedence"],
  ["Decisions", "if|else|truthiness|switch"],
  ["Loops", "for|while|break and continue|loop invariants"],
  ["Functions and scope", "parameters|return|scope|pure functions"],
  ["Strings", "indexing|slicing|templates|immutability"],
  ["Arrays", "indexing|length|push and pop|iteration"],
  ["Records and JSON", "objects|nested data|JSON parse and stringify"],
  ["Debugging and errors", "reading stack traces|breakpoints|console strategies|cause and effect"],

  // 10-19 Fundamental data structures
  ["Dynamic arrays", "capacity|amortised append|insert and remove"],
  ["Two pointers", "left and right|converging pointers|fast and slow"],
  ["Sliding window", "fixed window|variable window|window invariants"],
  ["Linked lists", "nodes|traversal|insert and delete|reversal"],
  ["Stacks", "push and pop|call stack|monotonic stack"],
  ["Queues and deques", "FIFO|circular buffer|deque patterns"],
  ["Hash maps", "hashing|collisions|lookup and update|frequency maps"],
  ["Sets and deduplication", "membership|union and intersection|order rules"],
  ["String algorithms", "palindrome|anagram|substring search basics"],
  ["Basic sorting", "bubble sort|insertion sort|selection sort|stability"],

  // 20-29 Intermediate algorithms
  ["Binary search", "sorted input|boundaries|lower and upper bound|search on answer"],
  ["Merge sort and quick sort", "divide and conquer|partition|pivot choice|stability"],
  ["Recursion", "base case|recursive case|call tree|stack depth"],
  ["Divide and conquer", "splitting|combining|master theorem intuition"],
  ["Heaps and priority queues", "heap property|sift up and down|top k"],
  ["Greedy algorithms", "local choice|exchange argument|counterexamples"],
  ["Intervals and scheduling", "merge intervals|overlap detection|room allocation"],
  ["Bit manipulation", "and or xor|shifts|masks|single number"],
  ["Math for programmers", "modular arithmetic|gcd|primes|integer overflow"],
  ["Prefix sums and difference arrays", "prefix table|range sum|range update"],

  // 30-39 Graphs and dynamic programming
  ["Trees", "root and leaves|traversals|height and depth|recursion on trees"],
  ["Binary search trees", "ordering|search|insert and delete|degeneration"],
  ["Balanced trees", "AVL rotations|red-black idea|ordered map costs"],
  ["Tries", "prefix tree|insert and search|autocomplete"],
  ["Graph representation and traversal", "adjacency list|BFS|DFS|visited set"],
  ["Shortest paths", "Dijkstra|Bellman-Ford|negative weights|path reconstruction"],
  ["Topological sort", "DAG|Kahn algorithm|dependency order"],
  ["Union-Find", "find and union|path compression|connected components"],
  ["Dynamic programming I", "overlapping subproblems|memoisation|tabulation|1D states"],
  ["Dynamic programming II", "2D states|knapsack|edit distance|state transitions"],

  // 40-49 Advanced DSA and competitive programming
  ["Advanced graph algorithms", "minimum spanning tree|max flow intro|bipartite checks"],
  ["Advanced DP", "bitmask DP|LIS|digit DP|interval DP"],
  ["String matching", "KMP|Rabin-Karp|Z algorithm|trie versus hash"],
  ["Range queries", "segment tree|Fenwick tree|sparse table"],
  ["Backtracking and pruning", "permutations|subsets|constraint pruning|branch and bound"],
  ["Computational geometry", "orientation|cross product|convex hull basics"],
  ["Number theory and combinatorics", "modular inverse|binomial coefficients|inclusion-exclusion"],
  ["Contest patterns", "frequency tricks|sorting strategies|offline queries|input parsing"],
  ["Complexity mastery", "amortised analysis|space-time trade-offs|empirical timing"],
  ["DSA mastery assessment", "mixed contest set|explanation quality|independent solving"],

  // 50-59 Frontend development
  ["Semantic HTML and accessibility", "landmarks|headings|labels|keyboard order"],
  ["CSS layout", "box model|flexbox|grid|positioning"],
  ["Responsive design and tokens", "breakpoints|fluid type|spacing scale|colour tokens"],
  ["JavaScript core", "scope and closures|this|prototypes|modules"],
  ["DOM and events", "query and update|event delegation|forms|focus"],
  ["Async JavaScript", "promises|async await|fetch|error handling"],
  ["TypeScript fundamentals", "types and inference|interfaces|generics|narrowing"],
  ["React components and state", "props|state|effects|keys"],
  ["React data flow and forms", "controlled inputs|lifting state|reducers|validation"],
  ["Frontend testing and debugging", "unit tests|component tests|browser devtools|network tab"],

  // 60-69 Advanced frontend and backend
  ["Advanced React patterns", "composition|context|memoisation|suspense"],
  ["State management and caching", "client cache|server state|optimistic updates|invalidation"],
  ["Next.js routing and rendering", "app router|server components|layouts|metadata"],
  ["HTTP and REST design", "verbs|status codes|idempotency|pagination"],
  ["Node.js runtime", "modules|event loop|streams|process control"],
  ["Relational databases and SQL", "selects|joins|group by|transactions"],
  ["Data modelling and indexes", "normalisation|foreign keys|index selection|query plans"],
  ["ORMs and migrations", "schema files|migrations|transactions|seeding"],
  ["Authentication and sessions", "password hashing|cookies|session storage|token rotation"],
  ["Authorization and security basics", "roles|ownership checks|input validation|OWASP basics"],

  // 70-79 Professional full stack development
  ["API design and versioning", "resources|errors|versioning|contracts"],
  ["Validation, errors and logging", "schema validation|error taxonomy|structured logs|correlation ids"],
  ["Caching and performance", "http cache|in-memory cache|cache keys|stampedes"],
  ["Background jobs and queues", "workers|retries|idempotency|dead letters"],
  ["Search and file uploads", "full text search|ranking|presigned uploads|limits"],
  ["Realtime features", "SSE|websockets|presence|fan-out"],
  ["Payments and third-party APIs", "webhooks|signature checks|sandbox testing|failure modes"],
  ["Monorepos, tooling and CI", "workspaces|shared packages|linting|hooks"],
  ["Testing and quality gates", "test pyramid|integration tests|coverage limits|flaky tests"],
  ["Deployment and observability", "environments|logs metrics traces|health checks|rollbacks"],

  // 80-89 Cloud, DevOps and system design
  ["Cloud fundamentals", "compute|storage|networking|identity"],
  ["Containers", "images|layers|volumes|compose"],
  ["Kubernetes", "pods|services|deployments|config maps"],
  ["Infrastructure as code", "declarative state|modules|drift|secrets"],
  ["CI/CD pipelines", "build stages|caching|gates|release strategy"],
  ["System design fundamentals", "requirements|capacity estimates|blocks and trade-offs"],
  ["Scalability", "load balancing|horizontal scale|queues|backpressure"],
  ["Databases at scale", "replication|sharding|read patterns|consistency"],
  ["Reliability", "SLOs|error budgets|monitoring|incident response"],
  ["Security engineering", "threat modelling|secrets management|least privilege|audit logs"],

  // 90-94 Artificial intelligence
  ["AI foundations", "tokens|embeddings|context windows|model limits"],
  ["Prompt engineering and LLM apps", "system prompts|tool calling|structured output|fallbacks"],
  ["RAG and vector search", "chunking|embeddings store|retrieval ranking|citations"],
  ["Model evaluation and guardrails", "eval sets|regression tests|refusals|prompt injection"],
  ["AI product architecture", "cost|latency|streaming|human review"],

  // 95-100 Professional software engineering
  ["Engineering process and review", "pull requests|code review|definition of done|documentation"],
  ["Requirements and estimation", "user stories|acceptance criteria|estimation|risk"],
  ["Architecture and design docs", "boundaries|ADRs|trade-off writing|diagrams"],
  ["Technical leadership", "mentoring|decision records|incident learning|delegation"],
  ["Portfolio and interview preparation", "project stories|system design interview|coding interview|behavioural answers"],
  ["Final master project", "scope|delivery plan|build|test|deploy|write-up"],

  // 101-125 Advanced specialisations and grandmaster engineering
  ["Distributed systems", "consensus|partitioning|clocks|failure modes"],
  ["Performance engineering", "profiling|memory layout|caching layers|benchmarking"],
  ["Compilers and language design", "parsing|AST|bytecode|optimisation passes"],
  ["Graphics and game engineering", "render loop|scene graph|physics basics|asset budgets"],
  ["Systems programming", "memory ownership|threads|syscalls|cross compilation"],
  ["Blockchain and cryptography", "hashes|signatures|consensus|smart contracts"],
  ["Data engineering", "batch pipelines|streaming|warehouse modelling|data quality"],
  ["Machine learning engineering", "feature pipelines|training loops|serving|monitoring drift"],
  ["Mobile engineering", "rendering model|offline storage|release channels|battery"],
  ["Security research", "attack surfaces|fuzzing|cryptography review|responsible disclosure"],
  ["Site reliability mastery", "capacity planning|chaos testing|on-call design|postmortems"],
  ["Platform engineering", "internal developer platform|golden paths|self service|cost control"],
  ["Developer experience", "tooling|build speed|local environments|docs"],
  ["Open source and community", "licensing|maintainer workflow|governance|contributing"],
  ["Product engineering", "discovery|metrics|experimentation|accessibility trade-offs"],
  ["Technical writing and teaching", "explanation design|diagrams|docs structure|teaching code"],
  ["Business of software", "pricing|cost models|hiring|risk"],
  ["Interview mastery", "practice loops|mock interviews|feedback loops|negotiation"],
  ["Research and patents", "literature review|reproducibility|prior art|publication"],
  ["Grandmaster algorithms I", "flow and matching|advanced strings|geometry mastery"],
  ["Grandmaster algorithms II", "approximation|randomised algorithms|lower bounds"],
  ["Grandmaster systems design", "multi-region|consistency trade-offs|cost at scale"],
  ["Grandmaster AI systems", "multi-model routing|eval pipelines|safety engineering"],
  ["Grandmaster engineering leadership", "strategy|org design|technical debt policy|hiring bars"],
  ["Grandmaster final defence", "capstone defence|design review|code review|public write-up"],
];

const BANDS: Band[] = [
  {
    id: "foundations",
    name: "Programming foundations",
    from: 0,
    to: 9,
    path: "foundation",
    summary: "Write, run and debug small programs with values, decisions, loops and functions.",
  },
  {
    id: "structures",
    name: "Fundamental data structures",
    from: 10,
    to: 19,
    path: "dsa",
    summary: "Arrays, pointers, windows, lists, stacks, queues, maps and sets.",
  },
  {
    id: "algorithms",
    name: "Intermediate algorithms",
    from: 20,
    to: 29,
    path: "dsa",
    summary: "Search, sorting, recursion, heaps, greed, bits and prefix sums.",
  },
  {
    id: "graphs-dp",
    name: "Graphs and dynamic programming",
    from: 30,
    to: 39,
    path: "dsa",
    summary: "Trees, graphs, shortest paths, union-find and dynamic programming.",
  },
  {
    id: "advanced-dsa",
    name: "Advanced DSA and competitive programming",
    from: 40,
    to: 49,
    path: "dsa",
    summary: "Flow, segment trees, backtracking, geometry, number theory and contests.",
  },
  {
    id: "frontend",
    name: "Frontend development",
    from: 50,
    to: 59,
    path: "fullstack",
    summary: "HTML, CSS, JavaScript, TypeScript, React and frontend testing.",
  },
  {
    id: "backend",
    name: "Advanced frontend and backend",
    from: 60,
    to: 69,
    path: "fullstack",
    summary: "React patterns, Next.js, HTTP, SQL, migrations, auth and security.",
  },
  {
    id: "professional",
    name: "Professional full stack",
    from: 70,
    to: 79,
    path: "fullstack",
    summary: "APIs, caching, jobs, search, realtime, payments, testing and deploy.",
  },
  {
    id: "cloud",
    name: "Cloud, DevOps and system design",
    from: 80,
    to: 89,
    path: "cloud",
    summary: "Cloud blocks, containers, K8s, IaC, CI/CD, scale, reliability and security.",
  },
  {
    id: "ai",
    name: "Artificial intelligence",
    from: 90,
    to: 94,
    path: "ai",
    summary: "Tokens, prompts, RAG, evaluation and AI product architecture.",
  },
  {
    id: "engineering",
    name: "Professional software engineering",
    from: 95,
    to: 100,
    path: "engineering",
    summary: "Review, estimation, architecture, leadership, interviews and the master project.",
  },
  {
    id: "grandmaster",
    name: "Advanced specialisations and grandmaster engineering",
    from: 101,
    to: 125,
    path: "master",
    summary: "Distributed systems, performance, compilers, security, AI systems and leadership.",
  },
];

export { BANDS };

function bandOf(level: number): Band {
  return BANDS.find((band) => level >= band.from && level <= band.to) ?? BANDS[BANDS.length - 1];
}

/** First level of each band opens the previous band's work. */
const BAND_ENTRY_PREREQ: Partial<Record<BandId, number[]>> = {
  structures: [5],
  algorithms: [10],
  "graphs-dp": [20],
  "advanced-dsa": [30],
  frontend: [5],
  backend: [59],
  professional: [69],
  cloud: [79],
  ai: [79],
  engineering: [5],
  grandmaster: [100],
};

export const LEVELS: Level[] = RAW.map(([title, topics], level) => {
  const band = bandOf(level);
  const isBandStart = level === band.from;
  const prereqs = isBandStart ? (BAND_ENTRY_PREREQ[band.id] ?? []) : [level - 1];
  return {
    level,
    title,
    band: band.id,
    path: band.path as CurriculumPath,
    topics: topics.split("|"),
    prereqs,
  };
});

/** Level 100 is the master project and needs every track finished. */
const master = LEVELS[100];
master.prereqs = [49, 79, 89, 94, 99];

/** Existing playable quests, mapped to the level where they belong. */
export const QUEST_LEVELS: Record<string, number> = {
  D01: 0,
  D02: 1,
  D03: 2,
  D04: 4,
  D05: 7,
  D06: 5,
  D07: 10,
  D08: 18,
  D09: 11,
  D10: 29,
  D11: 12,
  D12: 16,
  D13: 19,
  D14: 19,
  D15: 20,
  D16: 20,
  D17: 21,
  D18: 26,
  D19: 17,
  D20: 16,
  D21: 14,
  D22: 15,
  D23: 13,
  D24: 14,
  D25: 22,
  D26: 30,
  D27: 30,
  D28: 34,
  D29: 34,
  D30: 35,
  D31: 27,
  D32: 24,
  D33: 26,
  D34: 22,
  D35: 38,
  D36: 39,
  W01: 50,
  W02: 50,
  W03: 50,
  W04: 50,
  W05: 50,
  W06: 50,
  W07: 51,
  W08: 51,
  W09: 51,
  W10: 51,
  W11: 51,
  W12: 52,
  W13: 54,
  W14: 54,
  W15: 54,
  W16: 54,
  W17: 59,
  W18: 59,
  W19: 54,
  W20: 54,
  W21: 53,
  W22: 53,
  W23: 64,
  W24: 54,
  W25: 62,
  W26: 71,
  W27: 62,
  W28: 69,
  W29: 72,
  W30: 69,
  W31: 70,
  W32: 54,
  W33: 56,
  W34: 70,
  W35: 70,
  W36: 79,
};

export function levelById(level: number): Level | undefined {
  return LEVELS[level];
}

export const TOTAL_LEVELS = LEVELS.length;
