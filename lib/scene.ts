// Shared between the page and the 3D scene. No Three.js in here, so it costs the page nothing.
export type Weather = "Evening" | "Night" | "Rain";
export const weathers: Weather[] = ["Evening", "Night", "Rain"];

const listeners = new Set<() => void>();
const tell = () => listeners.forEach((f) => f());
export const scene = {
  weather: "Evening" as Weather,
  rebuilds: 0, // goes up each time someone asks to see the building go up again
  building: false, // that is still going on
  loading: "", // what the buttons say while the live scene is on its way
  drawn: { triangles: 0, calls: 0, fps: 0, fade: 0, pins: [] as number[][] }, // filled in by the scene while it runs
};
/** The page shows a film made from the 3D scene. The live scene is only needed for what the film does not hold. */
export const wantsLive = () => scene.weather !== "Evening" || scene.building;
export function setWeather(weather: Weather) { scene.weather = weather; tell(); }
export function rebuild() { scene.rebuilds++; scene.building = true; tell(); }
export function built() { scene.building = false; tell(); }
export function setLoading(text: string) { if (text !== scene.loading) { scene.loading = text; tell(); } }
export const onScene = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
