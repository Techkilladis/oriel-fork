import { CheckCircle2, Pause, Play, RotateCcw } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"

export const FOCUS_PRESETS = [
  { label: "15m", minutes: 15 },
  { label: "25m", minutes: 25 },
  { label: "45m", minutes: 45 },
] as const

interface FocusPanelProps {
  presetMinutes: number
  secondsLeft: number
  running: boolean
  intention: string
  statusAnnouncement: string
  onIntentionChange: (next: string) => void
  onSelectPreset: (minutes: number) => void
  onToggleRunning: () => void
  onReset: () => void
}

export function FocusPanel({
  presetMinutes,
  secondsLeft,
  running,
  intention,
  statusAnnouncement,
  onIntentionChange,
  onSelectPreset,
  onToggleRunning,
  onReset,
}: FocusPanelProps) {
  const minutes = String(Math.floor(secondsLeft / 60)).padStart(2, "0")
  const seconds = String(secondsLeft % 60).padStart(2, "0")
  const isInitial = secondsLeft === presetMinutes * 60
  const isComplete = secondsLeft === 0

  return (
    <Card className="canopy-glass animate-canopy-enter mx-auto w-full max-w-lg rounded-2xl border shadow-xl">
      <CardHeader className="items-center text-center">
        <div className="flex items-center gap-2">
          <CardTitle className="text-xs font-medium tracking-widest text-primary uppercase">
            Deep Focus Session
          </CardTitle>
          {isComplete && (
            <Badge variant="default" className="gap-1">
              <CheckCircle2 className="size-3" aria-hidden="true" />
              Complete
            </Badge>
          )}
        </div>
        <div
          aria-live="off"
          className="font-mono text-6xl font-bold tracking-tight text-foreground tabular-nums sm:text-7xl"
        >
          {minutes}:{seconds}
        </div>
        <span className="sr-only" aria-live="polite">
          {statusAnnouncement}
        </span>
        <CardDescription className="text-sm text-muted-foreground">
          {isComplete
            ? "Focus block complete. Take a quiet breath before your next block."
            : "What is your main focus for this block?"}
        </CardDescription>
      </CardHeader>

      <CardContent className="flex flex-col items-center gap-4">
        <Input
          type="text"
          aria-label="Current focus task"
          value={intention}
          onChange={(e) => onIntentionChange(e.target.value)}
          placeholder="Name your focus intention"
          className="h-10 text-center text-base"
        />

        <ToggleGroup
          value={[String(presetMinutes)]}
          onValueChange={(values) => {
            if (running) return
            const picked = Number(values[0])
            if (picked) onSelectPreset(picked)
          }}
          disabled={running}
          variant="outline"
          size="sm"
          aria-label="Focus duration presets"
          title={running ? "Pause timer to change duration" : undefined}
        >
          {FOCUS_PRESETS.map((p) => (
            <ToggleGroupItem key={p.minutes} value={String(p.minutes)}>
              {p.label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </CardContent>

      <CardFooter className="justify-center gap-2 border-t-0 bg-transparent pt-0">
        {isComplete ? (
          <Button
            type="button"
            onClick={onReset}
            className="rounded-full px-5"
          >
            <RotateCcw data-icon="inline-start" />
            Start Another
          </Button>
        ) : (
          <>
            <Button
              type="button"
              onClick={onToggleRunning}
              className="rounded-full px-5"
            >
              {running ? (
                <Pause data-icon="inline-start" />
              ) : (
                <Play data-icon="inline-start" />
              )}
              {running ? "Pause" : isInitial ? "Start Focus" : "Resume Focus"}
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={onReset}
              disabled={isInitial && !running}
              className="rounded-full px-4"
            >
              <RotateCcw data-icon="inline-start" />
              Reset
            </Button>
          </>
        )}
      </CardFooter>
    </Card>
  )
}
