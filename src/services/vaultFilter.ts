import { getVaultMediaType, type VaultPhotoEntry } from './vaultPhotos';

export type VaultLibraryTab = 'all' | 'favorites' | 'hidden';
export type VaultDateFilter = 'all' | 'today' | 'week' | 'month' | 'older' | 'custom';

export type VaultCustomDateRange = {
  fromMs: number;
  toMs: number;
};

export const DATE_FILTER_OPTIONS: { id: VaultDateFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'today', label: 'Today' },
  { id: 'week', label: 'This Week' },
  { id: 'month', label: 'This Month' },
  { id: 'older', label: 'Older' },
  { id: 'custom', label: 'Custom' },
];

const MONTH_NAMES = [
  'january',
  'february',
  'march',
  'april',
  'may',
  'june',
  'july',
  'august',
  'september',
  'october',
  'november',
  'december',
];

const MONTH_SHORT = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

function startOfDayMs(date: Date): number {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

function endOfDayMs(date: Date): number {
  const d = new Date(date);
  d.setHours(23, 59, 59, 999);
  return d.getTime();
}

function startOfTodayMs(): number {
  return startOfDayMs(new Date());
}

function startOfWeekMs(): number {
  const d = new Date();
  const day = d.getDay();
  const daysFromMonday = (day + 6) % 7;
  d.setDate(d.getDate() - daysFromMonday);
  return startOfDayMs(d);
}

function startOfMonthMs(): number {
  const d = new Date();
  d.setDate(1);
  return startOfDayMs(d);
}

export function defaultCustomDateRange(): VaultCustomDateRange {
  const to = new Date();
  const from = new Date();
  from.setDate(from.getDate() - 30);
  return {
    fromMs: startOfDayMs(from),
    toMs: endOfDayMs(to),
  };
}

export function formatShortDate(ms: number): string {
  return new Date(ms).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function getEntryFilename(entry: VaultPhotoEntry): string {
  const base = entry.relativePath.split('/').pop() ?? entry.relativePath;
  return base.split('?')[0] ?? base;
}

function getEntryDateSearchTokens(entry: VaultPhotoEntry): string[] {
  const d = new Date(entry.createdAt);
  const y = d.getFullYear();
  const m = d.getMonth() + 1;
  const day = d.getDate();
  const pad = (n: number) => String(n).padStart(2, '0');

  return [
    d.toLocaleDateString(),
    d.toLocaleDateString(undefined, { dateStyle: 'medium' }),
    d.toLocaleDateString(undefined, { dateStyle: 'long' }),
    `${m}/${day}/${y}`,
    `${pad(m)}/${pad(day)}/${y}`,
    `${y}-${pad(m)}-${pad(day)}`,
    `${y}`,
    `${MONTH_NAMES[d.getMonth()]} ${y}`,
    `${MONTH_SHORT[d.getMonth()]} ${y}`,
    `${MONTH_NAMES[d.getMonth()]} ${day}`,
    `${MONTH_SHORT[d.getMonth()]} ${day}`,
    d.toLocaleDateString(undefined, { weekday: 'long' }),
    d.toLocaleDateString(undefined, { weekday: 'short' }),
  ].map((s) => s.toLowerCase());
}

function parseQueryDateRange(query: string): { start: number; end: number } | null {
  const q = query.trim().toLowerCase();
  if (!q) {
    return null;
  }

  if (q === 'today') {
    const now = new Date();
    return { start: startOfDayMs(now), end: endOfDayMs(now) };
  }

  if (q === 'yesterday') {
    const d = new Date();
    d.setDate(d.getDate() - 1);
    return { start: startOfDayMs(d), end: endOfDayMs(d) };
  }

  const iso = q.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (iso) {
    const d = new Date(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]));
    if (!Number.isNaN(d.getTime())) {
      return { start: startOfDayMs(d), end: endOfDayMs(d) };
    }
  }

  const slash = q.match(/^(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{2,4}))?$/);
  if (slash) {
    const a = Number(slash[1]);
    const b = Number(slash[2]);
    let year = slash[3] ? Number(slash[3]) : new Date().getFullYear();
    if (year < 100) {
      year += 2000;
    }
    let month = a;
    let day = b;
    if (a > 12 && b <= 12) {
      day = a;
      month = b;
    }
    const d = new Date(year, month - 1, day);
    if (!Number.isNaN(d.getTime())) {
      return { start: startOfDayMs(d), end: endOfDayMs(d) };
    }
  }

  const yearOnly = q.match(/^(\d{4})$/);
  if (yearOnly) {
    const y = Number(yearOnly[1]);
    return {
      start: startOfDayMs(new Date(y, 0, 1)),
      end: endOfDayMs(new Date(y, 11, 31)),
    };
  }

  for (let i = 0; i < MONTH_NAMES.length; i++) {
    if (q.includes(MONTH_NAMES[i]) || q.includes(MONTH_SHORT[i])) {
      const yearMatch = q.match(/(\d{4})/);
      const y = yearMatch ? Number(yearMatch[1]) : new Date().getFullYear();
      return {
        start: startOfDayMs(new Date(y, i, 1)),
        end: endOfDayMs(new Date(y, i + 1, 0)),
      };
    }
  }

  return null;
}

export function entryMatchesSearch(entry: VaultPhotoEntry, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) {
    return true;
  }

  const mediaType = getVaultMediaType(entry);
  const textHaystack = [
    getEntryFilename(entry),
    entry.id,
    entry.relativePath,
    mediaType,
    mediaType === 'video' ? 'video movie clip' : 'photo image picture',
    ...getEntryDateSearchTokens(entry),
  ]
    .join(' ')
    .toLowerCase();

  if (textHaystack.includes(q)) {
    return true;
  }

  const dateRange = parseQueryDateRange(q);
  if (dateRange) {
    return entry.createdAt >= dateRange.start && entry.createdAt <= dateRange.end;
  }

  return false;
}

function passesDateFilter(
  entry: VaultPhotoEntry,
  dateFilter: VaultDateFilter,
  customRange?: VaultCustomDateRange,
): boolean {
  const created = entry.createdAt;

  switch (dateFilter) {
    case 'today':
      return created >= startOfTodayMs();
    case 'week':
      return created >= startOfWeekMs();
    case 'month':
      return created >= startOfMonthMs();
    case 'older':
      return created < startOfMonthMs();
    case 'custom': {
      if (!customRange) {
        return true;
      }
      return created >= customRange.fromMs && created <= customRange.toMs;
    }
    default:
      return true;
  }
}

export function filterVaultEntries(
  entries: VaultPhotoEntry[],
  options: {
    tab: VaultLibraryTab;
    query: string;
    dateFilter: VaultDateFilter;
    customRange?: VaultCustomDateRange;
  },
): VaultPhotoEntry[] {
  let list = entries;

  if (options.tab === 'hidden') {
    list = list.filter((e) => e.hidden === true);
  } else {
    list = list.filter((e) => !e.hidden);
    if (options.tab === 'favorites') {
      list = list.filter((e) => e.favorite === true);
    }
  }

  if (options.dateFilter !== 'all') {
    list = list.filter((e) =>
      passesDateFilter(e, options.dateFilter, options.customRange),
    );
  }

  const q = options.query.trim();
  if (q) {
    list = list.filter((e) => entryMatchesSearch(e, q));
  }

  return list;
}

export function countFavorites(entries: VaultPhotoEntry[]): number {
  return entries.filter((e) => e.favorite && !e.hidden).length;
}

export function countHidden(entries: VaultPhotoEntry[]): number {
  return entries.filter((e) => e.hidden).length;
}

export function hasActiveFilters(options: {
  tab: VaultLibraryTab;
  query: string;
  dateFilter: VaultDateFilter;
}): boolean {
  return (
    options.tab === 'favorites' ||
    options.tab === 'hidden' ||
    options.query.trim().length > 0 ||
    options.dateFilter !== 'all'
  );
}

export function getNoResultsSubtitle(options: {
  tab: VaultLibraryTab;
  query: string;
  dateFilter: VaultDateFilter;
  customRange?: VaultCustomDateRange;
}): string {
  const parts: string[] = [];

  if (options.tab === 'favorites') {
    parts.push('Favorites');
  }
  if (options.tab === 'hidden') {
    parts.push('Hidden');
  }
  if (options.query.trim()) {
    parts.push(`“${options.query.trim()}”`);
  }
  if (options.dateFilter === 'custom' && options.customRange) {
    parts.push(
      `${formatShortDate(options.customRange.fromMs)} – ${formatShortDate(options.customRange.toMs)}`,
    );
  } else if (options.dateFilter !== 'all') {
    const label = DATE_FILTER_OPTIONS.find((o) => o.id === options.dateFilter)?.label;
    if (label) {
      parts.push(label);
    }
  }

  if (parts.length === 0) {
    return 'Try a different search or filter.';
  }

  return `No matches for ${parts.join(' · ')}. Try another filename, date (e.g. 3/15/2024), or filter.`;
}
