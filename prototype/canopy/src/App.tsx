import { useEffect, useMemo, useRef, useState } from "react"
import {
  ArrowRight,
  AudioLines,
  CloudFog,
  CloudRain,
  Maximize2,
  Minimize2,
  Moon,
  Mountain,
  Plus,
  Search,
  Settings,
  Sun,
  Timer,
  X,
} from "lucide-react"
import { ambientEngine } from "@/components/AmbientAudio"
import { AtmospherePopover } from "@/components/AtmospherePopover"
import { FocusPanel } from "@/components/FocusPanel"
import {
  SettingsDialog,
  type CanopySettings,
} from "@/components/SettingsDialog"
import { ShortcutIcon } from "@/components/ShortcutIcon"
import { WeatherOverlay } from "@/components/WeatherOverlay"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import {
  DEFAULT_SHORTCUTS,
  detectTimeOfDay,
  SCENES,
  WEATHER_META,
  type ShortcutItem,
  type TimeTheme,
  type WeatherCondition,
} from "@/data/canopy"
import { cn } from "cn"

const WEATHER_ICONS: Record<WeatherCondition, typeof Sun> = {
  clear: Sun,
  rain: CloudRain,
  fog: CloudFog,
  starlight: Moon,
}

export function App() {
  const [timeTheme, setTimeTheme] = useState<TimeTheme>(() =>
    detectTimeOfDay()
  )
  const [weather, setWeather] = useState<WeatherCondition>("rain")
  const [now, setNow] = useState(() => new Date())
  const [searchQuery, setSearchQuery] = useState("")
  const [searchFocused, setSearchFocused] = useState(false)
  const [activeSuggestion, setActiveSuggestion] = useState(-1)
  const [ambientOn, setAmbientOn] = useState(false)
  const [isFullscreen, setIsFullscreen] = useState(false)
  const [shortcuts, setShortcuts] =
    useState<ShortcutItem[]>(DEFAULT_SHORTCUTS)
  const [addOpen, setAddOpen] = useState(false)
  const [newLabel, setNewLabel] = useState("")
  const [newUrl, setNewUrl] = useState("")
  const [urlError, setUrlError] = useState<string | null>(null)
  const searchContainerRef = useRef<HTMLFormElement>(null)
  const searchInputRef = useRef<HTMLInputElement>(null)

  // Lifted Focus timer state so switching tabs never loses a running session
  const [focusPreset, setFocusPreset] = useState(25)
  const [focusSeconds, setFocusSeconds] = useState(25 * 60)
  const [focusRunning, setFocusRunning] = useState(false)
  const [focusIntention, setFocusIntention] = useState(
    "Review quarterly design notes"
  )
  const [focusAnnouncement, setFocusAnnouncement] = useState("")

  const [settings, setSettings] = useState<CanopySettings>({
    displayName: "Alex",
    location: "Seattle",
    use24Hour: true,
    showQuote: true,
    showWeather: true,
    particlesEnabled: true,
  })

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 15_000)
    return () => window.clearInterval(id)
  }, [])

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement))
    document.addEventListener("fullscreenchange", onFsChange)
    return () => document.removeEventListener("fullscreenchange", onFsChange)
  }, [])

  useEffect(() => {
    if (!focusRunning) return
    const id = window.setInterval(() => {
      setFocusSeconds((prev) => (prev > 0 ? prev - 1 : 0))
    }, 1000)
    return () => window.clearInterval(id)
  }, [focusRunning])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.key === "/" &&
        !e.metaKey &&
        !e.ctrlKey &&
        !e.altKey &&
        document.activeElement?.tagName !== "INPUT" &&
        document.activeElement?.tagName !== "TEXTAREA"
      ) {
        e.preventDefault()
        searchInputRef.current?.focus()
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [])

  useEffect(() => {
    if (focusRunning && focusSeconds === 0) {
      setFocusRunning(false)
      setFocusAnnouncement("Focus session complete.")
      ambientEngine.playChime()
    }
  }, [focusRunning, focusSeconds])

  useEffect(() => {
    if (ambientOn) {
      ambientEngine.updateWeather(weather)
    }
  }, [ambientOn, weather])

  useEffect(() => {
    return () => ambientEngine.dispose()
  }, [])

  const scene = SCENES[timeTheme]
  const weatherMeta = WEATHER_META[weather]
  const WeatherIcon = WEATHER_ICONS[weather]

  const formattedTime = useMemo(() => {
    if (settings.use24Hour) {
      const hh = String(now.getHours()).padStart(2, "0")
      const mm = String(now.getMinutes()).padStart(2, "0")
      return `${hh}:${mm}`
    }
    return now.toLocaleTimeString("en-US", {
      hour: "numeric",
      minute: "2-digit",
    })
  }, [now, settings.use24Hour])

  const formattedDate = useMemo(() => {
    return now.toLocaleDateString("en-US", {
      weekday: "long",
      month: "long",
      day: "numeric",
    })
  }, [now])

  const suggestions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    if (!q) return []
    return shortcuts.filter(
      (s) =>
        s.label.toLowerCase().includes(q) || s.url.toLowerCase().includes(q)
    )
  }, [searchQuery, shortcuts])

  const showSuggestions = searchFocused && suggestions.length > 0

  useEffect(() => {
    setActiveSuggestion(-1)
  }, [searchQuery])

  function toggleFullscreen() {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {})
    } else {
      document.exitFullscreen?.().catch(() => {})
    }
  }

  function toggleAmbient() {
    setAmbientOn((prev) => {
      const next = !prev
      if (next) {
        ambientEngine.start(weather)
      } else {
        ambientEngine.stop()
      }
      return next
    })
  }

  function handleSearchSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (
      showSuggestions &&
      activeSuggestion >= 0 &&
      suggestions[activeSuggestion]
    ) {
      window.open(
        suggestions[activeSuggestion].url,
        "_blank",
        "noopener,noreferrer"
      )
      setSearchFocused(false)
      return
    }
    const trimmed = searchQuery.trim()
    if (!trimmed) return
    const target =
      trimmed.startsWith("http://") || trimmed.startsWith("https://")
        ? trimmed
        : trimmed.includes(".") && !trimmed.includes(" ")
          ? `https://${trimmed}`
          : `https://www.google.com/search?q=${encodeURIComponent(trimmed)}`
    window.open(target, "_blank", "noopener,noreferrer")
  }

  function handleSearchKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (!showSuggestions) return
    if (e.key === "ArrowDown") {
      e.preventDefault()
      setActiveSuggestion((prev) =>
        prev < suggestions.length - 1 ? prev + 1 : 0
      )
    } else if (e.key === "ArrowUp") {
      e.preventDefault()
      setActiveSuggestion((prev) =>
        prev > 0 ? prev - 1 : suggestions.length - 1
      )
    } else if (e.key === "Escape") {
      e.preventDefault()
      setSearchFocused(false)
      setActiveSuggestion(-1)
    }
  }

  function handleAddShortcut(e: React.FormEvent) {
    e.preventDefault()
    const label = newLabel.trim()
    const rawUrl = newUrl.trim()
    if (!label || !rawUrl) return
    const normalized =
      rawUrl.startsWith("http://") || rawUrl.startsWith("https://")
        ? rawUrl
        : `https://${rawUrl}`
    try {
      const parsed = new URL(normalized)
      if (!parsed.hostname.includes(".")) {
        setUrlError("Enter a valid domain such as linear.app.")
        return
      }
      setShortcuts((prev) => [
        ...prev,
        {
          id: `${Date.now()}`,
          label,
          url: parsed.toString(),
          iconName: "globe",
        },
      ])
      setNewLabel("")
      setNewUrl("")
      setUrlError(null)
      setAddOpen(false)
    } catch {
      setUrlError("Enter a valid URL such as https://linear.app.")
    }
  }

  function handleRemoveShortcut(id: string) {
    setShortcuts((prev) => prev.filter((item) => item.id !== id))
  }

  const focusMinutesLabel = `${String(Math.floor(focusSeconds / 60)).padStart(2, "0")}:${String(focusSeconds % 60).padStart(2, "0")}`
  const safeDisplayName = settings.displayName.trim().slice(0, 28) || "Alex"
  const safeLocation = settings.location.trim().slice(0, 28) || "Seattle"
  const weatherReadout = `${safeLocation} · ${weatherMeta.temp} · ${weatherMeta.shortLabel}`
  const shortcutsModified =
    shortcuts.length !== DEFAULT_SHORTCUTS.length ||
    shortcuts.some((s, i) => s.id !== DEFAULT_SHORTCUTS[i]?.id)

  return (
    <div
      data-time-theme={timeTheme}
      className="relative flex min-h-screen w-full flex-col justify-between overflow-hidden p-6 md:p-7"
    >
      <WeatherOverlay
        scene={scene}
        weather={weather}
        particlesEnabled={settings.particlesEnabled}
      />

      {/* Top Peripheral HUD */}
      <header className="relative z-20 flex items-start justify-between gap-4">
        <div className="flex items-center gap-2">
          {settings.showWeather && (
            <AtmospherePopover
              timeTheme={timeTheme}
              onTimeThemeChange={setTimeTheme}
              weather={weather}
              onWeatherChange={setWeather}
              side="bottom"
              align="start"
              trigger={
                <Button
                  type="button"
                  variant="outline"
                  className="canopy-glass h-9 rounded-full border px-3.5 text-xs font-medium text-foreground shadow-sm"
                >
                  <WeatherIcon
                    data-icon="inline-start"
                    className="text-primary"
                  />
                  <span className="tabular-nums">{weatherReadout}</span>
                </Button>
              }
            />
          )}
        </div>

        <div className="flex items-center gap-4">
          {settings.showQuote && (
            <p className="hidden max-w-xs text-right font-heading text-sm text-foreground/85 italic text-pretty md:block">
              {scene.quote}
            </p>
          )}
          <Tooltip>
            <TooltipTrigger
              render={
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  aria-label="Toggle fullscreen"
                  onClick={toggleFullscreen}
                  className="canopy-glass size-10 rounded-xl border text-foreground"
                >
                  {isFullscreen ? <Minimize2 /> : <Maximize2 />}
                </Button>
              }
            />
            <TooltipContent side="bottom">
              {isFullscreen ? "Exit fullscreen" : "Fullscreen"}
            </TooltipContent>
          </Tooltip>
        </div>
      </header>

      {/* Center Focal Stage + Bottom Mode Dock */}
      <Tabs
        defaultValue="overview"
        className="relative z-10 flex flex-1 flex-col justify-between"
      >
        <main className="mx-auto my-auto flex w-full max-w-2xl flex-col items-center justify-center py-8">
          <TabsContent
            value="overview"
            className="flex w-full flex-col items-center gap-6"
          >
            {/* Hero Clock + Date + Editorial Greeting */}
            <div className="animate-canopy-enter flex flex-col items-center gap-1 text-center">
              <span className="text-sm font-medium tracking-wide text-foreground/90">
                {formattedDate}
              </span>
              <time
                dateTime={now.toISOString()}
                className="text-6xl font-bold tracking-tight text-foreground tabular-nums select-none sm:text-[88px] sm:leading-[92px] sm:tracking-[-2.5px]"
              >
                {formattedTime}
              </time>
              <h1 className="max-w-xl truncate font-heading text-3xl font-semibold tracking-tight text-foreground text-balance sm:text-[40px] sm:leading-[48px]">
                {scene.greetingPrefix}, {safeDisplayName}.
              </h1>
            </div>

            {/* Search Bar with Keyboard-Navigable Suggestions */}
            <form
              ref={searchContainerRef}
              onSubmit={handleSearchSubmit}
              onBlur={(e) => {
                if (
                  !e.currentTarget.contains(e.relatedTarget as Node | null)
                ) {
                  setSearchFocused(false)
                  setActiveSuggestion(-1)
                }
              }}
              role="search"
              className="animate-canopy-enter animate-delay-1 relative w-full"
            >
              <InputGroup className="canopy-glass h-12 rounded-xl border px-1.5 shadow-lg">
                <InputGroupAddon align="inline-start">
                  <Search aria-hidden="true" />
                </InputGroupAddon>
                <InputGroupInput
                  ref={searchInputRef}
                  type="search"
                  role="combobox"
                  aria-label="Search or enter a URL"
                  aria-expanded={showSuggestions}
                  aria-controls="canopy-search-suggestions"
                  aria-autocomplete="list"
                  aria-activedescendant={
                    activeSuggestion >= 0 && suggestions[activeSuggestion]
                      ? `suggestion-${suggestions[activeSuggestion].id}`
                      : undefined
                  }
                  placeholder="Search or enter a URL"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onFocus={() => setSearchFocused(true)}
                  onKeyDown={handleSearchKeyDown}
                  className="text-base text-foreground placeholder:text-muted-foreground"
                />
                <InputGroupAddon align="inline-end" className="gap-1.5">
                  {!searchQuery && (
                    <kbd className="hidden rounded border border-border px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground sm:inline-block">
                      /
                    </kbd>
                  )}
                  <InputGroupButton
                    type="submit"
                    variant="default"
                    size="icon-sm"
                    aria-label="Submit search"
                    className="size-9 rounded-lg"
                  >
                    <ArrowRight />
                  </InputGroupButton>
                </InputGroupAddon>
              </InputGroup>

              {showSuggestions && (
                <ul
                  id="canopy-search-suggestions"
                  role="listbox"
                  aria-label="Matching shortcuts"
                  className="canopy-glass absolute inset-x-0 top-full z-30 mt-2 flex flex-col gap-1 rounded-xl border p-1.5 shadow-xl"
                >
                  {suggestions.map((item, idx) => {
                    const isActive = idx === activeSuggestion
                    return (
                      <li
                        key={item.id}
                        id={`suggestion-${item.id}`}
                        role="option"
                        aria-selected={isActive}
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => {
                          window.open(item.url, "_blank", "noopener,noreferrer")
                          setSearchFocused(false)
                        }}
                        className={cn(
                          "group flex cursor-pointer items-center justify-between rounded-lg px-3 py-2 text-sm text-foreground transition-colors hover:bg-secondary",
                          isActive && "bg-secondary"
                        )}
                      >
                        <span className="flex items-center gap-2.5">
                          <ShortcutIcon
                            name={item.iconName}
                            accent={item.accent}
                          />
                          <span className="font-medium">{item.label}</span>
                        </span>
                        <span className="truncate text-xs text-muted-foreground">
                          {item.url.replace(/^https?:\/\//, "")}
                        </span>
                      </li>
                    )
                  })}
                </ul>
              )}
            </form>

            {/* Quick-Access Shortcuts Grid */}
            <nav
              aria-label="Quick shortcuts"
              className="animate-canopy-enter animate-delay-2 w-full"
            >
              <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {shortcuts.map((item) => (
                  <li key={item.id} className="group/tile relative">
                    <a
                      href={item.url}
                      target="_blank"
                      rel="noreferrer"
                      className="canopy-glass group flex items-center gap-2.5 rounded-xl border py-2.5 pr-8 pl-3.5 text-sm font-medium text-foreground transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                    >
                      <ShortcutIcon
                        name={item.iconName}
                        accent={item.accent}
                      />
                      <span className="truncate">{item.label}</span>
                    </a>
                    <button
                      type="button"
                      aria-label={`Remove ${item.label}`}
                      onClick={() => handleRemoveShortcut(item.id)}
                      className="absolute top-1/2 right-1.5 inline-flex size-6 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground opacity-0 transition-opacity group-focus-within/tile:opacity-100 group-hover/tile:opacity-100 hover:bg-secondary hover:text-foreground focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                    >
                      <X className="size-3.5" aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>

              <div className="mt-3 flex items-center justify-center gap-2">
                {shortcutsModified && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setShortcuts(DEFAULT_SHORTCUTS)}
                    className="rounded-full text-xs text-muted-foreground hover:text-foreground"
                  >
                    Restore defaults
                  </Button>
                )}
                <Dialog
                  open={addOpen}
                  onOpenChange={(open) => {
                    setAddOpen(open)
                    if (!open) setUrlError(null)
                  }}
                >
                  <DialogTrigger
                    render={
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="rounded-full text-xs text-muted-foreground hover:text-foreground"
                      >
                        <Plus data-icon="inline-start" />
                        Add shortcut
                      </Button>
                    }
                  />
                  <DialogContent className="canopy-glass border sm:max-w-sm">
                    <DialogHeader>
                      <DialogTitle>Add shortcut</DialogTitle>
                      <DialogDescription>
                        Pin a quick-access link to your Overview grid.
                      </DialogDescription>
                    </DialogHeader>
                    <form
                      onSubmit={handleAddShortcut}
                      className="flex flex-col gap-4"
                    >
                      <FieldGroup className="gap-3">
                        <Field>
                          <FieldLabel htmlFor="shortcut-label">Name</FieldLabel>
                          <Input
                            id="shortcut-label"
                            value={newLabel}
                            onChange={(e) => setNewLabel(e.target.value)}
                            placeholder="Linear"
                            maxLength={24}
                            required
                          />
                        </Field>
                        <Field data-invalid={Boolean(urlError) || undefined}>
                          <FieldLabel htmlFor="shortcut-url">URL</FieldLabel>
                          <Input
                            id="shortcut-url"
                            value={newUrl}
                            aria-invalid={Boolean(urlError)}
                            onChange={(e) => {
                              setNewUrl(e.target.value)
                              if (urlError) setUrlError(null)
                            }}
                            placeholder="https://linear.app"
                            required
                          />
                          {urlError ? (
                            <FieldError>{urlError}</FieldError>
                          ) : (
                            <FieldDescription>
                              Supports full URLs or domains like linear.app.
                            </FieldDescription>
                          )}
                        </Field>
                      </FieldGroup>
                      <DialogFooter>
                        <Button type="submit">Save shortcut</Button>
                      </DialogFooter>
                    </form>
                  </DialogContent>
                </Dialog>
              </div>
            </nav>
          </TabsContent>

          <TabsContent value="focus" className="w-full">
            <FocusPanel
              presetMinutes={focusPreset}
              secondsLeft={focusSeconds}
              running={focusRunning}
              intention={focusIntention}
              statusAnnouncement={focusAnnouncement}
              onIntentionChange={setFocusIntention}
              onSelectPreset={(minutes) => {
                setFocusRunning(false)
                setFocusPreset(minutes)
                setFocusSeconds(minutes * 60)
                setFocusAnnouncement(`Focus timer set to ${minutes} minutes.`)
              }}
              onToggleRunning={() => {
                setFocusRunning((prev) => {
                  const next = !prev
                  setFocusAnnouncement(
                    next ? "Focus timer started." : "Focus timer paused."
                  )
                  return next
                })
              }}
              onReset={() => {
                setFocusRunning(false)
                setFocusSeconds(focusPreset * 60)
                setFocusAnnouncement("Focus timer reset.")
              }}
            />
          </TabsContent>
        </main>

        {/* Bottom Peripheral HUD */}
        <footer className="relative z-20 flex flex-wrap items-center justify-between gap-4">
          {/* Bottom-Left: Scene Caption & Procedural Ambient Audio Toggle */}
          <div className="flex items-center gap-4">
            <div className="flex flex-col">
              <span className="text-xs font-medium text-foreground">
                {scene.title}
              </span>
              <span className="text-xs text-muted-foreground">
                {scene.location}
              </span>
            </div>

            <Button
              type="button"
              variant="outline"
              size="sm"
              aria-pressed={ambientOn}
              onClick={toggleAmbient}
              className={cn(
                "canopy-glass rounded-full border text-xs",
                ambientOn ? "text-primary" : "text-muted-foreground"
              )}
            >
              <AudioLines data-icon="inline-start" />
              {ambientOn ? `${weatherMeta.ambientLabel} On` : "Ambient Off"}
            </Button>
          </div>

          {/* Bottom-Center: Floating Mode Dock */}
          <div className="order-first flex w-full justify-center sm:order-none sm:w-auto">
            <TabsList
              aria-label="Workspace modes"
              className="canopy-glass h-11 rounded-xl border p-1"
            >
              <TabsTrigger
                value="overview"
                className="rounded-lg px-3.5 text-sm font-medium data-active:bg-primary data-active:text-primary-foreground"
              >
                <Sun data-icon="inline-start" />
                Overview
              </TabsTrigger>
              <TabsTrigger
                value="focus"
                className="rounded-lg px-3.5 text-sm font-medium data-active:bg-primary data-active:text-primary-foreground"
              >
                <Timer data-icon="inline-start" />
                <span>Focus</span>
                {focusRunning && (
                  <span className="font-mono text-xs tabular-nums opacity-85">
                    {focusMinutesLabel}
                  </span>
                )}
              </TabsTrigger>
            </TabsList>
          </div>

          {/* Bottom-Right: Atmosphere Switcher & Settings */}
          <div className="flex items-center gap-2">
            <AtmospherePopover
              timeTheme={timeTheme}
              onTimeThemeChange={setTimeTheme}
              weather={weather}
              onWeatherChange={setWeather}
              side="top"
              align="end"
              trigger={
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  title="Atmosphere & weather"
                  aria-label="Atmosphere and weather background"
                  className="canopy-glass size-10 rounded-xl border text-foreground"
                >
                  <Mountain />
                </Button>
              }
            />

            <SettingsDialog
              settings={settings}
              onChange={setSettings}
              trigger={
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  title="Preferences"
                  aria-label="Open settings"
                  className="canopy-glass size-10 rounded-xl border text-foreground"
                >
                  <Settings />
                </Button>
              }
            />
          </div>
        </footer>
      </Tabs>
    </div>
  )
}

export default App
