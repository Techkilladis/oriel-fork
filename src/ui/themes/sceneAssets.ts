import type { SceneVariant } from './newTabStore'
import sunlitStudyImg from './assets/sunlit-study.jpg'
import sunlitEveningImg from './assets/sunlit-evening.jpg'
import sunlitNightImg from './assets/sunlit-night.jpg'
import sunlitRainImg from './assets/sunlit-rain.jpg'

export const SCENE_IMAGES: Record<SceneVariant, string> = {
  daylight: sunlitStudyImg,
  evening: sunlitEveningImg,
  night: sunlitNightImg,
  rain: sunlitRainImg,
}
