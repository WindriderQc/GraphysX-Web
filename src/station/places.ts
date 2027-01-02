/**
 * Where the observer is among the places, and the ways up and down from there. 1 January 2027, in the
 * headset: « Retour » walks back through the last views, "I would see a way to navigate the hierarchy".
 *
 * The Earth and the Moon together hold the Earth and the station; the Earth holds home and the ISS; the
 * station holds its machines and the dock. Pure: the Node tests walk it.
 */
export type PlaceId = "system" | "earth" | "station" | "home" | "iss" | "ugbrutal" | "ugfrank" | "ugalien" | "dock";
export type Place = { id: PlaceId; label: string; role: "above" | "here" | "inside" };

const PARENT: Record<PlaceId, PlaceId | null> = {
  system: null, earth: "system", station: "system", home: "earth", iss: "earth",
  ugbrutal: "station", ugfrank: "station", ugalien: "station", dock: "station",
};
const LABEL: Record<PlaceId, string> = {
  system: "Terre–Lune", earth: "Terre", station: "Station", home: "Maison", iss: "ISS",
  ugbrutal: "UGBrutal", ugfrank: "UGFrank", ugalien: "UGAlien", dock: "Pont",
};
export const placeLabel = (id: PlaceId): string => LABEL[id];
export const PLACES = Object.keys(LABEL) as PlaceId[];
/** The station, three machines and the dock, and what holds them: the longest row. */
export const PLACE_SLOTS = 6;

/** From the top down to here, then what is inside. At the seat (null): the top and its two halves. */
export function placeRow(here: PlaceId | null, there: (id: PlaceId) => boolean = () => true): Place[] {
  const above: PlaceId[] = [];
  for (let at = PARENT[here ?? "system"]; at; at = PARENT[at]) above.unshift(at);
  const top = here ?? "system";
  const inside = (Object.keys(PARENT) as PlaceId[]).filter((id) => PARENT[id] === top && there(id));
  const place = (role: Place["role"]) => (id: PlaceId): Place => ({ id, label: LABEL[id], role });
  return [...above.map(place("above")), place(here ? "here" : "above")(top), ...inside.map(place("inside"))];
}
