import { describe, expect, it } from "vitest";

import {
  advanceSimulation,
  createSimulation,
  jainsFairness,
  type SimulationConfig,
} from "@/lib/congestion-simulator";

const configFor = (overrides: Partial<SimulationConfig> = {}): SimulationConfig => ({
  algorithm: "Reno",
  queueManagement: "Drop-Tail",
  flowCount: 1,
  capacity: 1,
  bufferSize: 1,
  rounds: 80,
  ...overrides,
});

describe("congestion simulation rules", () => {
  it("Tahoe returns to a one-packet window after congestion loss", () => {
    const config = configFor({ algorithm: "Tahoe" });
    let state = createSimulation(config);
    for (let round = 0; round < 12; round += 1) {
      state = advanceSimulation(state, config);
      if ((state.history.at(-1)?.droppedThisRound ?? 0) > 0) break;
    }
    expect(state.flows[0]?.cwnd).toBe(1);
  });

  it("Reno halves its threshold window when congestion loss occurs", () => {
    const config = configFor({ algorithm: "Reno" });
    let state = createSimulation(config);
    for (let round = 0; round < 12; round += 1) {
      const previousWindow = state.flows[0]?.cwnd ?? 0;
      const nextState = advanceSimulation(state, config);
      const lost = (nextState.history.at(-1)?.droppedThisRound ?? 0) > 0;
      state = nextState;
      if (lost) {
        expect(state.flows[0]?.cwnd).toBe(Math.max(2, Math.floor(previousWindow / 2)));
        return;
      }
    }
    throw new Error("Expected the constrained link to produce a congestion loss.");
  });

  it("Uncontrolled flows keep a fixed window despite packet loss", () => {
    const config = configFor({ algorithm: "Uncontrolled" });
    const initial = createSimulation(config);
    let state = initial;
    for (let round = 0; round < 12; round += 1) {
      state = advanceSimulation(state, config);
    }
    expect(state.flows[0]?.cwnd).toBe(initial.flows[0]?.cwnd);
    expect(state.flows[0]?.dropped).toBeGreaterThan(0);
  });

  it("RED can mark packets before the queue reaches its buffer limit", () => {
    const config = configFor({
      algorithm: "Uncontrolled",
      queueManagement: "RED",
      flowCount: 4,
      capacity: 2,
      bufferSize: 100,
      rounds: 80,
    });
    let state = createSimulation(config, 17);
    let sawEarlyDrop = false;
    for (let round = 0; round < 30; round += 1) {
      state = advanceSimulation(state, config);
      const latest = state.history.at(-1);
      if (latest && latest.droppedThisRound > 0 && latest.queuePeak < config.bufferSize) {
        sawEarlyDrop = true;
        break;
      }
    }
    expect(sawEarlyDrop).toBe(true);
  });

  it("Drop-Tail never admits more packets than the configured buffer", () => {
    const config = configFor({ flowCount: 5, capacity: 2, bufferSize: 12 });
    let state = createSimulation(config);
    for (let round = 0; round < 16; round += 1) {
      state = advanceSimulation(state, config);
      const latest = state.history.at(-1);
      expect(latest?.queuePeak).toBeLessThanOrEqual(12);
    }
  });

  it("Jain fairness returns one for equal flows and one-half for one active flow", () => {
    expect(jainsFairness([12, 12, 12])).toBe(1);
    expect(jainsFairness([10, 0])).toBe(0.5);
  });
});