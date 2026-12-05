import type { ReactElement } from "react"
import { CloudFog, CloudRain, Moon, Sun, Sunrise, Sunset } from "lucide-react"
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import type { TimeTheme, WeatherCondition } from "@/data/canopy"

interface AtmospherePopoverProps {
  timeTheme: TimeTheme
  onTimeThemeChange: (value: TimeTheme) => void
  weather: WeatherCondition
  onWeatherChange: (value: WeatherCondition) => void
  trigger: ReactElement
  side?: "top" | "bottom"
  align?: "start" | "end"
}

const TIME_OPTIONS: { value: TimeTheme; label: string; icon: typeof Sun }[] = [
  { value: "morning", label: "Morning", icon: Sunrise },
  { value: "afternoon", label: "Afternoon", icon: Sun },
  { value: "evening", label: "Evening", icon: Sunset },
  { value: "night", label: "Night", icon: Moon },
]

const WEATHER_OPTIONS: {
  value: WeatherCondition
  label: string
  icon: typeof Sun
}[] = [
  { value: "clear", label: "Clear", icon: Sun },
  { value: "rain", label: "Rain", icon: CloudRain },
  { value: "fog", label: "Fog", icon: CloudFog },
  { value: "starlight", label: "Stars", icon: Moon },
]

export function AtmospherePopover({
  timeTheme,
  onTimeThemeChange,
  weather,
  onWeatherChange,
  trigger,
  side = "top",
  align = "end",
}: AtmospherePopoverProps) {
  return (
    <Popover>
      <PopoverTrigger render={trigger} />
      <PopoverContent
        side={side}
        align={align}
        sideOffset={10}
        className="canopy-glass w-80 gap-4 rounded-xl border p-4 shadow-xl"
      >
        <PopoverHeader>
          <PopoverTitle className="text-sm font-semibold">Atmosphere</PopoverTitle>
          <PopoverDescription className="text-xs">
            Preview time-of-day palette and GPU weather layers.
          </PopoverDescription>
        </PopoverHeader>

        <div className="flex flex-col gap-2">
          <span className="text-xs font-medium text-muted-foreground">
            Time of day
          </span>
          <ToggleGroup
            value={[timeTheme]}
            onValueChange={(vals) => {
              const next = vals[0] as TimeTheme | undefined
              if (next) onTimeThemeChange(next)
            }}
            variant="outline"
            size="sm"
            className="grid w-full grid-cols-4"
          >
            {TIME_OPTIONS.map((opt) => {
              const Icon = opt.icon
              return (
                <ToggleGroupItem
                  key={opt.value}
                  value={opt.value}
                  aria-label={opt.label}
                  className="flex-1 gap-1 px-2 text-xs"
                >
                  <Icon className="size-3.5 shrink-0" aria-hidden="true" />
                  <span className="truncate">{opt.label}</span>
                </ToggleGroupItem>
              )
            })}
          </ToggleGroup>
        </div>

        <div className="flex flex-col gap-2">
          <span className="text-xs font-medium text-muted-foreground">
            Weather condition
          </span>
          <ToggleGroup
            value={[weather]}
            onValueChange={(vals) => {
              const next = vals[0] as WeatherCondition | undefined
              if (next) onWeatherChange(next)
            }}
            variant="outline"
            size="sm"
            className="grid w-full grid-cols-4"
          >
            {WEATHER_OPTIONS.map((opt) => {
              const Icon = opt.icon
              return (
                <ToggleGroupItem
                  key={opt.value}
                  value={opt.value}
                  aria-label={opt.label}
                  className="flex-1 gap-1 px-2 text-xs"
                >
                  <Icon className="size-3.5 shrink-0" aria-hidden="true" />
                  <span className="truncate">{opt.label}</span>
                </ToggleGroupItem>
              )
            })}
          </ToggleGroup>
        </div>
      </PopoverContent>
    </Popover>
  )
}
