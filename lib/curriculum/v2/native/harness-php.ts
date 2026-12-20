/** PHP CLI harness source for the PHP native tasks. Runs all cases in one process. */
export const PHP_HARNESS = `<?php
declare(strict_types=1);
require __DIR__ . "/learner.php";
$task = $argv[1] ?? "";
$cases = json_decode(stream_get_contents(STDIN), true);
function need(string $name) {
    if (!function_exists($name)) throw new RuntimeException("function '" . $name . "' is missing");
    return $name;
}
function fmtArr(array $a): string {
    if (count($a) === 0) return "[]";
    $parts = [];
    foreach ($a as $x) {
        if (is_string($x) && !is_numeric($x)) $parts[] = $x;
        else $parts[] = json_encode($x);
    }
    return "[" . implode(",", $parts) . "]";
}
function fmtBool($v): string { return $v ? "true" : "false"; }
function run(string $op, array $args) {
    switch ($op) {
        case "PHP-041": {
            $f = need("twice");
            try { return (string)$f($args[0]); }
            catch (TypeError $e) { return "TypeError"; }
        }
        case "PHP-042": return (string)need("solve")($args[0]);
        case "PHP-043": return fmtBool(need("solve")($args[0]));
        case "PHP-044": {
            $r = (string)need("solve")($args[0]);
            return $r === "" ? "empty text" : $r;
        }
        case "PHP-045": return fmtArr(need("solve")($args[0]));
        case "PHP-046": return fmtBool(need("solve")($args[0]));
        case "PHP-047": return (string)need("solve")($args[0]);
        case "PHP-048": return (string)need("solve")($args[0]);
        case "PHP-049": {
            $r = need("solve")($args[0], $args[1]);
            return fmtArr($r[0]) . " " . fmtArr($r[1]);
        }
        case "PHP-050": {
            $make = need("discount");
            $fn = $make($args[1]);
            if (!is_callable($fn)) throw new RuntimeException("discount must return a callable");
            return (string)$fn($args[0]);
        }
        case "PHP-051": {
            if (!class_exists("Item")) throw new RuntimeException("class Item is missing");
            $item = new Item($args[0]);
            return (string)$item->reserve($args[1]);
        }
        case "PHP-052": {
            $f = need("total");
            if ($args[1] === null) return (string)$f(cost: $args[0]);
            return (string)$f(quantity: $args[1], cost: $args[0]);
        }
        case "PHP-053": {
            $r = need("find")($args[0]);
            return $r === null ? "null" : (string)$r;
        }
        case "PHP-054": return (string)need("solve")($args[0]);
        case "PHP-055": {
            $out = [];
            foreach (need("positive")($args[0]) as $v) $out[] = $v;
            return fmtArr($out);
        }
        case "PHP-056": return (string)need("solve")($args[0]);
        case "PHP-057": return (string)need("solve")($args[0]);
        case "PHP-058": {
            $r = need("solve")($args[0]);
            return (string)$r;
        }
        case "PHP-059": {
            $f = need("findLabel");
            $r = $f((int)$args[0]);
            return $r === false || $r === null || $r === "" ? "missing" : (string)$r;
        }
        case "PHP-060": {
            $f = need("cart");
            if (session_status() !== PHP_SESSION_ACTIVE) session_start();
            $_SESSION["qty"] = 0;
            foreach ($args[0] as $step) $f($step[0], $step[1]);
            return (string)($_SESSION["qty"] ?? 0);
        }
        default: throw new RuntimeException("no PHP harness case");
    }
}
$out = [];
foreach ($cases as $case) {
    try { $out[] = ["ok" => true, "value" => (string)run($task, $case["args"])]; }
    catch (Throwable $e) { $out[] = ["ok" => false, "error" => $e->getMessage()]; }
}
echo "__ZORA_NATIVE__" . json_encode($out) . PHP_EOL;
`;
