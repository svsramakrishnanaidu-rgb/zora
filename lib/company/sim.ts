/** Internet lab simulation. Deterministic, no network calls. */

export type NodeType =
  | "client"
  | "dns"
  | "cdn"
  | "loadbalancer"
  | "gateway"
  | "frontend"
  | "backend"
  | "database"
  | "redis"
  | "queue"
  | "storage"
  | "auth"
  | "ai";

export type SimNode = { id: string; type: NodeType; x: number; y: number; name?: string };
export type SimLink = { from: string; to: string };

export const NODE_CATALOG: {
  type: NodeType;
  label: string;
  capacity: number;
  latency: number;
  cost: number;
  description: string;
  colour: string;
}[] = [
  { type: "client", label: "Client", capacity: 100000, latency: 0, cost: 0, description: "The browser. Starts the request.", colour: "#94a3b8" },
  { type: "dns", label: "DNS", capacity: 20000, latency: 20, cost: 1, description: "Finds the address. A slow DNS delays every request.", colour: "#60a5fa" },
  { type: "cdn", label: "CDN", capacity: 15000, latency: 25, cost: 2, description: "Serves cached static files close to the user.", colour: "#38bdf8" },
  { type: "loadbalancer", label: "Load balancer", capacity: 12000, latency: 5, cost: 3, description: "Spreads traffic over several servers.", colour: "#22d3ee" },
  { type: "gateway", label: "API gateway", capacity: 6000, latency: 10, cost: 3, description: "Checks auth and routes API calls.", colour: "#2dd4bf" },
  { type: "frontend", label: "Frontend server", capacity: 2500, latency: 30, cost: 2, description: "Renders pages. Cheap to scale.", colour: "#a78bfa" },
  { type: "backend", label: "Backend server", capacity: 1800, latency: 40, cost: 4, description: "Runs the business logic.", colour: "#f472b6" },
  { type: "database", label: "Database", capacity: 900, latency: 15, cost: 6, description: "Stores rows. Usually the first bottleneck.", colour: "#fbbf24" },
  { type: "redis", label: "Redis cache", capacity: 9000, latency: 2, cost: 2, description: "Answers repeated reads quickly.", colour: "#fb923c" },
  { type: "queue", label: "Message queue", capacity: 5000, latency: 8, cost: 2, description: "Moves slow work out of the request.", colour: "#a3e635" },
  { type: "storage", label: "Object storage", capacity: 7000, latency: 35, cost: 1, description: "Holds files and images.", colour: "#facc15" },
  { type: "auth", label: "Auth service", capacity: 4000, latency: 12, cost: 2, description: "Issues and checks sessions.", colour: "#e879f9" },
  { type: "ai", label: "AI service", capacity: 200, latency: 900, cost: 8, description: "Slow, expensive and needs a queue and a limit.", colour: "#c084fc" },
];

export function catalogFor(type: NodeType) {
  return NODE_CATALOG.find((row) => row.type === type) ?? NODE_CATALOG[0];
}

export type SimInput = {
  nodes: SimNode[];
  links: SimLink[];
  trafficRps: number;
  /** Node id to slow down (database slowdown) or fail. */
  degradedId?: string | null;
  failedId?: string | null;
  latencyMultiplier?: number;
  replicas?: Record<string, number>;
};

export type SimResult = {
  capacity: number;
  throughput: number;
  latencyMs: number;
  bottleneck: { id: string; label: string; capacity: number } | null;
  issues: string[];
  healthy: boolean;
  cost: number;
};

/** Depth first reachability from the client. */
function reachable(entryIds: string[], links: SimLink[]): Set<string> {
  const seen = new Set<string>(entryIds);
  const stack = [...entryIds];
  while (stack.length > 0) {
    const current = stack.pop()!;
    for (const link of links) {
      if (link.from === current && !seen.has(link.to)) {
        seen.add(link.to);
        stack.push(link.to);
      }
    }
  }
  return seen;
}

export function simulate(input: SimInput): SimResult {
  const issues: string[] = [];
  const nodes = input.nodes.filter((node) => node.id !== input.failedId);
  if (input.nodes.length === 0) {
    return { capacity: 0, throughput: 0, latencyMs: 0, bottleneck: null, issues: ["The design is empty. Drag a client and a backend in."], healthy: false, cost: 0 };
  }
  const entry = input.nodes.find((node) => node.type === "client") ?? input.nodes[0];
  const set = reachable([entry.id], input.links.filter((link) => link.from !== input.failedId && link.to !== input.failedId));
  const used = input.nodes.filter((node) => set.has(node.id));
  if (used.length === 1) issues.push("Nothing is connected to the client. Add links.");

  let capacity = Number.POSITIVE_INFINITY;
  let latency = 0;
  let cost = 0;
  let bottleneck: SimResult["bottleneck"] = null;

  for (const node of used) {
    const base = catalogFor(node.type);
    const replicas = Math.max(1, Math.min(20, input.replicas?.[node.id] ?? 1));
    let nodeCapacity = base.capacity * replicas;
    const degraded = node.id === input.degradedId;
    if (degraded) nodeCapacity = Math.round(nodeCapacity * 0.35);
    latency += base.latency * (input.latencyMultiplier ?? 1) * (degraded ? 2.5 : 1);
    cost += base.cost * replicas;
    if (nodeCapacity < capacity) {
      capacity = nodeCapacity;
      bottleneck = { id: node.id, label: node.name ?? base.label, capacity: Math.round(nodeCapacity) };
    }
    if (degraded) issues.push(`${base.label} is degraded. Its capacity is at 35%, and its latency is higher.`);
  }

  if (!Number.isFinite(capacity)) capacity = 0;
  if (!input.nodes.some((node) => node.type === "database") && input.nodes.some((node) => node.type === "backend")) {
    issues.push("A backend without a database in the design is only for stateless tests.");
  }
  if (input.nodes.some((node) => node.type === "ai") && !input.nodes.some((node) => node.type === "queue")) {
    issues.push("A slow AI service without a queue blocks the request. Put the work in a queue.");
  }
  if (input.nodes.some((node) => node.type === "database") && !input.nodes.some((node) => node.type === "redis") && input.trafficRps > 700) {
    issues.push("High read traffic with no cache hits the database every time.");
  }
  if (input.trafficRps > capacity) {
    issues.push(`Traffic ${Math.round(input.trafficRps)} rps is above capacity ${Math.round(capacity)} rps. Requests will queue and time out.`);
  }
  const throughput = Math.min(input.trafficRps, capacity);
  const latencyMs = Math.round(latency + Math.max(0, input.trafficRps - capacity) / Math.max(1, capacity) * 500);
  return {
    capacity: Math.round(capacity),
    throughput: Math.round(throughput),
    latencyMs,
    bottleneck,
    issues,
    healthy: issues.length === 0,
    cost,
  };
}

/** Grows traffic over time and returns a series for the chart. */
export function trafficSeries(input: Omit<SimInput, "trafficRps"> & { start: number; growth: number; steps: number }): { rps: number; capacity: number; latency: number }[] {
  const rows: { rps: number; capacity: number; latency: number }[] = [];
  for (let step = 0; step < input.steps; step += 1) {
    const rps = Math.round(input.start * (1 + input.growth) ** step);
    const result = simulate({ ...input, trafficRps: rps });
    rows.push({ rps, capacity: result.capacity, latency: result.latencyMs });
  }
  return rows;
}

export function defaultLab(): { nodes: SimNode[]; links: SimLink[] } {
  return {
    nodes: [
      { id: "c1", type: "client", x: 60, y: 260 },
      { id: "d1", type: "dns", x: 180, y: 260 },
      { id: "l1", type: "loadbalancer", x: 300, y: 260 },
      { id: "f1", type: "frontend", x: 430, y: 180 },
      { id: "b1", type: "backend", x: 430, y: 340 },
      { id: "db1", type: "database", x: 590, y: 340 },
    ],
    links: [
      { from: "c1", to: "d1" },
      { from: "d1", to: "l1" },
      { from: "l1", to: "f1" },
      { from: "l1", to: "b1" },
      { from: "b1", to: "db1" },
    ],
  };
}
