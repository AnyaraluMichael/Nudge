import * as H from '@hugeicons/core-free-icons';
const ICON = { menu: H.Settings01Icon, close: H.Cancel01Icon, add: H.ArrowUp02Icon, tick: H.Tick02Icon, del: H.Delete02Icon, repeat: H.RepeatIcon, clock: H.Clock01Icon, mic: H.Mic01Icon, keyboard: H.CursorTextIcon, handle: H.DragDropVerticalIcon,
  home: H.Home01Icon, tasks: H.Task01Icon, calendar: H.Calendar03Icon, weather: H.CloudIcon, timer: H.Timer02Icon, tray: H.InboxIcon, link: H.Link01Icon, folder: H.Folder01Icon, music: H.MusicNote01Icon, play: H.PlayIcon, pause: H.PauseIcon, next: H.NextIcon, previous: H.PreviousIcon,
  mirror: H.WebcamIcon, memory: H.RamMemoryIcon, power: H.PowerIcon, lock: H.LockIcon, sleep: H.Moon02Icon, restart: H.RefreshIcon, plus: H.PlusSignIcon, left: H.ArrowLeft01Icon, right: H.ArrowRight01Icon, place: H.Location01Icon, drop: H.InboxDownloadIcon,
  walk: H.WalkingIcon,
  sun: H.Sun03Icon, moon: H.Moon02Icon, cloudy: H.CloudIcon, partly: H.SunCloud02Icon, partlyNight: H.MoonCloudIcon, rain: H.CloudAngledRainIcon, drizzle: H.CloudLittleRainIcon, storm: H.CloudAngledRainZapIcon, snow: H.CloudSnowIcon, fog: H.CloudFogIcon };
for (const k in ICON) if (!ICON[k]) throw new Error('No icon: ' + k);
const kebab = (k) => k.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase());
export const icon = (n) => `<svg class="hi" viewBox="0 0 24 24" fill="none" aria-hidden="true">${ICON[n].map(([t, a]) => `<${t} ${Object.entries(a).filter(([k]) => k !== 'key').map(([k, v]) => `${kebab(k)}="${k === 'strokeWidth' ? 1.8 : v}"`).join(' ')}/>`).join('')}</svg>`;
