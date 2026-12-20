/** Go harness source for the Go native tasks. One task case is selected so tests compile against only the learner's package. */
const CASES: Record<string, string> = {
  "GO-041": `case "GO-041": return fmt.Sprint(Sum(toInts(args[0]))), nil`,
  "GO-042": `case "GO-042": out := capture(func() { Bytes(fmt.Sprint(args[0])) }); return strings.TrimSpace(out), nil`,
  "GO-043": `case "GO-043": return fmt.Sprint(Runes(fmt.Sprint(args[0]))), nil`,
  "GO-044": `case "GO-044": a := toInts(args[0]); r := Copy([2]int{a[0], a[1]}, toInt(args[1])); return fmtInts([]int{r[0], r[1]}), nil`,
  "GO-045": `case "GO-045": return fmtInts(Take(toInts(args[0]))), nil`,
  "GO-046": `case "GO-046": return fmt.Sprint(Size(toStrs(args[0]), fmt.Sprint(args[1]))), nil`,
  "GO-047": `case "GO-047": m := map[int]int{}; pairs, _ := args[0].([]any); for _, p := range pairs { row, _ := p.([]any); m[toInt(row[0])] = toInt(row[1]) }; return Find(m, toInt(args[1])), nil`,
  "GO-048": `case "GO-048": return Encode(toInt(args[0])), nil`,
  "GO-049": `case "GO-049": if args[0] == nil { return fmt.Sprint(Add(nil)), nil }; n := toInt(args[0]); return fmt.Sprint(Add(&n)), nil`,
  "GO-050": `case "GO-050": a, b := Pack(toInt(args[0]), toInt(args[1])); return fmtInts([]int{a, b}), nil`,
  "GO-051": `case "GO-051": if Check(toInt(args[0])) != nil { return "error", nil }; return "ok", nil`,
  "GO-052": `case "GO-052": r := Route{Start: toInt(args[0]), End: toInt(args[1])}; return fmt.Sprint(r.Distance()), nil`,
  "GO-053": `case "GO-053": kind := fmt.Sprint(args[0]); var p Provider; if strings.HasPrefix(kind, "local") { p = Ready{} } else { p = Waiting{} }; return p.Status(), nil`,
  "GO-054": `case "GO-054": return capture(func() { Print(fmt.Sprint(args[0])) }), nil`,
  "GO-055": `case "GO-055": return fmt.Sprint(Count(strings.NewReader(fmt.Sprint(args[0])))), nil`,
  "GO-056": `case "GO-056": return fmt.Sprint(Sum(toInts(args[0]))), nil`,
  "GO-057": `case "GO-057": return fmt.Sprint(Total(toInts(args[0]))), nil`,
  "GO-058": `case "GO-058": ch := make(chan int, 1); if fmt.Sprint(args[0]) == "buffer" { ch <- toInt(args[1]) }; return fmt.Sprint(Try(ch)), nil`,
  "GO-059": `case "GO-059": scenario := fmt.Sprint(args[0]); n := toInt(args[1]); k := toInt(args[2]); ctx, cancel := context.WithCancel(context.Background()); defer cancel(); if scenario == "pre" { cancel() }; before := func(step int) { if scenario == "cancel" && step == k+1 { cancel() } }; return fmt.Sprint(Dispatch(ctx, n, before)), nil`,
  "GO-060": `case "GO-060": return fmt.Sprint(TestRoute(fmt.Sprint(args[0]), fmt.Sprint(args[1]))), nil`,
};

export function goHarness(op: string): string {
  const body = CASES[op] ?? `default: return "", fmt.Errorf("no Go harness case")`;
  return `package main

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"os"
	"strings"
)

var _ = context.Background

func toInt(v any) int {
	switch n := v.(type) {
	case json.Number:
		i, _ := n.Int64()
		return int(i)
	case float64:
		return int(n)
	}
	return 0
}
func toInts(v any) []int {
	arr, _ := v.([]any)
	out := make([]int, len(arr))
	for i, x := range arr {
		out[i] = toInt(x)
	}
	return out
}
func toStrs(v any) []string {
	arr, _ := v.([]any)
	out := make([]string, len(arr))
	for i, x := range arr {
		out[i] = fmt.Sprint(x)
	}
	return out
}
func fmtInts(a []int) string {
	parts := make([]string, len(a))
	for i, x := range a {
		parts[i] = fmt.Sprint(x)
	}
	return "[" + strings.Join(parts, ",") + "]"
}
func capture(fn func()) string {
	old := os.Stdout
	r, w, _ := os.Pipe()
	os.Stdout = w
	fn()
	w.Close()
	os.Stdout = old
	b, _ := io.ReadAll(r)
	return string(b)
}
func run(op string, args []any) (string, error) {
	switch op {
	${body}
	}
	return "", fmt.Errorf("no Go harness case")
}

type caseItem struct {
	Args []any \`json:"args"\`
}
type caseOut struct {
	Ok    bool   \`json:"ok"\`
	Value string \`json:"value,omitempty"\`
	Error string \`json:"error,omitempty"\`
}

func main() {
	task := os.Args[1]
	var cases []caseItem
	dec := json.NewDecoder(os.Stdin)
	dec.UseNumber()
	if err := dec.Decode(&cases); err != nil {
		fmt.Println("__ZORA_NATIVE__[" + \`{"ok":false,"error":"bad input"}\` + "]")
		return
	}
	out := make([]caseOut, 0, len(cases))
	for _, c := range cases {
		func() {
			defer func() {
				if r := recover(); r != nil {
					out = append(out, caseOut{Ok: false, Error: fmt.Sprint(r)})
				}
			}()
			value, err := run(task, c.Args)
			if err != nil {
				out = append(out, caseOut{Ok: false, Error: err.Error()})
			} else {
				out = append(out, caseOut{Ok: true, Value: value})
			}
		}()
	}
	b, _ := json.Marshal(out)
	fmt.Println("__ZORA_NATIVE__" + string(b))
}
`;
}
