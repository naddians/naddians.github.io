import { BEYOND_SERIES, F1_GROUPS, type GallerySlug, type PhotoFolder } from '../data/site';

export interface Photo {
  alt: string;
  image: ImageMetadata;
}

/** Группа кадров внутри раздела: серия и её кадры (BEYOND_SERIES в site.ts). */
export interface PhotoGroup {
  slug: string;
  /** Папка группы Formula 1 — по ней берутся переведённые названия (F1_GROUPS). */
  folder?: PhotoFolder;
  title: string;
  /** Название в оглавлении раздела, если полное там длинно (BEYOND_SERIES). */
  short?: string;
  photos: Photo[];
}

// Единственное место, где читается папка с фотографиями. Всё её содержимое
// попадает на сайт автоматически — это и есть «положить файл и запушить» (ТЗ §7).
const MODULES = import.meta.glob<{ default: ImageMetadata }>(
  '/src/photos/**/*.{jpg,jpeg,png,JPG,JPEG,PNG}',
  { eager: true },
);

/**
 * Описания кадров для поиска по картинкам (F1_P25). Файл генерируемый: его
 * пишет `npm run photos` из scripts/captions.json, где ключ — имя оригинала
 * в inbox/. Здесь ключ уже другой — путь файла на сайте: «people/010-people.jpg».
 * Кадра нет в списке — подпись остаётся общей, по разделу.
 */
import CAPTIONS from '../data/captions.json';

/** «/src/photos/people/010-people.jpg» → «people/010-people.jpg». */
function captionFor(path: string): string | undefined {
  return (CAPTIONS as Record<string, string>)[path.replace('/src/photos/', '')];
}

/** «10-spa-2026-eau-rouge.jpg» → «Spa 2026 eau rouge». Подписи не видны, это alt (ТЗ §6). */
function altFromPath(path: string): string {
  const file = path.split('/').pop() ?? '';
  const text = file
    .replace(/\.[^.]+$/, '')
    .replace(/^\d+[-_]/, '')
    .replace(/[-_]+/g, ' ')
    .trim();
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** «010-porsche.jpg» → «porsche». Хвост имени = имя подпапки в inbox/. */
function slugFromPath(path: string): string {
  const file = path.split('/').pop() ?? '';
  return file.replace(/\.[^.]+$/, '').replace(/^\d+[-_]/, '').toLowerCase();
}

/** Кадры одной папки в порядке префикса NN- в имени файла. */
function photosInFolder(folder: string): Photo[] {
  return Object.entries(MODULES)
    .filter(([path]) => path.startsWith(`/src/photos/${folder}/`))
    .sort(([a], [b]) => a.localeCompare(b, 'en'))
    .map(([path, mod]) => ({ alt: captionFor(path) ?? altFromPath(path), image: mod.default }));
}

/**
 * Кадры раздела или одной папки в порядке префикса NN- в имени файла.
 * У Formula 1 своей папки нет — это кадры трёх групп подряд, в порядке
 * F1_GROUPS (F1_P105).
 */
export function photosIn(gallery: GallerySlug | PhotoFolder): Photo[] {
  if (gallery === 'formula1') return F1_GROUPS.flatMap(({ folder }) => photosInFolder(folder));
  return photosInFolder(gallery);
}

/**
 * Разделы, которые показываются не одной лентой, а группами с заголовками.
 * Здесь Beyond F1, где группа = серия (site.ts, BEYOND_SERIES). Formula 1
 * тоже разложен по группам, но они берутся из папок — см. groupsIn.
 */
const GROUPED: Partial<Record<GallerySlug, readonly { slug: string; title: string; short?: string }[]>> = {
  beyond: BEYOND_SERIES,
};

/**
 * Кадры раздела, разложенные по группам. Группа узнаётся по имени файла:
 * `010-porsche.jpg` → `porsche`; это имя ставит scripts/photos.mjs по имени
 * подпапки в inbox/. Порядок групп — как в BEYOND_SERIES, порядок внутри —
 * как в обычной галерее, по номеру в имени файла. Пустые группы не возвращаются:
 * серия, к которой ещё нет кадров, на странице не появляется.
 * Кадр, положенный в раздел без подпапки, серии не имеет — он уедет в конец
 * группой без заголовка.
 */
export function groupsIn(gallery: GallerySlug): PhotoGroup[] {
  // Formula 1: группа = папка (F1_GROUPS), а не хвост имени файла, как в
  // Beyond. Названия пустые — их ставит страница на языке посетителя.
  if (gallery === 'formula1') {
    return F1_GROUPS.map(({ slug, folder }) => ({ slug, folder, title: '', photos: photosInFolder(folder) })).filter(
      (group) => group.photos.length > 0,
    );
  }

  const series = GROUPED[gallery];
  if (!series) return [];

  const buckets = new Map(series.map((item) => [item.slug, [] as Photo[]]));
  const loose: Photo[] = [];

  for (const [path, mod] of Object.entries(MODULES).sort(([a], [b]) => a.localeCompare(b, 'en'))) {
    if (!path.startsWith(`/src/photos/${gallery}/`)) continue;
    const slug = slugFromPath(path);
    const bucket = buckets.get(slug);
    const title = series.find((item) => item.slug === slug)?.title;
    // Описание кадра важнее названия серии: серия у всех кадров одна и та же,
    // а Google ищет по тому, что на конкретной фотографии.
    (bucket ?? loose).push({ alt: captionFor(path) ?? title ?? altFromPath(path), image: mod.default });
  }

  const groups = series
    .map((item) => ({ ...item, photos: buckets.get(item.slug) ?? [] }))
    .filter((group) => group.photos.length > 0);

  return loose.length > 0 ? [...groups, { slug: '', title: '', photos: loose }] : groups;
}

/** Один кадр по точному пути, например 'hero.jpg' или 'about/portrait.jpg'. */
export function photoAt(relativePath: string): ImageMetadata | undefined {
  return MODULES[`/src/photos/${relativePath}`]?.default;
}
