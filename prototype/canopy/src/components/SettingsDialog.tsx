import type { ReactElement } from "react"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Separator } from "@/components/ui/separator"
import { Switch } from "@/components/ui/switch"

export interface CanopySettings {
  displayName: string
  location: string
  use24Hour: boolean
  showQuote: boolean
  showWeather: boolean
  particlesEnabled: boolean
}

interface SettingsDialogProps {
  settings: CanopySettings
  onChange: (next: CanopySettings) => void
  trigger: ReactElement
}

export function SettingsDialog({
  settings,
  onChange,
  trigger,
}: SettingsDialogProps) {
  return (
    <Dialog>
      <DialogTrigger render={trigger} />
      <DialogContent className="canopy-glass border sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Canopy Preferences</DialogTitle>
          <DialogDescription>
            Customize your standalone New Tab prototype. Changes stay in memory.
          </DialogDescription>
        </DialogHeader>

        <FieldGroup className="gap-4">
          <Field>
            <FieldLabel htmlFor="canopy-display-name">Display name</FieldLabel>
            <Input
              id="canopy-display-name"
              value={settings.displayName}
              maxLength={28}
              onChange={(e) =>
                onChange({ ...settings, displayName: e.target.value })
              }
              placeholder="Alex"
            />
            <FieldDescription>
              Used in the time-of-day editorial greeting.
            </FieldDescription>
          </Field>

          <Field>
            <FieldLabel htmlFor="canopy-location">Location</FieldLabel>
            <Input
              id="canopy-location"
              value={settings.location}
              maxLength={28}
              onChange={(e) =>
                onChange({ ...settings, location: e.target.value })
              }
              placeholder="Seattle"
            />
            <FieldDescription>
              Shown in the top-left weather HUD.
            </FieldDescription>
          </Field>

          <Separator />

          <Field orientation="horizontal">
            <FieldContent>
              <FieldLabel htmlFor="canopy-24h">24-hour clock</FieldLabel>
              <FieldDescription>
                Display hero time in 24-hour format.
              </FieldDescription>
            </FieldContent>
            <Switch
              id="canopy-24h"
              checked={settings.use24Hour}
              onCheckedChange={(checked) =>
                onChange({ ...settings, use24Hour: checked })
              }
            />
          </Field>

          <Field orientation="horizontal">
            <FieldContent>
              <FieldLabel htmlFor="canopy-quote">Daily quote</FieldLabel>
              <FieldDescription>
                Show the editorial serif quote in the top-right HUD.
              </FieldDescription>
            </FieldContent>
            <Switch
              id="canopy-quote"
              checked={settings.showQuote}
              onCheckedChange={(checked) =>
                onChange({ ...settings, showQuote: checked })
              }
            />
          </Field>

          <Field orientation="horizontal">
            <FieldContent>
              <FieldLabel htmlFor="canopy-weather">Weather HUD</FieldLabel>
              <FieldDescription>
                Display location and temperature in the top-left corner.
              </FieldDescription>
            </FieldContent>
            <Switch
              id="canopy-weather"
              checked={settings.showWeather}
              onCheckedChange={(checked) =>
                onChange({ ...settings, showWeather: checked })
              }
            />
          </Field>

          <Field orientation="horizontal">
            <FieldContent>
              <FieldLabel htmlFor="canopy-particles">
                Atmospheric weather layers
              </FieldLabel>
              <FieldDescription>
                GPU-composited rain, coastal fog, sunbeams, and starlight.
              </FieldDescription>
            </FieldContent>
            <Switch
              id="canopy-particles"
              checked={settings.particlesEnabled}
              onCheckedChange={(checked) =>
                onChange({ ...settings, particlesEnabled: checked })
              }
            />
          </Field>
        </FieldGroup>
      </DialogContent>
    </Dialog>
  )
}
