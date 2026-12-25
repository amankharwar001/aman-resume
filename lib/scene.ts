// Shared between the page and the 3D scene. No Three.js in here, so it costs the page nothing.
export type Weather = "Evening" | "Night" | "Rain";
export const weathers: Weather[] = ["Evening", "Night", "Rain"];

const listeners = new Set<() => void>();
export const scene = {
  weather: "Evening" as Weather,
  rebuilds: 0, // goes up each time someone asks to see the building go up again
  drawn: { triangles: 0, calls: 0, fps: 0 }, // filled in by the scene while it runs
};
export function setWeather(weather: Weather) {
  scene.weather = weather;
  listeners.forEach((f) => f());
}
export const rebuild = () => { scene.rebuilds++; };
export const onScene = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
