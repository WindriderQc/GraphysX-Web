export const ARDUINO_PROFILES = ["arduino-level1", "arduino-level2", "arduino-level3"] as const;
export type ArduinoProfile = typeof ARDUINO_PROFILES[number];

export function arduinoProfile(value: unknown): ArduinoProfile | undefined {
  return ARDUINO_PROFILES.find(profile => profile === value);
}
