import { CatmullRomCurve3, Vector3 } from "three";

/** A distance clock whose speed estimate and heading use the same forward chord. */
export function createSplineChordClock(curve: CatmullRomCurve3, lookAheadNodes: number) {
  const intervals = curve.points.length - (curve.closed ? 0 : 1);
  const lookAhead = lookAheadNodes / intervals;
  const samples = intervals * 128;
  const distances = new Float64Array(samples + 1);
  const position = new Vector3();
  const target = new Vector3();
  const pointAhead = (parameter: number, result = new Vector3()): Vector3 => {
    const next = parameter + lookAhead;
    return curve.getPoint(curve.closed ? next % 1 : Math.min(next, 1), result);
  };
  const distancePerParameter = (parameter: number): number => {
    curve.getPoint(parameter, position);
    return pointAhead(parameter, target).distanceTo(position) / lookAhead;
  };

  // Integrate the forward-chord estimate so a restored clock can seek directly.
  // The zero-chord fallback advances in control-point intervals.
  let previousRate = distancePerParameter(0) || intervals;
  for (let index = 1; index <= samples; index++) {
    const rate = distancePerParameter(index / samples) || intervals;
    distances[index] = distances[index - 1] + (previousRate + rate) / (2 * samples);
    previousRate = rate;
  }
  const length = distances[samples];

  function parameterAtDistance(distance: number): number {
    if (distance <= 0) return 0;
    if (distance >= length) return 1;
    let lower = 0;
    let upper = samples;
    while (upper - lower > 1) {
      const middle = Math.floor((lower + upper) / 2);
      if (distances[middle] <= distance) lower = middle;
      else upper = middle;
    }
    const fraction = (distance - distances[lower]) / (distances[upper] - distances[lower]);
    return (lower + fraction) / samples;
  }

  return { curve, length, parameterAtDistance, pointAhead };
}
