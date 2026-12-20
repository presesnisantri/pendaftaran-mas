import * as React from "react";
import { ArrowRight, Building2, Clock, Megaphone, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export interface DaerahCountItem {
  daerah: string;
  total_pendaftaran: number;
}

export interface DaerahCabangCountItem {
  daerah: string;
  cabang_id: number;
  total: number;
}

export interface QuotaCabangItem {
  id: number;
  aktif: number;
  batas_daerah?: number;
}

export function computeAsramaQuotaMap(
  cabangList: QuotaCabangItem[],
  perDaerahCabang: DaerahCabangCountItem[]
): { totalQuota: number; pctByDaerah: Map<string, number> } {
  const quotaByCabang = new Map<number, number>();
  let totalQuota = 0;
  for (const c of cabangList) {
    const limit = c.batas_daerah ?? 0;
    if (c.aktif === 1 && limit > 0) {
      quotaByCabang.set(c.id, limit);
      totalQuota += limit;
    }
  }

  const pctByDaerah = new Map<string, number>();
  if (totalQuota === 0) return { totalQuota: 0, pctByDaerah };

  const filledByDaerah = new Map<string, number>();
  for (const row of perDaerahCabang) {
    const limit = quotaByCabang.get(row.cabang_id);
    if (!limit) continue;
    const key = row.daerah.trim().toUpperCase();
    const capped = Math.min(row.total || 0, limit);
    filledByDaerah.set(key, (filledByDaerah.get(key) ?? 0) + capped);
  }

  for (const [key, filled] of filledByDaerah.entries()) {
    const pct = Math.min(100, Math.round((filled / totalQuota) * 100));
    pctByDaerah.set(key, pct);
  }

  return { totalQuota, pctByDaerah };
}

export const ProgressRing = React.memo(function ProgressRing({
  value,
  size = 40,
  strokeWidth = 3.5,
  className,
}: {
  value: number;
  size?: number;
  strokeWidth?: number;
  className?: string;
}) {
  const clamped = Math.max(0, Math.min(100, Math.round(value)));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (clamped / 100) * circumference;

  const strokeColor =
    clamped >= 100
      ? "stroke-emerald-500 dark:stroke-emerald-400"
      : clamped >= 50
        ? "stroke-primary"
        : clamped > 0
          ? "stroke-amber-500 dark:stroke-amber-400"
          : "stroke-muted-foreground/25";

  const textColor =
    clamped >= 100
      ? "text-emerald-600 dark:text-emerald-400"
      : clamped >= 50
        ? "text-foreground"
        : clamped > 0
          ? "text-amber-600 dark:text-amber-400"
          : "text-muted-foreground";

  return (
    <div
      role="img"
      aria-label={`${clamped}% kuota terisi`}
      style={{ width: size, height: size }}
      className={cn(
        "relative inline-flex shrink-0 items-center justify-center",
        className
      )}
    >
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="-rotate-90"
        aria-hidden="true"
      >
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          strokeWidth={strokeWidth}
          className="stroke-muted"
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          className={cn(
            "transition-[stroke-dashoffset] duration-500 ease-out",
            strokeColor
          )}
        />
      </svg>
      <span
        className={cn(
          "absolute text-[9.5px] font-bold leading-none tracking-tighter tabular-nums",
          textColor
        )}
      >
        {clamped}%
      </span>
    </div>
  );
});

function formatAsramaLabel(code: string): string {
  const trimmed = code.trim();
  return /^asrama\b/i.test(trimmed) ? trimmed : `Asrama ${trimmed}`;
}

export function AnnouncementWidget({
  enabled,
  text,
  className,
}: {
  enabled: boolean;
  text: string;
  className?: string;
}) {
  const trimmed = text.trim();
  if (!enabled || !trimmed) return null;

  return (
    <div
      role="status"
      className={cn(
        "flex items-start gap-3 rounded-xl border border-amber-500/30 bg-amber-500/5 p-4 text-card-foreground shadow-xs dark:border-amber-400/25 dark:bg-amber-400/5",
        className
      )}
    >
      <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-amber-500/15 text-amber-700 dark:text-amber-400">
        <Megaphone className="size-4" aria-hidden="true" />
      </div>
      <div className="min-w-0 flex-1 space-y-1">
        <p className="text-xs font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-400">
          Pengumuman Panitia
        </p>
        <p className="whitespace-pre-line text-sm leading-relaxed text-foreground">
          {trimmed}
        </p>
      </div>
    </div>
  );
}

interface RemainingTime {
  expired: boolean;
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
}

function computeRemaining(targetMs: number): RemainingTime {
  const diff = targetMs - Date.now();
  if (diff <= 0) {
    return { expired: true, days: 0, hours: 0, minutes: 0, seconds: 0 };
  }
  const totalSec = Math.floor(diff / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;
  return { expired: false, days, hours, minutes, seconds };
}

export function CountdownWidget({
  enabled,
  target,
  label = "Batas Penutupan Pendaftaran",
  compact = false,
  className,
}: {
  enabled: boolean;
  target: string;
  label?: string;
  compact?: boolean;
  className?: string;
}) {
  const targetMs = React.useMemo(() => {
    if (!target) return NaN;
    return Date.parse(target);
  }, [target]);

  const [remaining, setRemaining] = React.useState<RemainingTime | null>(() =>
    Number.isNaN(targetMs) ? null : computeRemaining(targetMs)
  );

  React.useEffect(() => {
    if (!enabled || Number.isNaN(targetMs)) {
      setRemaining(null);
      return;
    }
    setRemaining(computeRemaining(targetMs));
    const timer = window.setInterval(() => {
      setRemaining(computeRemaining(targetMs));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [enabled, targetMs]);

  if (!enabled || Number.isNaN(targetMs) || !remaining) return null;

  const formattedDate = new Intl.DateTimeFormat("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(targetMs));

  const isUrgent = !remaining.expired && remaining.days === 0;

  const units = [
    { label: "Hari", value: remaining.days },
    { label: "Jam", value: remaining.hours },
    { label: "Menit", value: remaining.minutes },
    { label: "Detik", value: remaining.seconds },
  ];

  const cardTheme = remaining.expired
    ? "border-destructive/25 bg-gradient-to-br from-destructive/[0.06] via-card to-card"
    : isUrgent
      ? "border-amber-500/30 bg-gradient-to-br from-amber-500/[0.09] via-card to-rose-500/[0.05] dark:border-amber-400/25 dark:from-amber-500/[0.12] dark:via-card dark:to-rose-500/[0.08]"
      : "border-emerald-500/20 bg-gradient-to-br from-emerald-500/[0.07] via-card to-sky-500/[0.05] dark:border-emerald-400/20 dark:from-emerald-500/[0.1] dark:via-card dark:to-sky-500/[0.07]";

  const badgeTheme = remaining.expired
    ? "bg-destructive/10 text-destructive border-destructive/20"
    : isUrgent
      ? "bg-amber-500/15 text-amber-700 border-amber-500/25 dark:text-amber-300 dark:border-amber-400/30"
      : "bg-emerald-500/15 text-emerald-700 border-emerald-500/25 dark:text-emerald-300 dark:border-emerald-400/30";

  const dotColor = remaining.expired
    ? "bg-destructive"
    : isUrgent
      ? "bg-amber-500 dark:bg-amber-400"
      : "bg-emerald-500 dark:bg-emerald-400";

  const statusText = remaining.expired
    ? "Telah Berakhir"
    : isUrgent
      ? "Segera Ditutup"
      : "Sedang Berjalan";

  const glowColor = remaining.expired
    ? "from-destructive/10"
    : isUrgent
      ? "from-amber-400/15 dark:from-amber-400/10"
      : "from-emerald-400/15 dark:from-emerald-400/10";

  const colonColor = isUrgent
    ? "text-amber-600/70 dark:text-amber-400/70"
    : "text-emerald-600/60 dark:text-emerald-400/60";

  return (
    <div
      className={cn(
        "countdown-card-in relative overflow-hidden rounded-2xl border p-5 text-card-foreground shadow-sm",
        cardTheme,
        className
      )}
    >
      <div
        aria-hidden="true"
        className={cn(
          "pointer-events-none absolute -right-12 -top-12 size-40 rounded-full bg-radial to-transparent",
          glowColor
        )}
      />

      <div
        className={cn(
          "relative flex flex-col gap-4",
          !compact && "lg:flex-row lg:items-center lg:justify-between"
        )}
      >
        <div className="min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold",
                badgeTheme
              )}
            >
              <span className="relative flex size-2">
                {!remaining.expired && (
                  <span
                    className={cn(
                      "absolute inline-flex size-full animate-ping rounded-full opacity-70",
                      dotColor
                    )}
                  />
                )}
                <span
                  className={cn(
                    "relative inline-flex size-2 rounded-full",
                    dotColor
                  )}
                />
              </span>
              {statusText}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <Clock
              className={cn(
                "size-4 shrink-0",
                remaining.expired
                  ? "text-destructive"
                  : isUrgent
                    ? "text-amber-600 dark:text-amber-400"
                    : "text-emerald-600 dark:text-emerald-400"
              )}
              aria-hidden="true"
            />
            <p className="text-sm font-semibold tracking-tight text-foreground">
              {label}
            </p>
          </div>
          <p className="text-xs text-muted-foreground">{formattedDate}</p>
        </div>

        {remaining.expired ? (
          <p className="rounded-xl border border-destructive/25 bg-destructive/10 px-4 py-2.5 text-sm font-medium text-destructive">
            Waktu pendaftaran telah berakhir.
          </p>
        ) : (
          <div
            aria-label="Hitung mundur penutupan pendaftaran"
            className={cn(
              "flex w-full items-center justify-between gap-1.5",
              !compact && "sm:w-auto sm:justify-start sm:gap-2 lg:shrink-0"
            )}
          >
            {units.map((u, idx) => (
              <React.Fragment key={u.label}>
                <div
                  style={{ animationDelay: `${60 + idx * 55}ms` }}
                  className={cn(
                    "countdown-tile-in flex min-w-0 flex-1 flex-col items-center justify-center rounded-xl border bg-background/85 px-2 py-2.5 shadow-xs backdrop-blur-xs dark:bg-background/60",
                    !compact && "sm:w-[74px] sm:flex-none sm:px-3 sm:py-3",
                    isUrgent
                      ? "border-amber-500/25 dark:border-amber-400/20"
                      : "border-border/80 dark:border-white/10"
                  )}
                >
                  <div className="overflow-hidden">
                    <span
                      key={u.value}
                      className={cn(
                        "countdown-digit-tick block text-xl font-bold leading-none tracking-tight tabular-nums sm:text-[26px]",
                        isUrgent && u.label === "Detik"
                          ? "text-amber-600 dark:text-amber-400"
                          : "text-foreground"
                      )}
                    >
                      {String(u.value).padStart(2, "0")}
                    </span>
                  </div>
                  <p className="mt-1.5 text-[10px] font-medium uppercase tracking-wider text-muted-foreground sm:text-[11px]">
                    {u.label}
                  </p>
                </div>
                {idx < units.length - 1 && (
                  <span
                    aria-hidden="true"
                    className={cn(
                      "countdown-colon-pulse shrink-0 select-none pb-4 text-lg font-bold leading-none",
                      colonColor
                    )}
                  >
                    :
                  </span>
                )}
              </React.Fragment>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export function AsramaCountWidget({
  daerahList,
  counts,
  cabangList = [],
  perDaerahCabang = [],
  onSelectDaerah,
  className,
}: {
  daerahList: string[];
  counts: DaerahCountItem[];
  cabangList?: QuotaCabangItem[];
  perDaerahCabang?: DaerahCabangCountItem[];
  onSelectDaerah?: (daerah: string) => void;
  className?: string;
}) {
  const countMap = React.useMemo(() => {
    const map = new Map<string, number>();
    for (const row of counts) {
      const key = row.daerah.trim().toUpperCase();
      map.set(key, (map.get(key) ?? 0) + (row.total_pendaftaran || 0));
    }
    return map;
  }, [counts]);

  const { totalQuota, pctByDaerah } = React.useMemo(
    () => computeAsramaQuotaMap(cabangList, perDaerahCabang),
    [cabangList, perDaerahCabang]
  );

  const items = React.useMemo(() => {
    const seen = new Set<string>();
    const list: Array<{ code: string; total: number }> = [];
    for (const d of daerahList) {
      const key = d.trim().toUpperCase();
      if (!key || seen.has(key)) continue;
      seen.add(key);
      list.push({ code: d.trim().toUpperCase(), total: countMap.get(key) ?? 0 });
    }
    // Include any historical daerah not currently in daerahList
    for (const [key, total] of countMap.entries()) {
      if (!seen.has(key)) {
        list.push({ code: key, total });
      }
    }
    return list;
  }, [daerahList, countMap]);

  const maxTotal = React.useMemo(
    () => Math.max(1, ...items.map((i) => i.total)),
    [items]
  );

  return (
    <div
      className={cn(
        "rounded-xl border bg-card p-5 text-card-foreground shadow-xs",
        className
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Building2 className="size-4 text-muted-foreground" aria-hidden="true" />
          <h2 className="text-sm font-semibold">Jumlah Pendaftar per Asrama</h2>
        </div>
        {onSelectDaerah && (
          <p className="text-xs text-muted-foreground">
            Klik asrama untuk langsung melihat pesertanya
          </p>
        )}
      </div>

      {items.length === 0 ? (
        <p className="mt-4 text-sm text-muted-foreground">
          Belum ada daftar asrama.
        </p>
      ) : (
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {items.map((item) => {
            const pct = Math.round((item.total / maxTotal) * 100);
            const quotaPct =
              totalQuota > 0 ? (pctByDaerah.get(item.code) ?? 0) : 0;
            const inner = (
              <>
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-sm font-semibold">
                    {formatAsramaLabel(item.code)}
                  </span>
                  {onSelectDaerah && (
                    <ArrowRight
                      className="size-3.5 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-foreground"
                      aria-hidden="true"
                    />
                  )}
                </div>
                <div className="mt-2 flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-baseline gap-1.5">
                    <span className="text-2xl font-bold leading-none tabular-nums">
                      {item.total}
                    </span>
                    <span className="truncate text-xs text-muted-foreground">
                      pendaftaran
                    </span>
                  </div>
                  <ProgressRing value={quotaPct} size={40} className="-my-2" />
                </div>
                <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-muted">
                  <div
                    className={cn(
                      "h-full rounded-full transition-all duration-300",
                      totalQuota > 0 && quotaPct >= 100
                        ? "bg-emerald-500 dark:bg-emerald-400"
                        : "bg-primary"
                    )}
                    style={{
                      width:
                        totalQuota > 0
                          ? `${quotaPct}%`
                          : `${item.total > 0 ? Math.max(pct, 6) : 0}%`,
                    }}
                  />
                </div>
              </>
            );

            if (onSelectDaerah) {
              return (
                <button
                  key={item.code}
                  type="button"
                  onClick={() => onSelectDaerah(item.code)}
                  className="group rounded-lg border bg-background p-3.5 text-left transition-colors hover:border-foreground/30 hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {inner}
                </button>
              );
            }

            return (
              <div key={item.code} className="rounded-lg border bg-background p-3.5">
                {inner}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export const AnnouncementTextarea = React.memo(function AnnouncementTextarea({
  id,
  value,
  onChange,
  onDraftChange,
  placeholder = "Contoh: Batas akhir upload naskah hari Jumat pukul 22.00 WIB.",
  maxLength = 400,
  rows = 3,
  className,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  onDraftChange?: (value: string) => void;
  placeholder?: string;
  maxLength?: number;
  rows?: number;
  className?: string;
}) {
  const [draft, setDraft] = React.useState(value);
  const lastCommittedRef = React.useRef(value);
  const onChangeRef = React.useRef(onChange);
  onChangeRef.current = onChange;

  React.useEffect(() => {
    if (value !== lastCommittedRef.current) {
      lastCommittedRef.current = value;
      setDraft(value);
    }
  }, [value]);

  const handleChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const next = e.target.value;
    setDraft(next);
    onDraftChange?.(next);
  };

  const handleBlur = (e: React.FocusEvent<HTMLTextAreaElement>) => {
    const next = e.target.value;
    if (next !== lastCommittedRef.current) {
      lastCommittedRef.current = next;
      onChangeRef.current(next);
    }
  };

  return (
    <textarea
      id={id}
      rows={rows}
      maxLength={maxLength}
      placeholder={placeholder}
      value={draft}
      onChange={handleChange}
      onBlur={handleBlur}
      className={cn(
        "mt-1.5 w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-xs outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50",
        className
      )}
    />
  );
});

export const DraftInput = React.memo(function DraftInput({
  value,
  onCommit,
  onDraftChange,
  transform,
  onBlur,
  ...rest
}: Omit<React.ComponentProps<typeof Input>, "value" | "onChange"> & {
  value: string;
  onCommit: (value: string) => void;
  onDraftChange?: (value: string) => void;
  transform?: (value: string) => string;
}) {
  const [draft, setDraft] = React.useState(value);
  const lastCommittedRef = React.useRef(value);
  const onCommitRef = React.useRef(onCommit);
  onCommitRef.current = onCommit;
  const onDraftChangeRef = React.useRef(onDraftChange);
  onDraftChangeRef.current = onDraftChange;
  const transformRef = React.useRef(transform);
  transformRef.current = transform;

  React.useEffect(() => {
    if (value !== lastCommittedRef.current) {
      lastCommittedRef.current = value;
      setDraft(value);
    }
  }, [value]);

  return (
    <Input
      {...rest}
      value={draft}
      onChange={(e) => {
        const raw = e.target.value;
        const next = transformRef.current ? transformRef.current(raw) : raw;
        setDraft(next);
        onDraftChangeRef.current?.(next);
      }}
      onBlur={(e) => {
        const next = transformRef.current
          ? transformRef.current(e.target.value)
          : e.target.value;
        if (next !== lastCommittedRef.current) {
          lastCommittedRef.current = next;
          onCommitRef.current(next);
        }
        onBlur?.(e);
      }}
    />
  );
});

export const DraftTextarea = React.memo(function DraftTextarea({
  value,
  onCommit,
  onDraftChange,
  onBlur,
  className,
  ...rest
}: Omit<React.TextareaHTMLAttributes<HTMLTextAreaElement>, "value" | "onChange"> & {
  value: string;
  onCommit: (value: string) => void;
  onDraftChange?: (value: string) => void;
}) {
  const [draft, setDraft] = React.useState(value);
  const lastCommittedRef = React.useRef(value);
  const onCommitRef = React.useRef(onCommit);
  onCommitRef.current = onCommit;
  const onDraftChangeRef = React.useRef(onDraftChange);
  onDraftChangeRef.current = onDraftChange;

  React.useEffect(() => {
    if (value !== lastCommittedRef.current) {
      lastCommittedRef.current = value;
      setDraft(value);
    }
  }, [value]);

  return (
    <textarea
      {...rest}
      value={draft}
      onChange={(e) => {
        const next = e.target.value;
        setDraft(next);
        onDraftChangeRef.current?.(next);
      }}
      onBlur={(e) => {
        const next = e.target.value;
        if (next !== lastCommittedRef.current) {
          lastCommittedRef.current = next;
          onCommitRef.current(next);
        }
        onBlur?.(e);
      }}
      className={cn(
        "mt-1.5 w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-xs outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50",
        className
      )}
    />
  );
});

export const AddDaerahRow = React.memo(function AddDaerahRow({
  disabled,
  placeholder = "Tambah asrama baru (misal: H)",
  inputClassName,
  buttonClassName,
  buttonSize = "sm",
  iconClassName = "mr-1 size-3.5",
  onAdd,
}: {
  disabled?: boolean;
  placeholder?: string;
  inputClassName?: string;
  buttonClassName?: string;
  buttonSize?: "default" | "sm";
  iconClassName?: string;
  onAdd: (code: string) => boolean;
}) {
  const [draft, setDraft] = React.useState("");

  const submit = () => {
    const code = draft.trim().replace(/\s+/g, " ").toUpperCase();
    if (!code) return;
    if (onAdd(code)) {
      setDraft("");
    }
  };

  return (
    <>
      <Input
        type="text"
        maxLength={20}
        value={draft}
        placeholder={placeholder}
        aria-label="Tambah asrama baru"
        onChange={(e) => setDraft(e.target.value.toUpperCase())}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            submit();
          }
        }}
        className={inputClassName}
      />
      <Button
        type="button"
        variant="outline"
        size={buttonSize}
        disabled={disabled || !draft.trim()}
        className={buttonClassName}
        onClick={submit}
      >
        <Plus className={iconClassName} />
        Tambah
      </Button>
    </>
  );
});
