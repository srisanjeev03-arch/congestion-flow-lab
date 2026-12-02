import { useEffect, useMemo, useState, type ReactNode } from "react";
import { createFileRoute } from "@tanstack/react-router";
import {
  Activity,
  ArrowRight,
  BarChart3,
  CircleDot,
  Gauge,
  GitCompare,
  Network,
  Pause,
  Play,
  RotateCcw,
  Scale,
  Server,
  ShieldAlert,
  Timer,
} from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";
import {
  advanceSimulation,
  createSimulation,
  DEFAULT_SIMULATION_CONFIG,
  getSimulationMetrics,
  runScenario,
  type QueueManagement,
  type SimulationConfig,
  type SimulationState,
  type TcpAlgorithm,
} from "@/lib/congestion-simulator";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "QueueLab | Network Congestion Simulator" },
      {
        name: "description",
        content:
          "Simulate TCP congestion control, queue behavior, packet loss and fairness across shared network flows.",
      },
      { property: "og:title", content: "QueueLab | Network Congestion Simulator" },
      {
        property: "og:description",
        content:
          "Simulate TCP congestion control, queue behavior, packet loss and fairness across shared network flows.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

type ViewMode = "live" | "compare";
type LiveChartKind = "windows" | "queue" | "loss" | "utilization";

const FLOW_COLORS = ["text-chart-1", "text-chart-2", "text-chart-3", "text-chart-4", "text-chart-5", "text-primary"];
const CHART_TOKENS = ["--chart-1", "--chart-2", "--chart-3", "--chart-4", "--chart-5"];
const CHART_AXIS_TICK = { fill: "var(--muted-foreground)", fontSize: 10 };

function Index() {
  const [config, setConfig] = useState<SimulationConfig>(DEFAULT_SIMULATION_CONFIG);
  const [state, setState] = useState<SimulationState>(() => createSimulation(DEFAULT_SIMULATION_CONFIG));
  const [isRunning, setIsRunning] = useState(false);
  const [view, setView] = useState<ViewMode>("live");

  useEffect(() => {
    if (!isRunning) return;
    const timer = window.setInterval(() => {
      setState((current) => advanceSimulation(current, config));
    }, 560);
    return () => window.clearInterval(timer);
  }, [config, isRunning]);

  useEffect(() => {
    if (state.round >= config.rounds) setIsRunning(false);
  }, [config.rounds, state.round]);

  const updateConfig = (change: Partial<SimulationConfig>) => {
    const nextConfig = { ...config, ...change };
    setIsRunning(false);
    setConfig(nextConfig);
    setState(createSimulation(nextConfig));
  };

  const resetSimulation = () => {
    setIsRunning(false);
    setState(createSimulation(config));
  };

  const metrics = getSimulationMetrics(state, config.capacity);
  const latestSample = state.history.at(-1);
  const isComplete = state.round >= config.rounds;
  const statusLabel = isRunning ? "RUNNING" : isComplete ? "COMPLETE" : state.round > 0 ? "PAUSED" : "READY";

  const comparison = useMemo(() => {
    const tahoe = runScenario(config, "Tahoe", config.queueManagement);
    const reno = runScenario(config, "Reno", config.queueManagement);
    const dropTail = runScenario(config, config.algorithm, "Drop-Tail");
    const red = runScenario(config, config.algorithm, "RED");
    const tcpPoints = tahoe.history.map((sample, index) => ({
      round: sample.round,
      Tahoe: sample.windows.length > 0 ? sample.windows.reduce((sum, value) => sum + value, 0) / sample.windows.length : 0,
      Reno: reno.history[index]?.windows.reduce((sum, value) => sum + value, 0) / (reno.history[index]?.windows.length || 1) || 0,
    }));
    const queuePoints = dropTail.history.map((sample, index) => ({
      round: sample.round,
      "Drop-Tail": sample.queueLength,
      RED: red.history[index]?.queueLength ?? 0,
    }));
    return {
      tcpPoints,
      queuePoints,
      cases: [
        { name: "Tahoe", detail: `TCP · ${config.queueManagement}`, state: tahoe },
        { name: "Reno", detail: `TCP · ${config.queueManagement}`, state: reno },
        { name: "Drop-Tail", detail: `Queue · ${config.algorithm}`, state: dropTail },
        { name: "RED", detail: `Queue · ${config.algorithm}`, state: red },
      ],
    };
  }, [config]);

  return (
    <div className="dashboard-shell">
      <header className="flex min-h-[74px] flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3 md:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <div className="grid size-10 shrink-0 place-items-center rounded-md border border-primary/25 bg-primary/10 text-primary">
            <Network className="size-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
                QueueLab <span className="text-primary">/</span> network lab 01
              </p>
            </div>
            <h1 className="truncate text-lg font-semibold leading-tight md:text-xl">
              Congestion control simulator
            </h1>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="mr-1 flex items-center gap-2 rounded-md border border-border bg-muted/50 px-3 py-2 font-mono text-[10px] text-muted-foreground">
            <span className={`size-1.5 rounded-full ${isRunning ? "status-pulse bg-status-good" : isComplete ? "bg-status-warn" : "bg-muted-foreground"}`} />
            <span>{statusLabel}</span>
            <span className="text-border">·</span>
            <span>ROUND {state.round}/{config.rounds}</span>
          </div>
          <Button
            type="button"
            onClick={() => setIsRunning((running) => !running)}
            disabled={isComplete}
            className="min-w-[142px]"
          >
            {isRunning ? <Pause aria-hidden="true" /> : <Play aria-hidden="true" />}
            {isRunning ? "Pause" : state.round > 0 ? "Resume" : "Start simulation"}
          </Button>
          <Button
            type="button"
            variant="outline"
            size="icon"
            onClick={resetSimulation}
            aria-label="Reset simulation"
            title="Reset simulation"
          >
            <RotateCcw aria-hidden="true" />
          </Button>
        </div>
      </header>

      <div className="dashboard-layout">
        <aside className="control-rail flex flex-col">
          <div className="control-section space-y-4 p-4">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-semibold uppercase tracking-[0.08em]">Simulation setup</h2>
              <span className="font-mono text-[10px] text-muted-foreground">01—04</span>
            </div>
            <Select
              value={config.algorithm}
              onValueChange={(value) => {
                if (value === "Tahoe" || value === "Reno" || value === "Uncontrolled") {
                  updateConfig({ algorithm: value });
                }
              }}
            >
              <div className="space-y-2">
                <label className="text-xs text-muted-foreground">TCP algorithm</label>
                <SelectTrigger aria-label="TCP algorithm">
                  <SelectValue />
                </SelectTrigger>
              </div>
              <SelectContent>
                <SelectItem value="Tahoe">Tahoe</SelectItem>
                <SelectItem value="Reno">Reno</SelectItem>
                <SelectItem value="Uncontrolled">Uncontrolled · fixed window</SelectItem>
              </SelectContent>
            </Select>
            <Select
              value={config.queueManagement}
              onValueChange={(value) => {
                if (value === "Drop-Tail" || value === "RED") {
                  updateConfig({ queueManagement: value });
                }
              }}
            >
              <div className="space-y-2">
                <label className="text-xs text-muted-foreground">Queue management</label>
                <SelectTrigger aria-label="Queue management">
                  <SelectValue />
                </SelectTrigger>
              </div>
              <SelectContent>
                <SelectItem value="Drop-Tail">Drop-Tail</SelectItem>
                <SelectItem value="RED">RED · early random drop</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="control-section space-y-5 p-4">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-semibold uppercase tracking-[0.08em]">Link parameters</h2>
              <Activity className="size-4 text-muted-foreground" aria-hidden="true" />
            </div>
            <SliderControl
              label="Number of flows"
              value={config.flowCount}
              min={1}
              max={6}
              step={1}
              suffix="flows"
              onChange={(flowCount) => updateConfig({ flowCount })}
            />
            <SliderControl
              label="Link capacity"
              value={config.capacity}
              min={4}
              max={36}
              step={2}
              suffix="pkt / round"
              onChange={(capacity) => updateConfig({ capacity })}
            />
            <SliderControl
              label="Buffer size"
              value={config.bufferSize}
              min={12}
              max={96}
              step={4}
              suffix="packets"
              onChange={(bufferSize) => updateConfig({ bufferSize })}
            />
            <SliderControl
              label="Simulation length"
              value={config.rounds}
              min={20}
              max={160}
              step={20}
              suffix="rounds"
              onChange={(rounds) => updateConfig({ rounds })}
            />
          </div>

          <div className="mt-auto border-t border-border p-4">
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <CircleDot className="size-3.5 text-primary" aria-hidden="true" />
              <span>1 round = 10 ms</span>
            </div>
            <p className="mt-2 font-mono text-[10px] text-muted-foreground/75">
              PACKET UNITS · DETERMINISTIC SEED
            </p>
          </div>
        </aside>

        <main className="min-w-0 p-4 md:p-6">
          <div className="mx-auto max-w-[1480px] space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-muted-foreground">
                  Shared bottleneck <span className="px-1 text-primary">/</span> {config.flowCount} active flows
                </p>
                <h2 className="mt-1 text-lg font-semibold">
                  {view === "live" ? "Live network" : "Performance comparison"}
                </h2>
              </div>
              <div className="flex rounded-md border border-border bg-muted/50 p-1">
                <Button
                  type="button"
                  size="sm"
                  variant={view === "live" ? "secondary" : "ghost"}
                  onClick={() => setView("live")}
                  aria-pressed={view === "live"}
                >
                  <Activity aria-hidden="true" /> Live view
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={view === "compare" ? "secondary" : "ghost"}
                  onClick={() => setView("compare")}
                  aria-pressed={view === "compare"}
                >
                  <GitCompare aria-hidden="true" /> Compare
                </Button>
              </div>
            </div>

            {view === "live" ? (
              <>
                <NetworkDiagram state={state} config={config} isRunning={isRunning} />
                <section aria-label="Performance metrics" className="grid grid-cols-2 gap-3 xl:grid-cols-4">
                  <MetricCard
                    icon={<Gauge aria-hidden="true" />}
                    label="Throughput"
                    value={metrics.throughput.toFixed(1)}
                    unit="pkt / round"
                    detail={`${metrics.delivered.toLocaleString()} delivered`}
                    tone="text-chart-1"
                  />
                  <MetricCard
                    icon={<ShieldAlert aria-hidden="true" />}
                    label="Packet loss"
                    value={`${metrics.lossRate.toFixed(1)}%`}
                    unit="of sent packets"
                    detail={`${metrics.dropped.toLocaleString()} dropped`}
                    tone="text-chart-5"
                  />
                  <MetricCard
                    icon={<Timer aria-hidden="true" />}
                    label="Queueing delay"
                    value={metrics.delayMs.toFixed(1)}
                    unit="ms"
                    detail={`${state.queuePackets.length} packets queued`}
                    tone="text-chart-4"
                  />
                  <MetricCard
                    icon={<Scale aria-hidden="true" />}
                    label="Jain's fairness"
                    value={metrics.fairness.toFixed(2)}
                    unit="index"
                    detail={`${Math.round(metrics.utilization)}% link utilization`}
                    tone="text-chart-3"
                  />
                </section>
                <section aria-label="Live charts" className="grid grid-cols-1 gap-3 xl:grid-cols-2">
                  <LiveChart kind="windows" state={state} config={config} />
                  <LiveChart kind="queue" state={state} config={config} />
                  <LiveChart kind="loss" state={state} config={config} />
                  <LiveChart kind="utilization" state={state} config={config} />
                </section>
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3 font-mono text-[10px] text-muted-foreground">
                  <span>{config.algorithm === "Uncontrolled" ? "UNCONTROLLED / FIXED WINDOW" : `TCP ${config.algorithm.toUpperCase()}`} · {config.queueManagement.toUpperCase()}</span>
                  <span>LINK UTILIZATION · {metrics.utilization.toFixed(0)}%</span>
                </div>
              </>
            ) : (
              <ComparisonDashboard comparison={comparison} config={config} />
            )}
          </div>
        </main>
      </div>
    </div>
  );
}

function SliderControl({
  label,
  value,
  min,
  max,
  step,
  suffix,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  suffix: string;
  onChange: (value: number) => void;
}) {
  return (
    <div className="space-y-2.5">
      <div className="flex items-baseline justify-between gap-2">
        <label className="text-xs text-muted-foreground">{label}</label>
        <span className="font-mono text-xs tabular-nums text-foreground">
          {value} <span className="text-[10px] text-muted-foreground">{suffix}</span>
        </span>
      </div>
      <Slider
        aria-label={label}
        min={min}
        max={max}
        step={step}
        value={[value]}
        onValueChange={(values) => {
          const nextValue = values[0];
          if (nextValue !== undefined) onChange(nextValue);
        }}
      />
    </div>
  );
}

function MetricCard({
  icon,
  label,
  value,
  unit,
  detail,
  tone,
}: {
  icon: ReactNode;
  label: string;
  value: string;
  unit: string;
  detail: string;
  tone: string;
}) {
  return (
    <div className="chart-panel min-w-0 p-3.5 md:p-4">
      <div className="flex items-center justify-between gap-2">
        <p className="truncate text-xs text-muted-foreground">{label}</p>
        <span className={tone}>{icon}</span>
      </div>
      <div className="mt-3 flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
        <span className="metric-value font-mono text-xl font-semibold md:text-2xl">{value}</span>
        <span className="text-[10px] text-muted-foreground">{unit}</span>
      </div>
      <p className="mt-1 truncate text-[10px] text-muted-foreground">{detail}</p>
    </div>
  );
}

function NetworkDiagram({
  state,
  config,
  isRunning,
}: {
  state: SimulationState;
  config: SimulationConfig;
  isRunning: boolean;
}) {
  const queueFraction = state.queuePackets.length / config.bufferSize;
  const activeQueueCells = Math.ceil(queueFraction * 12);
  const latest = state.history.at(-1);
  const queueTone = queueFraction >= 0.8 ? "text-status-bad" : queueFraction >= 0.5 ? "text-status-warn" : "text-chart-3";

  return (
    <section className="chart-panel p-4 md:p-5" aria-label="Packet transmission network">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <Network className="size-4 text-primary" aria-hidden="true" />
            <h3 className="text-sm font-semibold">Bottleneck topology</h3>
          </div>
          <p className="mt-1 text-[11px] text-muted-foreground">
            Senders <ArrowRight className="mx-1 inline size-3" aria-hidden="true" /> shared router queue <ArrowRight className="mx-1 inline size-3" aria-hidden="true" /> receiver
          </p>
        </div>
        <span className="font-mono text-[10px] text-muted-foreground">
          CAPACITY <span className="text-foreground">{config.capacity} pkt/round</span>
        </span>
      </div>

      <div className="network-topology mt-5">
        <div className="min-w-0 space-y-2">
          <p className="mb-2 font-mono text-[9px] uppercase tracking-[0.1em] text-muted-foreground">
            Senders · {config.flowCount}
          </p>
          {state.flows.map((flow, index) => (
            <div key={flow.id} className="flex min-w-0 items-center gap-2 rounded-md border border-border bg-background/50 px-2.5 py-2">
              <span className={`grid size-6 shrink-0 place-items-center rounded-sm bg-muted font-mono text-[9px] ${FLOW_COLORS[index % FLOW_COLORS.length] ?? "text-primary"}`}>
                {String(flow.id).padStart(2, "0")}
              </span>
              <span className="min-w-0 flex-1 truncate text-[11px]">Flow {String(flow.id).padStart(2, "0")}</span>
              <span className="shrink-0 font-mono text-[10px] text-muted-foreground">
                {flow.cwnd.toFixed(1)} <span className="text-[9px]">cwnd</span>
              </span>
            </div>
          ))}
        </div>

        <div className="flow-path" data-running={isRunning} aria-hidden="true" />

        <div className="min-w-0 rounded-md border border-primary/25 bg-primary/5 p-3.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="grid size-8 place-items-center rounded-sm border border-primary/20 bg-primary/10 text-primary">
                <Network className="size-4" aria-hidden="true" />
              </div>
              <div>
                <p className="text-xs font-medium">Router queue</p>
                <p className="font-mono text-[9px] text-muted-foreground">{config.queueManagement}</p>
              </div>
            </div>
            <span className={`font-mono text-[11px] ${queueTone}`}>
              {state.queuePackets.length}<span className="text-muted-foreground">/{config.bufferSize}</span>
            </span>
          </div>
          <div className="mt-3 grid grid-cols-6 gap-1" role="img" aria-label={`Queue occupancy ${Math.round(queueFraction * 100)} percent`}>
            {Array.from({ length: 12 }, (_, index) => (
              <span key={index} className="queue-cell" data-active={index < activeQueueCells} />
            ))}
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-x-2 gap-y-1 font-mono text-[9px] text-muted-foreground">
            <span>IN QUEUE <span className="text-foreground">{state.queuePackets.length}</span></span>
            <span>DROPPED <span className="text-status-bad">{latest?.droppedThisRound ?? 0}</span></span>
          </div>
        </div>

        <div className="flow-path" data-running={isRunning} data-return="true" aria-hidden="true" />

        <div className="flex flex-col items-center justify-center gap-2 rounded-md border border-border bg-background/50 px-2 py-4 text-center">
          <div className="grid size-9 place-items-center rounded-md border border-chart-3/25 bg-chart-3/10 text-chart-3">
            <Server className="size-4" aria-hidden="true" />
          </div>
          <div>
            <p className="text-[11px] font-medium">Receiver</p>
            <p className="font-mono text-[9px] text-muted-foreground">{state.flows.reduce((sum, flow) => sum + flow.delivered, 0)} rx</p>
          </div>
        </div>
      </div>
    </section>
  );
}

function LiveChart({
  kind,
  state,
  config,
}: {
  kind: LiveChartKind;
  state: SimulationState;
  config: SimulationConfig;
}) {
  const chartData = state.history.map((sample) => {
    const point: Record<string, number> = {
      round: sample.round,
      queue: sample.queueLength,
      buffer: config.bufferSize,
      drops: sample.droppedThisRound,
      utilization: sample.utilization,
    };
    sample.windows.forEach((window, index) => {
      point[`flow${index + 1}`] = window;
    });
    return point;
  });

  const titles: Record<LiveChartKind, { title: string; subtitle: string; icon: ReactNode }> = {
    windows: { title: "Congestion window", subtitle: "Packets per flow · cwnd", icon: <Activity className="size-4" /> },
    queue: { title: "Router queue", subtitle: "Packets waiting · buffer limit", icon: <Network className="size-4" /> },
    loss: { title: "Packet drops", subtitle: "Packets dropped per round", icon: <ShieldAlert className="size-4" /> },
    utilization: { title: "Link utilization", subtitle: "Delivered packets / capacity", icon: <Gauge className="size-4" /> },
  };
  const meta = titles[kind];

  return (
    <section className="chart-panel min-w-0 p-3.5 md:p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-start gap-2.5">
          <span className="mt-0.5 text-primary">{meta.icon}</span>
          <div>
            <h3 className="text-xs font-semibold">{meta.title}</h3>
            <p className="mt-1 text-[10px] text-muted-foreground">{meta.subtitle}</p>
          </div>
        </div>
        {kind === "windows" && state.flows.length > 0 ? (
          <div className="flex flex-wrap justify-end gap-x-2 gap-y-1">
            {state.flows.map((flow, index) => (
              <span key={flow.id} className={`flex items-center gap-1 text-[9px] ${FLOW_COLORS[index % FLOW_COLORS.length] ?? "text-primary"}`}>
                <span className="size-1.5 rounded-full bg-current" />F{flow.id}
              </span>
            ))}
          </div>
        ) : null}
      </div>
      {chartData.length === 0 ? (
        <div className="chart-empty">Start the simulation to generate a trace</div>
      ) : (
        <div className="mt-3 h-[204px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chartData} margin={{ top: 6, right: 6, bottom: 0, left: -18 }}>
              <CartesianGrid stroke="var(--border)" strokeDasharray="3 4" vertical={false} />
              <XAxis dataKey="round" tick={CHART_AXIS_TICK} tickLine={false} axisLine={false} minTickGap={28} />
              <YAxis
                tick={CHART_AXIS_TICK}
                tickLine={false}
                axisLine={false}
                width={38}
                domain={kind === "queue" ? [0, config.bufferSize] : kind === "utilization" ? [0, 100] : [0, "auto"]}
                tickFormatter={(value) => kind === "utilization" ? `${value}%` : String(value)}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: "var(--popover)",
                  border: "1px solid var(--border)",
                  borderRadius: "6px",
                  color: "var(--foreground)",
                  fontSize: "11px",
                }}
                labelStyle={{ color: "var(--muted-foreground)" }}
              />
              {kind === "windows" ? (
                state.flows.map((flow, index) => (
                  <Line
                    key={flow.id}
                    type="monotone"
                    dataKey={`flow${flow.id}`}
                    name={`Flow ${flow.id}`}
                    stroke={`var(${CHART_TOKENS[index % CHART_TOKENS.length] ?? "--chart-1"})`}
                    strokeWidth={2}
                    dot={false}
                    isAnimationActive={false}
                  />
                ))
              ) : kind === "queue" ? (
                <>
                  <Area type="monotone" dataKey="queue" name="Queue" stroke="var(--chart-2)" fill="var(--chart-2)" fillOpacity={0.12} strokeWidth={2} isAnimationActive={false} />
                  <Line type="linear" dataKey="buffer" name="Buffer limit" stroke="var(--chart-5)" strokeDasharray="5 5" dot={false} strokeWidth={1} isAnimationActive={false} />
                </>
              ) : kind === "loss" ? (
                <Area type="step" dataKey="drops" name="Dropped packets" stroke="var(--chart-5)" fill="var(--chart-5)" fillOpacity={0.15} strokeWidth={2} isAnimationActive={false} />
              ) : (
                <Area type="monotone" dataKey="utilization" name="Utilization" stroke="var(--chart-3)" fill="var(--chart-3)" fillOpacity={0.12} strokeWidth={2} isAnimationActive={false} />
              )}
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}
    </section>
  );
}

function ComparisonDashboard({
  comparison,
  config,
}: {
  comparison: {
    tcpPoints: { round: number; Tahoe: number; Reno: number }[];
    queuePoints: { round: number; "Drop-Tail": number; RED: number }[];
    cases: { name: string; detail: string; state: SimulationState }[];
  };
  config: SimulationConfig;
}) {
  return (
    <div className="space-y-4">
      <section className="grid grid-cols-1 gap-3 xl:grid-cols-2">
        <ComparisonChart
          title="TCP algorithm response"
          subtitle={`Tahoe vs Reno · ${config.queueManagement} queue`}
          data={comparison.tcpPoints}
          series={[{ key: "Tahoe", label: "Tahoe", color: "var(--chart-1)" }, { key: "Reno", label: "Reno", color: "var(--chart-2)" }]}
          yLabel="Window (packets)"
        />
        <ComparisonChart
          title="Queue discipline response"
          subtitle={`${config.algorithm} flow · Drop-Tail vs RED`}
          data={comparison.queuePoints}
          series={[{ key: "Drop-Tail", label: "Drop-Tail", color: "var(--chart-4)" }, { key: "RED", label: "RED", color: "var(--chart-3)" }]}
          yLabel="Queue (packets)"
        />
      </section>

      <section className="chart-panel overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3.5">
          <div className="flex items-center gap-2">
            <BarChart3 className="size-4 text-primary" aria-hidden="true" />
            <h3 className="text-sm font-semibold">Scenario summary</h3>
          </div>
          <span className="font-mono text-[9px] text-muted-foreground">
            {config.flowCount} FLOWS · {config.capacity} PKT/ROUND · {config.rounds} ROUNDS
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] border-collapse text-left">
            <thead>
              <tr className="border-b border-border font-mono text-[9px] uppercase tracking-[0.06em] text-muted-foreground">
                <th className="px-4 py-3 font-medium">Scenario</th>
                <th className="px-4 py-3 font-medium">Throughput</th>
                <th className="px-4 py-3 font-medium">Packet loss</th>
                <th className="px-4 py-3 font-medium">Queue delay</th>
                <th className="px-4 py-3 font-medium">Jain fairness</th>
              </tr>
            </thead>
            <tbody>
              {comparison.cases.map((scenario) => {
                const values = getSimulationMetrics(scenario.state, config.capacity);
                return (
                  <tr key={scenario.name} className="border-b border-border/70 last:border-0">
                    <td className="px-4 py-3">
                      <p className="text-xs font-medium">{scenario.name}</p>
                      <p className="mt-0.5 text-[10px] text-muted-foreground">{scenario.detail}</p>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs tabular-nums">{values.throughput.toFixed(1)} <span className="text-[9px] text-muted-foreground">pkt/r</span></td>
                    <td className="px-4 py-3 font-mono text-xs tabular-nums">{values.lossRate.toFixed(1)}%</td>
                    <td className="px-4 py-3 font-mono text-xs tabular-nums">{values.delayMs.toFixed(1)} ms</td>
                    <td className="px-4 py-3 font-mono text-xs tabular-nums">{values.fairness.toFixed(2)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

function ComparisonChart({
  title,
  subtitle,
  data,
  series,
  yLabel,
}: {
  title: string;
  subtitle: string;
  data: Record<string, number>[];
  series: { key: string; label: string; color: string }[];
  yLabel: string;
}) {
  return (
    <section className="chart-panel min-w-0 p-3.5 md:p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-xs font-semibold">{title}</h3>
          <p className="mt-1 text-[10px] text-muted-foreground">{subtitle}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {series.map((item) => (
            <span key={item.key} className="flex items-center gap-1.5 text-[9px] text-muted-foreground">
              <span className="size-1.5 rounded-full" style={{ backgroundColor: item.color }} />
              {item.label}
            </span>
          ))}
        </div>
      </div>
      {data.length === 0 ? (
        <div className="chart-empty">No comparison data</div>
      ) : (
        <div className="mt-3 h-[240px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={data} margin={{ top: 6, right: 6, bottom: 0, left: -18 }}>
              <CartesianGrid stroke="var(--border)" strokeDasharray="3 4" vertical={false} />
              <XAxis dataKey="round" tick={CHART_AXIS_TICK} tickLine={false} axisLine={false} minTickGap={28} />
              <YAxis tick={CHART_AXIS_TICK} tickLine={false} axisLine={false} width={38} />
              <Tooltip
                contentStyle={{
                  backgroundColor: "var(--popover)",
                  border: "1px solid var(--border)",
                  borderRadius: "6px",
                  color: "var(--foreground)",
                  fontSize: "11px",
                }}
                labelStyle={{ color: "var(--muted-foreground)" }}
              />
              {series.map((item) => (
                <Line
                  key={item.key}
                  type="monotone"
                  dataKey={item.key}
                  name={item.label}
                  stroke={item.color}
                  strokeWidth={2}
                  dot={false}
                  isAnimationActive={false}
                />
              ))}
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}
      <p className="mt-1 font-mono text-[9px] text-muted-foreground">X · ROUND <span className="px-1 text-border">/</span> Y · {yLabel.toUpperCase()}</p>
    </section>
  );
}