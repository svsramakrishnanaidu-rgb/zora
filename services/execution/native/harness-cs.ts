/** C# harness source for the C# native tasks. Only the selected task's invocation is generated. */
const CASES: Record<string, string> = {
  "CS-041": `return Task41.Solve(a[0].GetInt32()).ToString();`,
  "CS-042": `return Task42.Solve(a[0].GetString() ?? "");`,
  "CS-043": `int? v = a[0].ValueKind == JsonValueKind.Null ? (int?)null : a[0].GetInt32(); return Task43.Solve(v).ToString();`,
  "CS-044": `return Task44.Solve(a[0].GetInt32());`,
  "CS-045": `return Task45.Solve(a[0].GetInt32());`,
  "CS-046": `return FmtPair(Task46.Solve(a[0].GetInt32(), a[1].GetInt32()));`,
  "CS-047": `var b = new Book(a[0].GetInt32()); return FmtPair(b.Change(a[1].GetInt32()));`,
  "CS-048": `return FmtInts(Task48.Solve(IntList(a[0]), a[1].GetInt32()));`,
  "CS-049": `return Task49.Solve(a[0].GetInt32());`,
  "CS-050": `return Task50.Solve(Ints(a[0])).ToString();`,
  "CS-051": `return FmtInts(Task51.Solve(Ints(a[0])));`,
  "CS-052": `return FmtInts(Task52.Solve(Strs(a[0])));`,
  "CS-053": `return FmtInts(Task53.Solve(IntList(a[0]), a[1].GetInt32()));`,
  "CS-054": `var kind = a[0].GetString(); if (kind == "int") return Task54.LastOr<int>(IntList(a[1]), a[2].GetInt32()).ToString(); return Task54.LastOr<string>(StrList(a[1]), a[2].GetString() ?? "");`,
  "CS-055": `ICount c = a[0].GetString() == "real" ? new Real(Strs(a[1])) : new Empty(); return c.Count().ToString();`,
  "CS-056": `return Stock.Test(a[0].GetInt32(), a[1].GetInt32()).ToString();`,
  "CS-057": `return Reader.Test(a[0].GetString() ?? "normal");`,
  "CS-058": `var r = await Task58.Load(a[0].GetInt32()); return r ?? "missing";`,
  "CS-059": `string mode = a[0].GetString() ?? "none"; int n = a[1].GetInt32(); int k = a[2].GetInt32(); using var cts = new System.Threading.CancellationTokenSource(); if (mode == "pre") cts.Cancel(); Action<int> before = step => { if (mode == "cancel" && step == k + 1) cts.Cancel(); }; return Task59.Import(n, cts.Token, before).ToString();`,
  "CS-060": `var mode = a[0].GetString(); if (mode == "roundtrip") return new Book(a[1].GetInt32(), a[2].GetString() ?? "").RoundTrip(); return Book.Read(a[1].GetString() ?? "");`,
};

export function csHarness(op: string): string {
  const body = CASES[op] ?? `throw new Exception("no C# harness case");`;
  return `#nullable enable
using System;
using System.Linq;
using System.Collections.Generic;
using System.Threading;
using System.Threading.Tasks;
using System.Text.Json;

${LEARNER_MARKER}

public static class ZoraHarness {
  static string FmtInts(IEnumerable<int> a) => "[" + string.Join(",", a) + "]";
  static string FmtPair((int x, int y) p) => "[" + p.x + "," + p.y + "]";
  static int[] Ints(JsonElement e) => e.EnumerateArray().Select(x => x.GetInt32()).ToArray();
  static string[] Strs(JsonElement e) => e.EnumerateArray().Select(x => x.GetString() ?? "").ToArray();
  static List<int> IntList(JsonElement e) => e.EnumerateArray().Select(x => x.GetInt32()).ToList();
  static List<string> StrList(JsonElement e) => e.EnumerateArray().Select(x => x.GetString() ?? "").ToList();
  public static async Task Main(string[] args) {
    string task = args.Length > 0 ? args[0] : "";
    string input = Console.In.ReadToEnd();
    using var doc = JsonDocument.Parse(input);
    var list = new List<Dictionary<string, object?>>();
    foreach (var c in doc.RootElement.EnumerateArray()) {
      var a = c.GetProperty("args");
      try { var value = await Run(task, a); list.Add(new() { { "ok", true }, { "value", value } }); }
      catch (Exception e) { list.Add(new() { { "ok", false }, { "error", e.GetType().Name + ": " + e.Message } }); }
    }
    Console.WriteLine("__ZORA_NATIVE__" + JsonSerializer.Serialize(list));
  }
  static async Task<string> Run(string op, JsonElement a) {
    ${body}
    throw new Exception("no C# harness case");
  }
}
`;
}

export const LEARNER_MARKER = "/*__LEARNER_CODE__*/";
