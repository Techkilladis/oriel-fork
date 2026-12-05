import { useEffect, useState } from "react"
import type { SceneConfig, WeatherCondition } from "@/data/canopy"

interface WeatherOverlayProps {
  scene: SceneConfig
  weather: WeatherCondition
  particlesEnabled: boolean
}

const RAIN_DROPS = [
  { left: "6%", dur: "1.1s", delay: "-0.2s" },
  { left: "13%", dur: "1.4s", delay: "-0.9s" },
  { left: "21%", dur: "1.05s", delay: "-0.4s" },
  { left: "29%", dur: "1.35s", delay: "-1.1s" },
  { left: "36%", dur: "1.2s", delay: "-0.6s" },
  { left: "44%", dur: "1.45s", delay: "-0.3s" },
  { left: "52%", dur: "1.15s", delay: "-0.8s" },
  { left: "60%", dur: "1.3s", delay: "-0.1s" },
  { left: "68%", dur: "1.08s", delay: "-0.7s" },
  { left: "75%", dur: "1.42s", delay: "-0.5s" },
  { left: "83%", dur: "1.22s", delay: "-1.0s" },
  { left: "91%", dur: "1.12s", delay: "-0.35s" },
]

const STARS = [
  { left: "12%", top: "14%", dur: "3.6s", delay: "-0.5s" },
  { left: "24%", top: "22%", dur: "4.4s", delay: "-1.8s" },
  { left: "33%", top: "10%", dur: "3.2s", delay: "-0.9s" },
  { left: "45%", top: "18%", dur: "4.8s", delay: "-2.1s" },
  { left: "58%", top: "12%", dur: "3.9s", delay: "-0.3s" },
  { left: "69%", top: "24%", dur: "4.2s", delay: "-1.4s" },
  { left: "79%", top: "15%", dur: "3.5s", delay: "-2.4s" },
  { left: "88%", top: "20%", dur: "4.6s", delay: "-0.7s" },
]

export function WeatherOverlay({
  scene,
  weather,
  particlesEnabled,
}: WeatherOverlayProps) {
  const [displayedImg, setDisplayedImg] = useState(scene.img)
  const [fading, setFading] = useState(false)

  useEffect(() => {
    if (scene.img === displayedImg) return
    setFading(true)
    const timer = window.setTimeout(() => {
      setDisplayedImg(scene.img)
      setFading(false)
    }, 180)
    return () => window.clearTimeout(timer)
  }, [scene.img, displayedImg])

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-background"
    >
      <img
        src={displayedImg}
        alt={scene.alt}
        className="size-full object-cover transition-opacity duration-500 ease-out"
        style={{ opacity: fading ? 0.25 : 0.9 }}
      />
      <div className="absolute inset-0 bg-gradient-to-b from-black/60 via-black/45 to-black/75" />

      {particlesEnabled && weather === "clear" && (
        <div className="animate-sunbeam absolute -inset-8 bg-gradient-to-br from-primary/15 via-transparent to-transparent" />
      )}

      {particlesEnabled && (weather === "fog" || weather === "rain") && (
        <div className="absolute inset-0 overflow-hidden">
          <div className="fog-bank-1" />
          <div className="fog-bank-2" />
          <div className="fog-bank-3" />
        </div>
      )}

      {particlesEnabled && weather === "rain" && (
        <div className="absolute inset-0 overflow-hidden">
          {RAIN_DROPS.map((drop, i) => (
            <span
              key={i}
              className="rain-drop"
              style={
                {
                  left: drop.left,
                  "--dur": drop.dur,
                  "--delay": drop.delay,
                } as React.CSSProperties
              }
            />
          ))}
        </div>
      )}

      {particlesEnabled && weather === "starlight" && (
        <div className="absolute inset-0 overflow-hidden">
          {STARS.map((star, i) => (
            <span
              key={i}
              className="star-twinkle"
              style={
                {
                  left: star.left,
                  top: star.top,
                  "--dur": star.dur,
                  "--delay": star.delay,
                } as React.CSSProperties
              }
            />
          ))}
        </div>
      )}
    </div>
  )
}
