/**
 * Adds the exact API contract to the native language-feature task questions.
 * The contract states the required exports, names and arguments. It does not
 * include solutions or algorithm steps.
 */
import fs from "node:fs";

const CONTRACTS: Record<string, string> = {
  "JS-041": "Export a function solve(value) that returns true when value is strictly equal to 0, else false.",
  "JS-042": "Export a function solve(value) that returns value, or 15 when value is null or undefined.",
  "JS-043": "Export a function solve(plan) that returns plan.owner.name, or \"guest\" when a part is missing or null.",
  "JS-044": "Export a function solve(lesson) that returns title + \"/\" + days, with days defaulting to 1.",
  "JS-045": "Export a function solve(lesson, score) that returns [oldScore, newScore] using a copied object with the new score.",
  "JS-046": "Export a function solve(labels) that returns each label as \"position-label\" with one-based positions.",
  "JS-047": "Export a function solve(records) that totals minutes only for records with done true.",
  "JS-048": "Export a function solve(ids) that returns the number of distinct numeric IDs.",
  "JS-049": "Export counter() (a closure that increments a private count from 0) and solve(keys) that returns one next counter value per key, with a separate counter for each new key.",
  "JS-050": "Export a function doubleMinutes(minutes) that returns minutes doubled.",
  "JS-051": "Export a function solve(heading, label) that sets heading.textContent to label.",
  "JS-052": "Export a function solve(template, list, labels) that clears list, clones template.content once per label, sets the first element's textContent to the label, appends it, and returns the list child count.",
  "JS-053": "Export a function solve(button, n) that adds a once click listener, clicks the button n times, removes the listener, and returns the click count.",
  "JS-054": "Export a function solve(list, report) that adds one click listener on list and calls report with the clicked nearest button id, or \"none\".",
  "JS-055": "Export a function solve(form) that returns all checked \"topic\" values from FormData as an array.",
  "JS-056": "Export a function solve(text) that parses JSON and returns the array length as a number, or \"invalid\" for a parse error or a non-array value.",
  "JS-057": "Export async function solve(b, c). Push \"A\" to a log, schedule a promise callback that pushes \"B\" when b is true, push \"C\" when c is true, await the callback, and return the joined log.",
  "JS-058": "Export async function solve(load). Await load(), record \"error\" on rejection, always record \"idle\", and return the two entries joined with a space.",
  "JS-059": "Export async function solve(a, b). Await both a() and b() with Promise.all, return their results in input order, or \"failed\" when either rejects.",
  "JS-060": "Export function search(load, show) returning an async function. It calls load(term) and calls show(result) only when that request is still the latest request.",
  "PHP-041": "In a strict_types file define twice(int $x): int returning 2 * $x.",
  "PHP-042": "Define solve($item) returning $item['price'] ?? 9.",
  "PHP-043": "Define solve($item) returning array_key_exists('note', $item).",
  "PHP-044": "Define solve($a) returning implode(',', $a).",
  "PHP-045": "Define solve($a) returning the non-blank strings as a re-indexed array.",
  "PHP-046": "Define solve($ids) returning in_array(4, $ids, true).",
  "PHP-047": "Define solve($s) using match: 'small' gives 3, 'large' gives 5, default gives 0.",
  "PHP-048": "Define solve($cents) returning number_format($cents / 100, 2, '.', '').",
  "PHP-049": "Define updateFirst(array $a, $v) returning a changed copy, and solve($a, $v) returning [$a, updateFirst($a, $v)].",
  "PHP-050": "Define discount($d) returning a closure that returns max(0, $x - $d) for input $x.",
  "PHP-051": "Define class Item with a private int quantity, constructor(int $qty), and reserve(int $n): int that subtracts n only when 0 < n <= quantity and returns the quantity.",
  "PHP-052": "Define total(int $cost, int $quantity = 1): int returning cost * quantity. Callers use named arguments.",
  "PHP-053": "Define find(int $id): ?string returning 'Pencil' for id 1 and null otherwise.",
  "PHP-054": "Define solve($p) returning 'invalid' for a negative price (throw and catch InvalidArgumentException), else 'ok'.",
  "PHP-055": "Define positive(iterable $a): Generator yielding each value greater than 0.",
  "PHP-056": "Define solve($s) decoding JSON and returning count($a) . ' items' for an array, else 'invalid'.",
  "PHP-057": "Define solve($s) returning htmlspecialchars($s, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8').",
  "PHP-058": "Define solve($s) using filter_var integer 1..9 and returning the integer or 'invalid'.",
  "PHP-059": "Define findLabel(int $id) using PDO sqlite::memory: with products (1,'Pencil') and (2,'Notebook'); return the label or 'missing'.",
  "PHP-060": "Start a session and define cart($action, $n = 0): 'add' adds n to $_SESSION['qty'], 'clear' sets it to 0, then return the quantity.",
  "RB-041": "Define solve(h) returning h.fetch(:name, 'guest').",
  "RB-042": "Define solve(x) returning 'truthy' or 'falsey' using Ruby truthiness.",
  "RB-043": "Define solve(name) returning name&.upcase (nil stays nil).",
  "RB-044": "Define solve(id) returning \"W\#{id}\".",
  "RB-045": "Define solve(n) returning (1...n).to_a.",
  "RB-046": "Define solve(a) returning values at even indices using each_with_index.",
  "RB-047": "Define solve(a) returning a.map(&:downcase).",
  "RB-048": "Define solve(a) returning a.tally.fetch('A', 0).",
  "RB-049": "Define solve(a) returning the number of distinct initials from a.group_by { |n| n[0] }.",
  "RB-050": "Define solve(a) returning a.partition(&:positive?).map(&:size).",
  "RB-051": "Define price(fee:, count: 1) returning fee * count.",
  "RB-052": "Define available(a) that yields each positive value, and solve(a) that collects double each yielded value.",
  "RB-053": "Define solve(a) selecting values >= 3 with a strict lambda.",
  "RB-054": "Define class Workshop with attr_reader :available, initialize(n), and book that subtracts one when available > 0.",
  "RB-055": "Define module Named with label(name) returning \"Hi \#{name}\"; classes A and B include Named.",
  "RB-056": "Define solve(s) using Integer(s, 10) and returning 'invalid' on ArgumentError or TypeError.",
  "RB-057": "Define solve(text) parsing with Integer(io.read, 10) and closing a StringIO in ensure; return 'closed' or 'open'.",
  "RB-058": "Define solve(n) returning the first n odd numbers from a lazy sequence.",
  "RB-059": "Define solve(s) parsing JSON, returning h.fetch('seats', 0) for a Hash, else 'invalid' (including bad JSON).",
  "RB-060": "Define solve(text) writing text to a Tempfile and counting nonblank lines with the block form of File.open.",
  "GO-041": "In package practice define Sum(a []int) int using an int counter.",
  "GO-042": "Define Bytes(s string) that prints the byte length of a local short-declared label.",
  "GO-043": "Define Runes(s string) int that counts Unicode code points with range.",
  "GO-044": "Define Copy(a [2]int, v int) [2]int that copies the array, sets b[0] = v, and returns [a[0], b[0]].",
  "GO-045": "Define Take(a []int) []int returning the first up to two values.",
  "GO-046": "Define Size(a []string, x string) int returning len(append(a, x)).",
  "GO-047": "Define Find(m map[int]int, k int) string returning \"found <v>\" when k exists, else \"missing\".",
  "GO-048": "Define a Parcel struct with ID int and json tag \"id\", and Encode(n int) string returning its JSON.",
  "GO-049": "Define Add(p *int) any: return \"missing\" for nil, else increment *p and return its value.",
  "GO-050": "Define Pack(n, c int) (int, int) returning quotient and remainder.",
  "GO-051": "Define Check(n int) error returning an error for n <= 0, else nil.",
  "GO-052": "Define Route struct with Start and End int and a Distance() int method returning the positive difference.",
  "GO-053": "Define interface Provider { Status() string }, structs Ready and Waiting with Status() returning \"ready\" and \"waiting\".",
  "GO-054": "Define Print(s string) that schedules deferred single-letter prints so the output is reversed.",
  "GO-055": "Define Count(r io.Reader) int counting nonempty scanned lines.",
  "GO-056": "Define Sum(a []int) int that computes one square per goroutine and returns the total after all finish.",
  "GO-057": "Define Total(a []int) int that sends values on a channel and sums them on the receiver.",
  "GO-058": "Define Try(ch <-chan int) any that selects one buffered value or returns \"idle\" without blocking.",
  "GO-059": "Define Dispatch(ctx context.Context, n int, before func(int)) int: for each step call before(step), check ctx.Err(), and return the count processed.",
  "GO-060": "Define TestRoute(method, path string) int using httptest: GET /parcel returns 200, another method for /parcel returns 405, another path returns 404.",
  "CS-041": "Define public static class Task41 with public static int Solve(int n) returning n % 4.",
  "CS-042": "Define Task42.Solve(string s) returning the positive Int32 text or \"invalid\".",
  "CS-043": "Define Task43.Solve(int? n) returning n ?? 5.",
  "CS-044": "Define Task44.Solve(int x) returning $\"S{x:D3}\".",
  "CS-045": "Define Task45.Solve(int x) returning \"clear\" for 0, \"remind\" for 1..7, else \"hold\".",
  "CS-046": "Define Task46.Solve(int n, int c) returning the quotient and remainder tuple.",
  "CS-047": "Define public record Book(int Count) with a Change(int n) method returning the old and the copied record's new count.",
  "CS-048": "Define Task48.Solve(List<int> l, int x) that removes the first x and returns the list.",
  "CS-049": "Define Task49.Solve(int id) returning \"Atlas\" for 1, \"Comet\" for 2, else \"missing\".",
  "CS-050": "Define Task50.Solve(int[] a) returning the count of unsuccessful HashSet additions.",
  "CS-051": "Define Task51.Solve(int[] a) returning positive values doubled using Where and Select.",
  "CS-052": "Define Task52.Solve(string[] a) returning group counts in alphabetical key order.",
  "CS-053": "Define Task53.Solve(List<int> a, int n) building a deferred positive query, then adding n before iterating.",
  "CS-054": "Define generic Task54.LastOr<T>(List<T> a, T fallback) returning the last item or the fallback.",
  "CS-055": "Define interface ICount { int Count(); } with classes Real(string[] a) returning a.Length and Empty returning 0.",
  "CS-056": "Define class Stock(int n) with event Action? Sold, Checkout(), and static Test(stock, calls) returning fired events.",
  "CS-057": "Define class Reader : IDisposable with public bool Closed, Dispose() and static Test(mode) returning \"closed\" or \"open\" after using.",
  "CS-058": "Define Task58.Load(int id) async returning \"Atlas\" for 1, \"Comet\" for 2, else null.",
  "CS-059": "Define Task59.Import(int n, CancellationToken token, Action<int> before) checking cancellation before each step and returning items processed.",
  "CS-060": "Define public record Book(int Id, string Title) with Read(string) returning \"Id Title\" or \"handled error\", and RoundTrip() using System.Text.Json.",
};

const path = "packages/curriculum/v2/data/tracks.json";
const tracks = JSON.parse(fs.readFileSync(path, "utf8")) as { id: string; tasks: { id: string; question: string }[] }[];
let changed = 0;
for (const track of tracks) {
  for (const task of track.tasks) {
    const contract = CONTRACTS[task.id];
    if (!contract) continue;
    const base = task.question.split(" Task API:")[0];
    const next = `${base} Task API: ${contract}`;
    if (task.question !== next) {
      task.question = next;
      changed += 1;
    }
  }
}
fs.writeFileSync(path, JSON.stringify(tracks));
console.log(`native contracts updated: ${changed}`);
