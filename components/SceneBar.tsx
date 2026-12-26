"use client";

import { useSyncExternalStore } from "react";
import { onScene, rebuild, scene, setWeather, weathers } from "@/lib/scene";

export default function SceneBar() {
  const weather = useSyncExternalStore(onScene, () => scene.weather, () => scene.weather);
  const loading = useSyncExternalStore(onScene, () => scene.loading, () => "");
  return (
    <div className="scene-bar" role="group" aria-label="3D scene">
      {weathers.map((w) => <button key={w} type="button" aria-pressed={w === weather} onClick={() => setWeather(w)}>{w}</button>)}
      <button type="button" className="rebuild" onClick={rebuild}>Build it again</button>
      <span role="status">{loading}</span>
    </div>
  );
}
