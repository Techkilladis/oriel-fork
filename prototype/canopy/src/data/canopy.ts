export type TimeTheme = "morning" | "afternoon" | "evening" | "night"
export type WeatherCondition = "clear" | "rain" | "fog" | "starlight"

export interface SceneConfig {
  img: string
  greetingPrefix: string
  title: string
  location: string
  quote: string
  alt: string
}

export interface ShortcutItem {
  id: string
  label: string
  url: string
  iconName:
    | "play"
    | "compass"
    | "music"
    | "inbox"
    | "code"
    | "graduation"
    | "terminal"
    | "sparkles"
    | "globe"
  accent?: boolean
}

export const SCENES: Record<TimeTheme, SceneConfig> = {
  morning: {
    img: "/images/bg_morning.jpg",
    greetingPrefix: "Good morning",
    title: "Sunrise cliffs",
    location: "Mendocino Coast",
    quote: "“Begin with calm intention.”",
    alt: "Morning sunlight breaking over coastal evergreen cliffs",
  },
  afternoon: {
    img: "/images/bg_afternoon.jpg",
    greetingPrefix: "Good afternoon",
    title: "Harbor rain",
    location: "Pacific Northwest",
    quote: "“Stillness is where clarity begins.”",
    alt: "Atmospheric coastal forest and lighthouse in soft rain",
  },
  evening: {
    img: "/images/bg_evening.jpg",
    greetingPrefix: "Good evening",
    title: "Coastal twilight",
    location: "Cliffs of Moher",
    quote: "“Breathe out the noise of the day.”",
    alt: "Warm coastal dusk settling over ocean cliffs",
  },
  night: {
    img: "/images/bg_night.jpg",
    greetingPrefix: "Quiet night",
    title: "Starlit alpine lake",
    location: "Cascade Ridge",
    quote: "“Rest is part of the craft.”",
    alt: "Starlit night sky reflected over an alpine lake",
  },
}

export const WEATHER_META: Record<
  WeatherCondition,
  { temp: string; shortLabel: string; ambientLabel: string }
> = {
  clear: {
    temp: "62°F",
    shortLabel: "Clear",
    ambientLabel: "Warm Breeze",
  },
  rain: {
    temp: "54°F",
    shortLabel: "Rain",
    ambientLabel: "Soft Rain",
  },
  fog: {
    temp: "51°F",
    shortLabel: "Coastal Fog",
    ambientLabel: "Coastal Mist",
  },
  starlight: {
    temp: "48°F",
    shortLabel: "Starlight",
    ambientLabel: "Night Air",
  },
}

export const DEFAULT_SHORTCUTS: ShortcutItem[] = [
  {
    id: "youtube",
    label: "YouTube",
    url: "https://youtube.com",
    iconName: "play",
  },
  {
    id: "google",
    label: "Google",
    url: "https://google.com",
    iconName: "compass",
    accent: true,
  },
  {
    id: "yt-music",
    label: "YT Music",
    url: "https://music.youtube.com",
    iconName: "music",
  },
  {
    id: "inbox",
    label: "Inbox",
    url: "https://mail.google.com",
    iconName: "inbox",
  },
  {
    id: "github",
    label: "GitHub",
    url: "https://github.com",
    iconName: "code",
  },
  {
    id: "vit",
    label: "VIT Portal",
    url: "https://vtop.vit.ac.in",
    iconName: "graduation",
  },
  {
    id: "leetcode",
    label: "Problems",
    url: "https://leetcode.com",
    iconName: "terminal",
    accent: true,
  },
  {
    id: "gemini",
    label: "Gemini",
    url: "https://gemini.google.com",
    iconName: "sparkles",
  },
]

export function detectTimeOfDay(date = new Date()): TimeTheme {
  const h = date.getHours()
  if (h >= 5 && h < 12) return "morning"
  if (h >= 12 && h < 17) return "afternoon"
  if (h >= 17 && h < 21) return "evening"
  return "night"
}
