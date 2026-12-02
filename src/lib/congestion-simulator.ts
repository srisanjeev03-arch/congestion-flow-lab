export type TcpAlgorithm = "Tahoe" | "Reno" | "Uncontrolled";
export type QueueManagement = "Drop-Tail" | "RED";

export type SimulationConfig = {
  algorithm: TcpAlgorithm;
  queueManagement: QueueManagement;
  flowCount: number;
  capacity: number;
  bufferSize: number;
  rounds: number;
};

export type FlowState = {
  id: number;
  cwnd: number;
  ssthresh: number;
  sent: number;
  delivered: number;
  dropped: number;
};

export type RoundSample = {
  round: number;
  windows: number[];
  queueLength: number;
  queuePeak: number;
  droppedThisRound: number;
  lossRate: number;
  utilization: number;
  throughput: number;
  delayMs: number;
  fairness: number;
};

export type SimulationState = {
  round: number;
  flows: FlowState[];
  queuePackets: number[];
  redAverageQueue: number;
  randomSeed: number;
  history: RoundSample[];
};

export const DEFAULT_SIMULATION_CONFIG: SimulationConfig = {
  algorithm: "Reno",
  queueManagement: "Drop-Tail",
  flowCount: 4,
  capacity: 16,
  bufferSize: 48,
  rounds: 80,
};

export function jainsFairness(values: number[]): number {
  if (values.length === 0) return 1;
  const sum = values.reduce((total, value) => total + Math.max(value, 0), 0);
  const sumSquares = values.reduce(
    (total, value) => total + Math.max(value, 0) ** 2,
    0,
  );
  if (sumSquares === 0) return 1;
  return sum ** 2 / (values.length * sumSquares);
}

export function createSimulation(
  config: SimulationConfig,
  seed = 42031,
): SimulationState {
  const fixedWindow = Math.max(4, Math.round((config.capacity / config.flowCount) * 2.2));
  return {
    round: 0,
    flows: Array.from({ length: config.flowCount }, (_, index) => ({
      id: index + 1,
      cwnd: config.algorithm === "Uncontrolled" ? fixedWindow : 2,
      ssthresh: Math.max(12, config.capacity * 2),
      sent: 0,
      delivered: 0,
      dropped: 0,
    })),
    queuePackets: [],
    redAverageQueue: 0,
    randomSeed: seed || 1,
    history: [],
  };
}

function nextRandom(seed: number): { value: number; seed: number } {
  let nextSeed = seed | 0;
  nextSeed ^= nextSeed << 13;
  nextSeed ^= nextSeed >>> 17;
  nextSeed ^= nextSeed << 5;
  const normalizedSeed = nextSeed >>> 0;
  return { value: normalizedSeed / 4294967296, seed: normalizedSeed || 1 };
}

function redDropProbability(averageQueue: number, bufferSize: number): number {
  const minimumThreshold = Math.max(2, bufferSize * 0.1);
  const maximumThreshold = Math.max(minimumThreshold + 1, bufferSize * 0.6);
  if (averageQueue <= minimumThreshold) return 0;
  if (averageQueue >= maximumThreshold) return 0.25;
  return (0.25 * (averageQueue - minimumThreshold)) / (maximumThreshold - minimumThreshold);
}

export function advanceSimulation(
  state: SimulationState,
  config: SimulationConfig,
): SimulationState {
  if (state.round >= config.rounds) return state;

  const attempts = state.flows.map((flow) => Math.max(1, Math.floor(flow.cwnd)));
  const droppedByFlow = state.flows.map(() => 0);
  const deliveredByFlow = state.flows.map(() => 0);
  const sentByFlow = state.flows.map(() => 0);
  let queuePackets = [...state.queuePackets];
  let randomSeed = state.randomSeed;
  const updatedAverageQueue = state.redAverageQueue * 0.75 + queuePackets.length * 0.25;
  const dropProbability =
    config.queueManagement === "RED"
      ? redDropProbability(updatedAverageQueue, config.bufferSize)
      : 0;
  const maxAttempts = attempts.reduce((maximum, count) => Math.max(maximum, count), 0);

  for (let packetIndex = 0; packetIndex < maxAttempts; packetIndex += 1) {
    for (let flowIndex = 0; flowIndex < attempts.length; flowIndex += 1) {
      const attemptCount = attempts[flowIndex];
      if (attemptCount === undefined || packetIndex >= attemptCount) continue;
      sentByFlow[flowIndex] = (sentByFlow[flowIndex] ?? 0) + 1;

      if (queuePackets.length >= config.bufferSize) {
        droppedByFlow[flowIndex] = (droppedByFlow[flowIndex] ?? 0) + 1;
        continue;
      }

      if (dropProbability > 0) {
        const random = nextRandom(randomSeed);
        randomSeed = random.seed;
        if (random.value < dropProbability) {
          droppedByFlow[flowIndex] = (droppedByFlow[flowIndex] ?? 0) + 1;
          continue;
        }
      }

      queuePackets.push(flowIndex);
    }
  }

  const queuePeak = queuePackets.length;
  const deliveredCount = Math.min(config.capacity, queuePackets.length);
  for (let packet = 0; packet < deliveredCount; packet += 1) {
    const flowIndex = queuePackets.shift();
    if (flowIndex === undefined) continue;
    deliveredByFlow[flowIndex] = (deliveredByFlow[flowIndex] ?? 0) + 1;
  }

  const flows = state.flows.map((flow, index) => {
    const dropped = droppedByFlow[index] ?? 0;
    const delivered = deliveredByFlow[index] ?? 0;
    const sent = sentByFlow[index] ?? 0;
    let cwnd = flow.cwnd;
    let ssthresh = flow.ssthresh;

    if (config.algorithm !== "Uncontrolled") {
      if (dropped > 0) {
        ssthresh = Math.max(2, Math.floor(cwnd / 2));
        cwnd = config.algorithm === "Tahoe" ? 1 : ssthresh;
      } else if (delivered > 0) {
        const maximumWindow = Math.max(config.capacity * 4, config.bufferSize * 2);
        cwnd = Math.min(maximumWindow, cwnd < ssthresh ? cwnd * 2 : cwnd + 1);
      }
    }

    return {
      ...flow,
      cwnd,
      ssthresh,
      sent: flow.sent + sent,
      delivered: flow.delivered + delivered,
      dropped: flow.dropped + dropped,
    };
  });

  const round = state.round + 1;
  const totalSent = flows.reduce((total, flow) => total + flow.sent, 0);
  const totalDropped = flows.reduce((total, flow) => total + flow.dropped, 0);
  const totalDelivered = flows.reduce((total, flow) => total + flow.delivered, 0);
  const droppedThisRound = droppedByFlow.reduce((total, count) => total + count, 0);
  const deliveredThisRound = deliveredByFlow.reduce((total, count) => total + count, 0);
  const sample: RoundSample = {
    round,
    windows: flows.map((flow) => flow.cwnd),
    queueLength: queuePackets.length,
    queuePeak,
    droppedThisRound,
    lossRate: totalSent > 0 ? (totalDropped / totalSent) * 100 : 0,
    utilization: (deliveredThisRound / config.capacity) * 100,
    throughput: deliveredThisRound,
    delayMs: (queuePackets.length / config.capacity) * 10,
    fairness: jainsFairness(flows.map((flow) => flow.delivered)),
  };

  return {
    round,
    flows,
    queuePackets,
    redAverageQueue: updatedAverageQueue,
    randomSeed,
    history: [...state.history, sample],
  };
}

export function runScenario(
  config: SimulationConfig,
  algorithm: TcpAlgorithm,
  queueManagement: QueueManagement,
): SimulationState {
  const scenarioConfig = { ...config, algorithm, queueManagement };
  let state = createSimulation(scenarioConfig, 91027);
  for (let round = 0; round < scenarioConfig.rounds; round += 1) {
    state = advanceSimulation(state, scenarioConfig);
  }
  return state;
}

export function getSimulationMetrics(
  state: SimulationState,
  capacity: number,
): {
  throughput: number;
  lossRate: number;
  delayMs: number;
  fairness: number;
  utilization: number;
  sent: number;
  delivered: number;
  dropped: number;
} {
  const sent = state.flows.reduce((total, flow) => total + flow.sent, 0);
  const delivered = state.flows.reduce((total, flow) => total + flow.delivered, 0);
  const dropped = state.flows.reduce((total, flow) => total + flow.dropped, 0);
  const latest = state.history.at(-1);
  return {
    throughput: state.round > 0 ? delivered / state.round : 0,
    lossRate: sent > 0 ? (dropped / sent) * 100 : 0,
    delayMs: (state.queuePackets.length / capacity) * 10,
    fairness: jainsFairness(state.flows.map((flow) => flow.delivered)),
    utilization: latest?.utilization ?? 0,
    sent,
    delivered,
    dropped,
  };
}