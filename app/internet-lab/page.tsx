"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowsClockwise, Database, Lightning, LinkSimple, Plus, Trash, Warning } from "@phosphor-icons/react";
import { AppShell } from "@/frontend/components/AppShell";
import { Badge, Button, Panel } from "@/frontend/components/ui";
import { LineChart } from "@/frontend/components/charts";
import { NODE_CATALOG, catalogFor, defaultLab, simulate, trafficSeries, type NodeType, type SimLink, type SimNode } from "@/backend/company/sim";

const PRESETS: { id: string; label: string; detail: string; build: () => { nodes: SimNode[]; links: SimLink[] } }[] = [
  { id: "basic", label: "Basic app", detail: "DNS → balance → backend → database", build: defaultLab },
  {
    id: "cached",
    label: "Cached reads",
    detail: "Adds Redis beside the database",
    build: () => {
      const base = defaultLab();
      base.nodes.push({ id: "r1", type: "redis", x: 590, y: 220 });
      base.links.push({ from: "b1", to: "r1" });
      return base;
    },
  },
  {
    id: "scaled",
    label: "Scaled stack",
    detail: "CDN, gateway, auth, queue and storage",
    build: () => ({
      nodes: [
        { id: "c1", type: "client", x: 40, y: 280 },
        { id: "d1", type: "dns", x: 150, y: 280 },
        { id: "cdn1", type: "cdn", x: 150, y: 140 },
        { id: "l1", type: "loadbalancer", x: 270, y: 280 },
        { id: "g1", type: "gateway", x: 380, y: 280 },
        { id: "a1", type: "auth", x: 380, y: 150 },
        { id: "f1", type: "frontend", x: 500, y: 200 },
        { id: "b1", type: "backend", x: 500, y: 330 },
        { id: "r1", type: "redis", x: 620, y: 260 },
        { id: "db1", type: "database", x: 620, y: 380 },
        { id: "q1", type: "queue", x: 620, y: 150 },
        { id: "s1", type: "storage", x: 620, y: 70 },
      ],
      links: [
        { from: "c1", to: "d1" },
        { from: "c1", to: "cdn1" },
        { from: "d1", to: "l1" },
        { from: "l1", to: "g1" },
        { from: "g1", to: "a1" },
        { from: "g1", to: "f1" },
        { from: "g1", to: "b1" },
        { from: "b1", to: "r1" },
        { from: "b1", to: "db1" },
        { from: "b1", to: "q1" },
        { from: "f1", to: "s1" },
      ],
    }),
  },
];

const KEY = "zora.internetlab.v1";

export default function InternetLabPage() {
  const [nodes, setNodes] = useState<SimNode[]>([]);
  const [links, setLinks] = useState<SimLink[]>([]);
  const [traffic, setTraffic] = useState(500);
  const [selected, setSelected] = useState<string | null>(null);
  const [linkFrom, setLinkFrom] = useState<string | null>(null);
  const [degraded, setDegraded] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [replicas, setReplicas] = useState<Record<string, number>>({});
  const [loaded, setLoaded] = useState(false);
  const canvas = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: string; dx: number; dy: number } | null>(null);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(KEY);
      if (raw) {
        const data = JSON.parse(raw) as { nodes: SimNode[]; links: SimLink[]; replicas?: Record<string, number> };
        if (Array.isArray(data.nodes) && data.nodes.length > 0) {
          setNodes(data.nodes);
          setLinks(data.links ?? []);
          setReplicas(data.replicas ?? {});
        }
      }
    } catch {
      // Ignore a broken saved layout.
    }
    setLoaded(true);
  }, []);

  useEffect(() => {
    if (!loaded) return;
    window.localStorage.setItem(KEY, JSON.stringify({ nodes, links, replicas }));
  }, [nodes, links, replicas, loaded]);

  const result = useMemo(() => simulate({ nodes, links, trafficRps: traffic, degradedId: degraded, failedId: failed, replicas }), [nodes, links, traffic, degraded, failed, replicas]);
  const series = useMemo(() => trafficSeries({ nodes, links, start: 100, growth: 0.35, steps: 10, degradedId: degraded, failedId: failed, replicas }), [nodes, links, degraded, failed, replicas]);

  const addNode = (type: NodeType) => {
    const id = `${type}-${Date.now().toString(36).slice(-4)}`;
    const count = nodes.length;
    setNodes((value) => [...value, { id, type, x: 120 + (count % 4) * 150, y: 90 + Math.floor(count / 4) * 130 }]);
    setSelected(id);
  };

  const pointerDown = (event: React.PointerEvent, node: SimNode) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    const rect = canvas.current?.getBoundingClientRect();
    drag.current = { id: node.id, dx: event.clientX - (rect?.left ?? 0) - node.x, dy: event.clientY - (rect?.top ?? 0) - node.y };
    setSelected(node.id);
  };
  const pointerMove = (event: React.PointerEvent) => {
    if (!drag.current) return;
    const rect = canvas.current?.getBoundingClientRect();
    const { id, dx, dy } = drag.current;
    setNodes((value) => value.map((node) => (node.id === id ? { ...node, x: Math.max(0, Math.min(880, event.clientX - (rect?.left ?? 0) - dx)), y: Math.max(0, Math.min(460, event.clientY - (rect?.top ?? 0) - dy)) } : node)));
  };
  const pointerUp = () => { drag.current = null; };

  const clickNode = (id: string) => {
    if (linkFrom && linkFrom !== id) {
      setLinks((value) => (value.some((link) => link.from === linkFrom && link.to === id) ? value : [...value, { from: linkFrom, to: id }]));
      setLinkFrom(null);
      return;
    }
    setSelected(id);
  };

  const reset = () => {
    const base = defaultLab();
    setNodes(base.nodes);
    setLinks(base.links);
    setDegraded(null);
    setFailed(null);
    setReplicas({});
    setTraffic(500);
  };

  const nodeRows = useCallback((array: SimNode[], linkArray: SimLink[]) => {
    const byId = new Map(array.map((node) => [node.id, node]));
    return linkArray.flatMap((link) => {
      const from = byId.get(link.from);
      const to = byId.get(link.to);
      if (!from || !to) return [];
      return [{ x1: from.x + 60, y1: from.y + 28, x2: to.x + 60, y2: to.y + 28, id: `${link.from}-${link.to}` }];
    });
  }, []);

  const selectedNode = nodes.find((node) => node.id === selected) ?? null;

  return (
    <AppShell wide>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="caption-4 tracking-[0.14em] text-cyan uppercase">Internet lab</p>
          <h1 className="heading-4 mt-1">Build a system, then break it</h1>
          <p className="body-6 mt-1 max-w-[680px] text-muted">
            Drag nodes, connect them, and add traffic. The numbers are a teaching model, not a production benchmark.
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {PRESETS.map((preset) => (
            <Button key={preset.id} size="sm" variant="secondary" onClick={() => { const base = preset.build(); setNodes(base.nodes); setLinks(base.links); setDegraded(null); setFailed(null); }} title={preset.detail}>
              {preset.label}
            </Button>
          ))}
          <Button size="sm" variant="ghost" onClick={reset}><ArrowsClockwise size={12} aria-hidden="true" /> Reset</Button>
        </div>
      </div>

      <div className="mt-3 grid gap-3 xl:grid-cols-[1fr_320px]">
        <div>
          <Panel className="p-2">
            <div className="mb-2 flex flex-wrap gap-1">
              {NODE_CATALOG.filter((item) => item.type !== "client").map((item) => (
                <button key={item.type} type="button" onClick={() => addNode(item.type)} title={item.description} className="flex items-center gap-1 rounded border border-line-soft bg-abyss px-1.5 py-1 text-[11px] text-muted hover:border-line hover:text-ink">
                  <Plus size={10} aria-hidden="true" /> {item.label}
                </button>
              ))}
            </div>
            <div
              ref={canvas}
              onPointerMove={pointerMove}
              onPointerUp={pointerUp}
              className="relative h-[500px] w-full touch-none overflow-hidden rounded-lg border border-line-soft bg-[radial-gradient(circle_at_1px_1px,#1a2743_1px,transparent_0)] bg-[length:22px_22px]"
              aria-label="System design canvas"
            >
              <svg className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true">
                {nodeRows(nodes, links).map((line) => (
                  <line key={line.id} x1={line.x1} y1={line.y1} x2={line.x2} y2={line.y2} stroke={failed && (line.id.includes(failed)) ? "#f43f5e" : "#2b3d61"} strokeWidth="1.6" strokeDasharray={line.id.includes(degraded ?? "__") ? "4 4" : undefined} />
                ))}
              </svg>
              {nodes.map((node) => {
                const info = catalogFor(node.type);
                const isFailed = node.id === failed;
                const isDegraded = node.id === degraded;
                return (
                  <button
                    key={node.id}
                    type="button"
                    onPointerDown={(event) => pointerDown(event, node)}
                    onClick={() => clickNode(node.id)}
                    aria-pressed={selected === node.id}
                    className={`absolute w-[120px] rounded-lg border px-2 py-1.5 text-left text-[11px] ${selected === node.id ? "border-cyan bg-panel-2" : "border-line bg-panel"} ${isFailed ? "opacity-40" : ""}`}
                    style={{ left: node.x, top: node.y }}
                  >
                    <span className="flex items-center gap-1">
                      <span className="h-2 w-2 rounded-full" style={{ background: info.colour }} aria-hidden="true" />
                      <span className="truncate text-ink">{node.name ?? info.label}</span>
                    </span>
                    <span className="caption-5 block text-dim">{(replicas[node.id] ?? 1) > 1 ? `×${replicas[node.id]} · ` : ""}{Math.round(info.capacity * (replicas[node.id] ?? 1) * (isDegraded ? 0.35 : 1))} rps</span>
                    {isDegraded ? <span className="text-[10px] text-gold">degraded</span> : null}
                    {isFailed ? <span className="text-[10px] text-crimson">failed</span> : null}
                  </button>
                );
              })}
            </div>
          </Panel>

          <Panel className="mt-2 p-3">
            <div className="flex flex-wrap items-center gap-2">
              <label className="caption-3 flex items-center gap-2 text-muted">
                Traffic
                <input type="range" min={10} max={20000} step={10} value={traffic} onChange={(event) => setTraffic(Number(event.target.value))} className="w-44" aria-label="Traffic in requests per second" />
                <span className="w-16 text-right text-ink">{traffic} rps</span>
              </label>
              <span className="h-4 w-px bg-line" aria-hidden="true" />
              <Button size="sm" variant="secondary" disabled={!selected} onClick={() => setLinkFrom(selected)}><LinkSimple size={12} aria-hidden="true" /> {linkFrom ? "Pick target" : "Connect"}</Button>
              <Button size="sm" variant="ghost" disabled={!selected} onClick={() => { setDegraded(selected); setFailed(failed === selected ? null : failed); }}><Database size={12} aria-hidden="true" /> Degrade</Button>
              <Button size="sm" variant="ghost" disabled={!selected} onClick={() => { setFailed(failed === selected ? null : selected); setDegraded(degraded === selected ? null : degraded); }}><Lightning size={12} aria-hidden="true" /> Fail</Button>
              <Button size="sm" variant="ghost" disabled={!selected} onClick={() => setReplicas((value) => ({ ...value, [selected!]: Math.min(8, (value[selected!] ?? 1) + 1) }))}>+ Replica</Button>
              <Button size="sm" variant="ghost" disabled={!selected} onClick={() => { setNodes((value) => value.filter((node) => node.id !== selected)); setLinks((value) => value.filter((link) => link.from !== selected && link.to !== selected)); setSelected(null); }}><Trash size={12} aria-hidden="true" /></Button>
            </div>
            <p className="caption-5 mt-1 text-dim">
              {selectedNode ? `${catalogFor(selectedNode.type).label}: ${catalogFor(selectedNode.type).description}` : "Select a node to connect, degrade, fail or copy it."}
            </p>
          </Panel>
        </div>

        <div className="space-y-2">
          <Panel className="p-3">
            <p className="caption-4 tracking-[0.14em] text-dim uppercase">Simulation</p>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <div><p className="title-2">{result.capacity}</p><p className="caption-5 text-dim">capacity rps</p></div>
              <div><p className="title-2">{result.throughput}</p><p className="caption-5 text-dim">served rps</p></div>
              <div><p className="title-2">{result.latencyMs} ms</p><p className="caption-5 text-dim">latency</p></div>
              <div><p className="title-2">{result.cost}</p><p className="caption-5 text-dim">cost units</p></div>
            </div>
            <p className="caption-3 mt-2 text-muted">Bottleneck: {result.bottleneck ? `${result.bottleneck.label} at ${result.bottleneck.capacity} rps` : "none"}</p>
            <Badge tone={result.healthy ? "mint" : "gold"}>{result.healthy ? "healthy" : `${result.issues.length} issue(s)`}</Badge>
            <ul className="mt-2 space-y-1">
              {result.issues.map((issue) => (
                <li key={issue} className="caption-5 flex items-start gap-1 text-muted"><Warning size={11} className="mt-0.5 shrink-0 text-gold" aria-hidden="true" /> {issue}</li>
              ))}
            </ul>
          </Panel>
          <Panel className="p-3">
            <p className="caption-4 tracking-[0.14em] text-dim uppercase">Traffic growth</p>
            <LineChart data={series.map((row) => ({ label: `${row.rps}`, value: row.capacity }))} label="Capacity under growing traffic" height={100} />
            <p className="caption-5 mt-1 text-dim">Capacity stays flat while traffic grows. The line where the two meet is your scale point.</p>
          </Panel>
          <Panel className="p-3">
            <p className="caption-4 tracking-[0.14em] text-dim uppercase">Failures to try</p>
            <ul className="caption-5 mt-1 space-y-1 text-dim">
              <li>• Degrade the database at 800 rps and watch latency.</li>
              <li>• Fail the load balancer. Nothing below it receives traffic.</li>
              <li>• Add an AI node without a queue.</li>
              <li>• Raise replicas on the bottleneck only.</li>
            </ul>
          </Panel>
        </div>
      </div>
    </AppShell>
  );
}
