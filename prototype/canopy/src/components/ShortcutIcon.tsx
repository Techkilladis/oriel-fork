import {
  Code2,
  Compass,
  Globe,
  GraduationCap,
  Inbox,
  Music,
  PlayCircle,
  Sparkles,
  Terminal,
} from "lucide-react"
import type { ShortcutItem } from "@/data/canopy"
import { cn } from "cn"

interface ShortcutIconProps {
  name: ShortcutItem["iconName"]
  accent?: boolean
}

const ICONS = {
  play: PlayCircle,
  compass: Compass,
  music: Music,
  inbox: Inbox,
  code: Code2,
  graduation: GraduationCap,
  terminal: Terminal,
  sparkles: Sparkles,
  globe: Globe,
} as const

export function ShortcutIcon({ name, accent }: ShortcutIconProps) {
  const Icon = ICONS[name] ?? Globe
  return (
    <Icon
      aria-hidden="true"
      className={cn(
        "size-4 shrink-0 transition-colors",
        accent ? "text-primary" : "text-muted-foreground group-hover:text-foreground"
      )}
    />
  )
}
