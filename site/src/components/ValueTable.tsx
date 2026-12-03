import { useState, useMemo } from 'react';

export interface ValueRow {
  slug: string;
  brand: string;
  model: string;
  build: string;
  motor: string | null;
  battery_wh: number | null;
  weight_kg: number | null;
  frame: string | null;
  primary_image: string | null;
  prices: Record<string, number>;
  cv: Record<string, {
    fork: number | null;
    shock: number | null;
    drivetrain: number | null;
    brakes: number | null;
    wheelset: number | null;
    dropper: number | null;
    total: number;
  }>;
}

interface Props {
  rows: ValueRow[];
}

const SYM: Record<string, string> = { gbp: '£', eur: '€', usd: '$', cad: 'C$', aud: 'A$' };
const CUR_LABEL: Record<string, string> = { gbp: 'GBP', eur: 'EUR', usd: 'USD', cad: 'CAD', aud: 'AUD' };

type SortField = 'brand' | 'price' | 'cv' | 'frame' | 'pct' | 'weight';
type SortDir = 'asc' | 'desc';
interface SortKey { field: SortField; dir: SortDir }

const FIELD_LABEL: Record<SortField, string> = {
  brand: 'Bike',
  price: 'Price',
  cv: 'CV',
  frame: 'Frame premium',
  pct: 'CV / Price',
  weight: 'Weight',
};

// Bucket sizes — numeric values within the same bucket are treated as equal,
// so secondary sort keys can rearrange "roughly similar" bikes.
// Without bucketing, exact-tie tiebreakers almost never fire because prices/CVs are continuous.
const BUCKETS: Record<Exclude<SortField, 'brand'>, number> = {
  price: 500,
  cv: 250,
  frame: 500,
  pct: 5, // 5% bands
  weight: 0.5, // 0.5kg bands
};

function bucketize(value: number, size: number): number {
  return Math.round(value / size);
}

function compareRows(
  a: ValueRow,
  b: ValueRow,
  currency: string,
  key: SortKey,
  isFinal: boolean,
): number {
  const cvA = a.cv[currency].total;
  const cvB = b.cv[currency].total;
  const priceA = a.prices[currency];
  const priceB = b.prices[currency];
  if (key.field === 'brand') {
    const cmp = `${a.brand} ${a.model} ${a.build}`.localeCompare(`${b.brand} ${b.model} ${b.build}`);
    return key.dir === 'asc' ? cmp : -cmp;
  }
  let av: number, bv: number;
  if (key.field === 'price') { av = priceA; bv = priceB; }
  else if (key.field === 'cv') { av = cvA; bv = cvB; }
  else if (key.field === 'frame') { av = priceA - cvA; bv = priceB - cvB; }
  else if (key.field === 'weight') {
    // Bikes without a weight always sort to the bottom regardless of direction.
    const wa = a.weight_kg ?? Infinity;
    const wb = b.weight_kg ?? Infinity;
    if (wa === Infinity && wb === Infinity) return 0;
    if (wa === Infinity) return 1;
    if (wb === Infinity) return -1;
    av = wa; bv = wb;
  }
  else { av = (cvA / priceA) * 100; bv = (cvB / priceB) * 100; }
  // Bucket only when this is NOT the last key — the final key uses raw values
  // so totally identical buckets still order deterministically.
  if (!isFinal) {
    const size = BUCKETS[key.field];
    av = bucketize(av, size);
    bv = bucketize(bv, size);
  }
  return key.dir === 'asc' ? av - bv : bv - av;
}

export default function ValueTable({ rows }: Props) {
  const [currency, setCurrency] = useState<'gbp' | 'eur' | 'usd'>('gbp');
  const [search, setSearch] = useState('');
  const [motor, setMotor] = useState('all');
  const [frame, setFrame] = useState('all');
  const [sortKeys, setSortKeys] = useState<SortKey[]>([{ field: 'pct', dir: 'desc' }]);

  const filtered = useMemo(() => {
    let result = rows.filter(r => r.prices[currency]);
    if (motor !== 'all') result = result.filter(r => r.motor === motor);
    if (frame !== 'all') {
      result = result.filter(r => {
        const f = (r.frame || '').toLowerCase();
        return frame === 'carbon' ? f.includes('carbon') : (f.includes('alloy') || f.includes('alumin'));
      });
    }
    if (search) {
      const q = search.toLowerCase();
      result = result.filter(r => `${r.brand} ${r.model} ${r.build}`.toLowerCase().includes(q));
    }
    return [...result].sort((a, b) => {
      for (let i = 0; i < sortKeys.length; i++) {
        const isFinal = i === sortKeys.length - 1;
        const cmp = compareRows(a, b, currency, sortKeys[i], isFinal);
        if (cmp !== 0) return cmp;
      }
      return 0;
    });
  }, [rows, currency, search, motor, frame, sortKeys]);

  const total = rows.filter(r => r.prices[currency]).length;
  const sym = SYM[currency];

  const handleSortClick = (field: SortField, e: any) => {
    const additive = !!e?.shiftKey;
    setSortKeys(prev => {
      const idx = prev.findIndex(k => k.field === field);
      if (additive) {
        if (idx >= 0) {
          const next = [...prev];
          next[idx] = { ...next[idx], dir: next[idx].dir === 'asc' ? 'desc' : 'asc' };
          return next;
        }
        return [...prev, { field, dir: field === 'brand' ? 'asc' : 'desc' }];
      }
      // Plain click: collapse to a single sort on this field. If it was already present, flip its direction.
      if (idx >= 0) {
        return [{ field, dir: prev[idx].dir === 'asc' ? 'desc' : 'asc' }];
      }
      return [{ field, dir: field === 'brand' ? 'asc' : 'desc' }];
    });
  };

  const sortIcon = (field: SortField) => {
    const idx = sortKeys.findIndex(k => k.field === field);
    if (idx < 0) return <span class="text-[var(--color-text-3)]/40">↕</span>;
    const key = sortKeys[idx];
    return (
      <span class="text-[var(--color-accent)] inline-flex items-baseline gap-0.5">
        {key.dir === 'asc' ? '↑' : '↓'}
        {sortKeys.length > 1 && <span class="text-[9px] font-semibold">{idx + 1}</span>}
      </span>
    );
  };

  return (
    <div>
      {/* Filter bar */}
      <div class="sticky top-0 z-10 bg-[var(--color-bg)]/95 backdrop-blur-sm border-b border-[var(--color-border)] py-3 mb-4 flex flex-wrap items-center gap-2">
        <span class="text-[10px] font-semibold text-[var(--color-text-3)] uppercase tracking-wider">Region</span>
        {(['gbp', 'eur', 'usd'] as const).map(c => (
          <button
            key={c}
            onClick={() => setCurrency(c)}
            class={`px-3 py-1 rounded-full text-xs font-medium transition-all ${currency === c ? 'bg-[var(--color-text)] text-white shadow-sm' : 'bg-[var(--color-surface)] text-[var(--color-text-2)] hover:bg-[var(--color-border)]'}`}
          >
            {SYM[c]} {CUR_LABEL[c]}
          </button>
        ))}

        <div class="w-px h-5 bg-[var(--color-border)] mx-1 hidden sm:block" />

        <span class="text-[10px] font-semibold text-[var(--color-text-3)] uppercase tracking-wider">Motor</span>
        {['all', 'M2S', 'M2'].map(v => (
          <button
            key={v}
            onClick={() => setMotor(v)}
            class={`px-3 py-1 rounded-full text-xs font-medium transition-all ${motor === v ? 'bg-[var(--color-text)] text-white shadow-sm' : 'bg-[var(--color-surface)] text-[var(--color-text-2)] hover:bg-[var(--color-border)]'}`}
          >
            {v === 'all' ? 'All' : v}
          </button>
        ))}

        <div class="w-px h-5 bg-[var(--color-border)] mx-1 hidden sm:block" />

        <span class="text-[10px] font-semibold text-[var(--color-text-3)] uppercase tracking-wider">Frame</span>
        {['all', 'carbon', 'alloy'].map(v => (
          <button
            key={v}
            onClick={() => setFrame(v)}
            class={`px-3 py-1 rounded-full text-xs font-medium transition-all ${frame === v ? 'bg-[var(--color-text)] text-white shadow-sm' : 'bg-[var(--color-surface)] text-[var(--color-text-2)] hover:bg-[var(--color-border)]'}`}
          >
            {v === 'all' ? 'All' : v.charAt(0).toUpperCase() + v.slice(1)}
          </button>
        ))}

        <div class="ml-auto relative">
          <svg class="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-[var(--color-text-3)]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
          <input
            type="search"
            placeholder="Search…"
            value={search}
            onChange={e => setSearch(e.target.value)}
            class="pl-8 pr-3 py-1.5 rounded-lg border border-[var(--color-border)] text-sm bg-transparent w-40 focus:outline-none focus:border-[var(--color-text-3)] focus:ring-1 focus:ring-[var(--color-text-3)]/20 transition-all placeholder:text-[var(--color-text-3)]"
          />
        </div>
      </div>

      <div class="mb-4 flex flex-wrap items-center gap-2">
        <p class="text-xs text-[var(--color-text-3)]">
          Showing <strong class="text-[var(--color-text)] font-semibold">{filtered.length}</strong> of {total} bikes with native {CUR_LABEL[currency]} prices.
        </p>

        {/* Sort chips */}
        <div class="flex items-center gap-1.5 ml-auto">
          <span class="text-[10px] uppercase tracking-wider font-semibold text-[var(--color-text-3)]">Sort:</span>
          {sortKeys.map((k, i) => (
            <button
              key={k.field}
              onClick={() => setSortKeys(prev => {
                const next = [...prev];
                next[i] = { ...next[i], dir: next[i].dir === 'asc' ? 'desc' : 'asc' };
                return next;
              })}
              class="inline-flex items-center gap-1 pl-2 pr-1 py-0.5 rounded-full bg-[var(--color-surface)] text-[11px] text-[var(--color-text-2)] hover:bg-[var(--color-border)] transition-colors"
              title="Click to flip direction"
            >
              <span class="font-medium">{FIELD_LABEL[k.field]}</span>
              <span class="text-[var(--color-accent)]">{k.dir === 'asc' ? '↑' : '↓'}</span>
              <span
                role="button"
                onClick={(e: any) => {
                  e.stopPropagation();
                  setSortKeys(prev => prev.length > 1 ? prev.filter((_, j) => j !== i) : prev);
                }}
                class={`ml-0.5 w-4 h-4 rounded-full inline-flex items-center justify-center text-[10px] ${sortKeys.length > 1 ? 'hover:bg-[var(--color-text)]/10 cursor-pointer' : 'opacity-30 cursor-not-allowed'}`}
                title={sortKeys.length > 1 ? 'Remove sort' : 'At least one sort key required'}
              >×</span>
            </button>
          ))}
          {sortKeys.length < 4 && (
            <select
              value=""
              onChange={e => {
                const f = e.target.value as SortField;
                if (!f) return;
                setSortKeys(prev => prev.find(k => k.field === f) ? prev : [...prev, { field: f, dir: f === 'brand' ? 'asc' : 'desc' }]);
                e.target.value = '';
              }}
              class="px-2 py-0.5 rounded-full border border-dashed border-[var(--color-border)] text-[11px] bg-transparent text-[var(--color-text-3)] hover:border-[var(--color-text-3)] focus:outline-none cursor-pointer"
            >
              <option value="">+ Add sort</option>
              {(['pct', 'cv', 'price', 'frame', 'weight', 'brand'] as SortField[])
                .filter(f => !sortKeys.find(k => k.field === f))
                .map(f => <option key={f} value={f}>{FIELD_LABEL[f]}</option>)}
            </select>
          )}
        </div>
      </div>

      <p class="hidden sm:block mb-3 text-[11px] text-[var(--color-text-3)]/70">
        Tip: <kbd class="px-1 py-0.5 rounded bg-[var(--color-surface)] text-[10px]">Shift</kbd>+click a column to add a secondary sort.
        Bikes within the same band on the primary key (e.g. similar CV) are reordered by the secondary.
      </p>

      {/* Mobile cards */}
      <div class="sm:hidden space-y-3">
        {filtered.map(r => {
          const cv = r.cv[currency];
          const price = r.prices[currency];
          const framePremium = price - cv.total;
          const pct = (cv.total / price) * 100;
          return (
            <a
              key={r.slug}
              href={`/bikes/${r.slug}`}
              class="block bg-[var(--color-bg-card)] border border-[var(--color-border)] rounded-xl p-3 hover:border-[var(--color-text-3)] transition-colors"
            >
              <div class="flex items-start gap-3">
                {r.primary_image && (
                  <div class="w-16 h-16 bg-[var(--color-surface)] rounded-lg overflow-hidden flex items-center justify-center p-1 flex-shrink-0">
                    <img src={r.primary_image} alt={r.brand} class="bike-img max-w-full max-h-full object-contain" loading="lazy" />
                  </div>
                )}
                <div class="flex-1 min-w-0">
                  <p class="text-[10px] font-semibold text-[var(--color-text-3)] uppercase tracking-wider">{r.brand}</p>
                  <p class="font-bold text-sm leading-tight truncate">{r.model}</p>
                  <p class="text-xs text-[var(--color-text-2)] truncate">{r.build}</p>
                </div>
                <div class="text-right flex-shrink-0">
                  <div class="text-base font-bold tabular-nums">{pct.toFixed(0)}%</div>
                  <div class="text-[10px] text-[var(--color-text-3)] uppercase">CV/Price</div>
                </div>
              </div>
              <div class="mt-2 grid grid-cols-4 gap-2 text-xs pt-2 border-t border-[var(--color-border)]">
                <div>
                  <div class="text-[10px] text-[var(--color-text-3)] uppercase tracking-wider">Price</div>
                  <div class="font-semibold tabular-nums">{sym}{price.toLocaleString()}</div>
                </div>
                <div>
                  <div class="text-[10px] text-[var(--color-text-3)] uppercase tracking-wider">CV</div>
                  <div class="font-semibold tabular-nums">{sym}{cv.total.toLocaleString()}</div>
                </div>
                <div>
                  <div class="text-[10px] text-[var(--color-text-3)] uppercase tracking-wider">Frame*</div>
                  <div class="font-semibold tabular-nums">{sym}{framePremium.toLocaleString()}</div>
                </div>
                <div>
                  <div class="text-[10px] text-[var(--color-text-3)] uppercase tracking-wider">Weight</div>
                  <div class="font-semibold tabular-nums">{r.weight_kg ? `${r.weight_kg.toFixed(1)}kg` : '—'}</div>
                </div>
              </div>
            </a>
          );
        })}
      </div>

      {/* Desktop table */}
      <div class="hidden sm:block bg-[var(--color-bg-card)] rounded-2xl border border-[var(--color-border)] overflow-hidden">
        <div class="overflow-x-auto">
          <table class="w-full text-sm min-w-[800px]">
            <thead>
              <tr class="bg-[var(--color-surface)] border-b border-[var(--color-border)]">
                <th class="text-left px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-3)]">
                  <button onClick={(e) => handleSortClick('brand', e)} class="hover:text-[var(--color-text)] flex items-center gap-1.5">Bike {sortIcon('brand')}</button>
                </th>
                <th class="text-right px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-3)]">
                  <button onClick={(e) => handleSortClick('price', e)} class="hover:text-[var(--color-text)] flex items-center gap-1.5 ml-auto">Price {sortIcon('price')}</button>
                </th>
                <th class="text-right px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-3)]">
                  <button onClick={(e) => handleSortClick('cv', e)} class="hover:text-[var(--color-text)] flex items-center gap-1.5 ml-auto">Component Value {sortIcon('cv')}</button>
                </th>
                <th class="text-right px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-3)]">
                  <button onClick={(e) => handleSortClick('frame', e)} class="hover:text-[var(--color-text)] flex items-center gap-1.5 ml-auto" title="Price minus components — frame, motor, battery, assembly">Frame Premium {sortIcon('frame')}</button>
                </th>
                <th class="text-right px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-3)]">
                  <button onClick={(e) => handleSortClick('pct', e)} class="hover:text-[var(--color-text)] flex items-center gap-1.5 ml-auto">CV / Price {sortIcon('pct')}</button>
                </th>
                <th class="text-right px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-3)]">
                  <button onClick={(e) => handleSortClick('weight', e)} class="hover:text-[var(--color-text)] flex items-center gap-1.5 ml-auto">Weight {sortIcon('weight')}</button>
                </th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((r, i) => {
                const cv = r.cv[currency];
                const price = r.prices[currency];
                const framePremium = price - cv.total;
                const pct = (cv.total / price) * 100;
                const pctColor = pct >= 55 ? 'text-emerald-600 dark:text-emerald-400'
                  : pct >= 45 ? 'text-[var(--color-text)]'
                  : pct >= 35 ? 'text-amber-600 dark:text-amber-400'
                  : 'text-red-600 dark:text-red-400';
                return (
                  <tr
                    key={r.slug}
                    class={`${i % 2 === 0 ? 'bg-[var(--color-surface)]/30' : ''} ${i < filtered.length - 1 ? 'border-b border-[var(--color-border)]/50' : ''} hover:bg-[var(--color-surface)] transition-colors`}
                  >
                    <td class="px-4 py-3">
                      <a href={`/bikes/${r.slug}`} class="flex items-center gap-3 hover:text-[var(--color-accent)] transition-colors">
                        {r.primary_image && (
                          <div class="w-10 h-10 bg-[var(--color-surface)] rounded-lg overflow-hidden flex items-center justify-center p-1 flex-shrink-0">
                            <img src={r.primary_image} alt={r.brand} class="bike-img max-w-full max-h-full object-contain" loading="lazy" />
                          </div>
                        )}
                        <div class="min-w-0">
                          <div class="text-[10px] font-semibold text-[var(--color-text-3)] uppercase tracking-wider">{r.brand}</div>
                          <div class="font-semibold leading-tight">{r.model}</div>
                          <div class="text-xs text-[var(--color-text-2)] truncate max-w-[280px]">{r.build}</div>
                        </div>
                      </a>
                    </td>
                    <td class="px-4 py-3 text-right tabular-nums font-medium">{sym}{price.toLocaleString()}</td>
                    <td class="px-4 py-3 text-right tabular-nums">{sym}{cv.total.toLocaleString()}</td>
                    <td class="px-4 py-3 text-right tabular-nums text-[var(--color-text-2)]">{sym}{framePremium.toLocaleString()}</td>
                    <td class={`px-4 py-3 text-right tabular-nums font-bold ${pctColor}`}>{pct.toFixed(0)}%</td>
                    <td class="px-4 py-3 text-right tabular-nums text-[var(--color-text-2)]">
                      {r.weight_kg ? `${r.weight_kg.toFixed(1)} kg` : <span class="text-[var(--color-text-3)]/40">—</span>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {filtered.length === 0 && (
        <div class="text-center py-12 text-[var(--color-text-3)] text-sm">
          No bikes match these filters.
        </div>
      )}

      <p class="mt-6 text-xs text-[var(--color-text-3)] leading-relaxed max-w-2xl">
        <strong class="text-[var(--color-text-2)]">Component Value</strong> sums approximate aftermarket retail prices for fork, shock, drivetrain, brakes, wheelset, and dropper.
        <strong class="text-[var(--color-text-2)] ml-1">Frame Premium</strong> is what you're paying for everything else: frame, motor, battery, headset, cockpit, tyres, saddle, and assembly.
        Higher CV / Price means more parts spec for your money — but doesn't capture frame design, suspension kinematics, motor tune, or warranty.
        <span class="block mt-2">Propain bikes are excluded — their builds are configured at checkout, so the listed components don't represent a fixed spec.</span>
      </p>
    </div>
  );
}
