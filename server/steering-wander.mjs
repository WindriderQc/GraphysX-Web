/** Shared by stored scene authoring and the world runtime. */
export function validateWanderDefinition(value, label = "steering.wander") {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error(`${label} must be an object`);
  }
  const fields = ["seed", "turnEveryTicks", "maxTurnDegrees"];
  if (Object.keys(value).some(key => !fields.includes(key))) {
    throw new Error(`${label} has an unknown field`);
  }
  if (!Number.isInteger(value.seed) || value.seed < 0 || value.seed > 0xffffffff) {
    throw new Error(`${label}.seed must be an unsigned 32-bit integer`);
  }
  if (!Number.isInteger(value.turnEveryTicks) || value.turnEveryTicks < 1 || value.turnEveryTicks > 3600) {
    throw new Error(`${label}.turnEveryTicks must be an integer between 1 and 3600`);
  }
  if (!Number.isFinite(value.maxTurnDegrees) || value.maxTurnDegrees < 0 || value.maxTurnDegrees > 180) {
    throw new Error(`${label}.maxTurnDegrees must be between 0 and 180`);
  }
}
