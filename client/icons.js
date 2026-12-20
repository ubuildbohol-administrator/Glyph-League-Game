// All navigation icons use the same stroke weight and 24-unit grid.
const paths = {
  player: 'M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM4 21v-2c0-4 4-6 8-6s8 2 8 6v2',
  trophy: 'M5 3h14c0 9-2 12-7 12S5 12 5 3ZM5 5H1c0 5 2 7 6 7M19 5h4c0 5-2 7-6 7M12 15v5M7 21h10',
  swords: 'M3 2l4 1 12 13-3 3L3 6ZM21 2l-4 1-4 5m-3 6-5 5m3-8-5 5 3 3 6-6m4-2 5-5V2M2 22l3-3m14 0 3 3M2 14l8 8m12-8-8 8',
  diamond: 'M12 2l7 10-7 10-7-10ZM12 2l-2 10 2 10 2-10ZM2 12h20',
  practice: 'M12 2a10 10 0 1 0 .1 0M12 6a6 6 0 1 0 .1 0M12 12l8-8m-2 2V1m0 5h5',
  book: 'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5Q17 3 12 6v14M5 9l4 1m-4 3 4 1m6-4 4-1m-4 5 4-1',
  sound: 'M2 9h4l5-5v16l-5-5H2ZM15 8q4 4 0 8M18 5q8 7 0 14',
  mute: 'M2 9h4l5-5v16l-5-5H2ZM16 9l6 6m-6 0 6-6',
  full: 'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',
  settings: 'M2 7h10m5 0h5M2 17h5m5 0h10M17 7a2.5 2.5 0 1 0-5 0 2.5 2.5 0 1 0 5 0ZM12 17a2.5 2.5 0 1 0-5 0 2.5 2.5 0 1 0 5 0Z',
  close: 'M5 5l14 14M5 19 19 5',
  check: 'M4 13l5 5L21 5',
  bolt: 'M15 1 3 14h8l-2 9 12-13h-8Z',
  clock: 'M12 2a10 10 0 1 0 .1 0M12 6v7l5 2'
};
export const icon = name => `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[name]}"/></svg>`;
export const crest = `<svg class="crest" viewBox="-164 -48 328 96" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.4">
<defs><linearGradient id="crystal" x1=".5" x2=".5" y1="0" y2="1"><stop stop-color="#fff9c4"/><stop offset=".55" stop-color="#4efbeb"/><stop offset="1" stop-color="#079db3"/></linearGradient>
<g id="feather"><path d="M15 -7H54L68 0H137M26 7H42L54 0H94M26 1H36L78 -15H96M12 -31A34 34 0 0 1 12 31"/><path d="M64 0L69 -5L74 0L69 5Z M95 0L99 -3L103 0L99 3Z" fill="currentColor"/></g></defs>
<use href="#feather"/><use href="#feather" transform="scale(-1 1)"/>
<path d="M0 -42L22 0L0 42L-22 0Z M0 -30L15 0L0 30L-15 0Z"/>
<path d="M0 -25L10 0L0 25L-10 0Z" fill="url(#crystal)" stroke="none"/>
<path d="M0 -22L3 -2L18 0L3 2L0 22L-3 2L-18 0L-3 -2Z" fill="#ffffdb" stroke="none"/></svg>`;
