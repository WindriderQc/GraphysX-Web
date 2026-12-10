export type WanderDefinition = {
  seed: number;
  turnEveryTicks: number;
  maxTurnDegrees: number;
};

export function validateWanderDefinition(value: unknown, label?: string): asserts value is WanderDefinition;
