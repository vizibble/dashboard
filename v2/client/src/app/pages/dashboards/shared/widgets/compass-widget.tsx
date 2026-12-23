import { formatValue } from '@/app/pages/dashboards/shared/lib/format';
import type { WidgetViewProps } from '@/app/pages/dashboards/shared/widgets/types';
import { formatRelative } from '@/app/shared/utils/time/format-date';

const SIZE = 120;

const CENTER = SIZE / 2;

const RADIUS = 54;

const CARDINALS = ['N', 'E', 'S', 'W'] as const;

const POINTS = [
  'N',
  'NNE',
  'NE',
  'ENE',
  'E',
  'ESE',
  'SE',
  'SSE',
  'S',
  'SSW',
  'SW',
  'WSW',
  'W',
  'WNW',
  'NW',
  'NNW',
] as const;

/** Any angle folded into 0–360°. */
function normalise(degrees: number) {
  return ((degrees % 360) + 360) % 360;
}

/** The nearest of the 16 compass points, e.g. 250° → WSW. */
function compassPoint(degrees: number) {
  return POINTS[Math.round(normalise(degrees) / 22.5) % POINTS.length] ?? 'N';
}

function polar(degrees: number, radius: number) {
  const radians = ((degrees - 90) * Math.PI) / 180;

  return { x: CENTER + radius * Math.cos(radians), y: CENTER + radius * Math.sin(radians) };
}

/** A heading in degrees on a compass rose, such as wind direction or a vessel's bearing. */
export function CompassWidget({ presentation, result }: WidgetViewProps) {
  const item = result.values[0];

  const value = typeof item?.value === 'number' ? normalise(item.value) : null;

  const color = presentation.color ?? 'var(--chart-1)';

  const label = value === null ? '—' : `${Math.round(value)}° ${compassPoint(value)}`;

  return (
    <div className="@container flex h-full items-center justify-center gap-4">
      <svg
        viewBox={`0 0 ${SIZE} ${SIZE}`}
        className="aspect-square h-full max-h-full max-w-[60%] shrink-0"
        role="img"
        aria-label={`${presentation.title}: ${label}`}
      >
        <circle
          cx={CENTER}
          cy={CENTER}
          r={RADIUS}
          className="fill-muted/40 stroke-border"
          strokeWidth={1.5}
        />
        {Array.from({ length: 72 }, (_, index) => {
          const degrees = index * 5;

          const major = degrees % 30 === 0;

          const outer = polar(degrees, RADIUS - 2);

          const inner = polar(degrees, RADIUS - (major ? 8 : 5));

          return (
            <line
              key={degrees}
              x1={outer.x}
              y1={outer.y}
              x2={inner.x}
              y2={inner.y}
              className={major ? 'stroke-muted-foreground' : 'stroke-muted-foreground/40'}
              strokeWidth={major ? 1.25 : 0.75}
            />
          );
        })}
        {CARDINALS.map((cardinal, index) => {
          const at = polar(index * 90, RADIUS - 16);

          return (
            <text
              key={cardinal}
              x={at.x}
              y={at.y}
              textAnchor="middle"
              dominantBaseline="central"
              className={
                cardinal === 'N' ? 'fill-foreground font-semibold' : 'fill-muted-foreground font-medium'
              }
              style={{ fontSize: 10 }}
            >
              {cardinal}
            </text>
          );
        })}
        {value !== null && (
          <g
            style={{ transform: `rotate(${value}deg)`, transformBox: 'view-box', transformOrigin: 'center' }}
            className="transition-transform duration-700 ease-out motion-reduce:transition-none"
          >
            <path
              d={`M${CENTER} ${CENTER - 34} L${CENTER + 6} ${CENTER} L${CENTER - 6} ${CENTER} Z`}
              fill={color}
            />
            <path
              d={`M${CENTER} ${CENTER + 34} L${CENTER + 6} ${CENTER} L${CENTER - 6} ${CENTER} Z`}
              className="fill-muted-foreground/35"
            />
          </g>
        )}
        <circle cx={CENTER} cy={CENTER} r={3.5} className="fill-card stroke-foreground" strokeWidth={1.5} />
      </svg>
      <div className="hidden min-w-0 @[16rem]:block">
        <p className="text-2xl leading-none font-semibold tabular-nums">
          {value === null ? '—' : `${Math.round(value)}°`}
        </p>
        <p className="text-muted-foreground mt-1 text-sm font-medium">
          {value === null ? formatValue(null, result.metric, presentation) : compassPoint(value)}
        </p>
        {item?.t && <p className="text-muted-foreground mt-2 text-xs">Updated {formatRelative(item.t)}</p>}
      </div>
    </div>
  );
}
