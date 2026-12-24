import { z } from 'zod';

const range = (min, max) => z.number().min(min).max(max);
const seasons = ['0321', '0621', '0921', '1221'];
const layers = z.strictObject({
  grades: z.boolean().default(true),
  vineyards: z.boolean().default(true),
  lieuxdits: z.boolean().default(true),
  soil: z.boolean().default(false),
  soilOpacity: range(0, 1).default(0.6),
  hydro: z.boolean().default(false),
  terroir: z.boolean().default(false),
  domaines: z.boolean().default(true),
  crus: z.boolean().default(true),
});

const sunlight = z.strictObject({
  date: z.union([z.enum(seasons), z.iso.date().refine(date => date >= '1981-01-01', 'Weather starts in 1981')])
    .describe('YYYY-MM-DD, or MMDD for a season without weather'),
  minutes: range(0, 1439).int().describe('Local solar time in minutes after midnight'),
  play: z.boolean().default(false).describe('Run the clock while filming, 125 minutes per second'),
});
const weather = z.strictObject({
  wind: z.boolean().default(true),
  rain: z.boolean().default(true).describe('Rain and snow'),
  clouds: z.boolean().default(true).describe('Cloud and mist'),
});

// Mirror the subset of Scene and ShotSettings supported by the recorder.
const scene = z.strictObject({
  name: z.string().trim().min(1).max(80).optional(),
  camera: z.strictObject({
    center: z.tuple([range(-180, 180), range(-85, 85)]).describe('[longitude, latitude]'),
    zoom: range(7, 18),
    bearing: range(-360, 360).default(0),
    pitch: range(0, 75).default(0),
  }),
  region: z.enum([
    'barossa', 'adelaide-hills', 'hunter', 'mclaren-vale', 'margaret-river', 'yarra-valley',
    'tasmania', 'great-southern', 'barolo', 'barbaresco', 'chianti-classico', 'etna',
    'ribera', 'rioja', 'galicia', 'priorat', 'burgundy', 'bordeaux', 'rhone', 'champagne',
    'napa', 'willamette', 'sonoma', 'alsace', 'beaujolais', 'loire', 'jura', 'languedoc',
    'roussillon', 'provence', 'sud-ouest', 'savoie', 'corse',
  ]).default('burgundy'),
  lang: z.enum(['en', 'ko', 'ja']).default('en'),
  terrain: z.boolean().default(true),
  basemap: z.enum(['satellite', 'plan']).default('satellite'),
  analysis: z.enum(['none', 'slope', 'aspect']).default('none'),
  layers: layers.prefault({}),
  sunlight: sunlight.optional().describe('Sun and slope shading'),
  weather: weather.optional().describe('Weather of the sunlight date, or live without sunlight. Omit for none'),
  duration: range(0, 600).default(5).describe('Hold seconds'),
  move: range(0, 60).default(3).describe('Incoming transition seconds, ignored on first scene'),
  rotate: z.boolean().default(false),
  speed: range(1, 30).default(6),
  direction: z.union([z.literal(1), z.literal(-1)]).default(1),
}).refine(s => !s.weather || !seasons.includes(s.sunlight?.date), {
  path: ['weather'], message: 'Needs a full sunlight date, or no sunlight for live weather',
});

export const clip = z.strictObject({
  scenes: z.array(scene).min(1).max(100),
  aspect_ratio: z.enum(['9:16', '16:9', '1:1', 'screen', 'free']).default('9:16'),
  show_credits: z.boolean().default(false),
}).refine(({ scenes }) => {
  const seconds = scenes.reduce((t, s, i) => t + s.duration + (i ? s.move : 0), 0);
  return seconds > 0 && seconds <= 600;
}, 'Clip must be longer than zero and at most 600 seconds');

export function library({ scenes, aspect_ratio }) {
  const shots = {};
  const saved = scenes.map(({ name, camera, lang, terrain, duration, move, rotate, speed, direction, ...map }, i) => {
    const id = 'shot-' + (i + 1);
    shots[id] = { duration, move, rotate, speed, direction, unlimited: false };
    const view = [...camera.center, camera.zoom, camera.bearing, camera.pitch].join(',');
    const query = new URLSearchParams({ lang, view, scene: JSON.stringify({ v: 1, ...map }) });
    if (terrain) query.set('terrain', '1');
    return { id, name: name ?? id, folderId: 'film', query: '?' + query };
  });
  return {
    v: 2, lastFolder: 'film', saved,
    folders: [{ id: 'film', name: 'Recorder', film: { ratio: aspect_ratio, shots } }],
  };
}
