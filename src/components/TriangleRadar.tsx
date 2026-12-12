import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Maximize2,
  Minimize2,
  X,
} from 'lucide-react';
import type {
  CityNode,
  ConsistencyPosture,
  TelemetryPoint,
  TelemetrySnapshot,
} from '../types/game';

export interface TriangleRadarProps {
  telemetry: TelemetrySnapshot;
  compact?: boolean;
  onClose?: () => void;
  onToggleCompact?: () => void;
  nodes?: CityNode[];
  className?: string;
}

type Grade = TelemetrySnapshot['overallGrade'];

interface GradeStyle {
  stroke: string;
  polygonStroke: string;
  polygonFill: string;
}

const GRADE_STYLES: Record<Grade, GradeStyle> = {
  S: {
    stroke: '#D8FF00',
    polygonStroke: '#D8FF00',
    polygonFill: '#D8FF00',
  },
  A: {
    stroke: '#D8FF00',
    polygonStroke: '#D8FF00',
    polygonFill: '#D8FF00',
  },
  B: {
    stroke: '#00E5FF',
    polygonStroke: '#00E5FF',
    polygonFill: '#00E5FF',
  },
  C: {
    stroke: '#FFD000',
    polygonStroke: '#FFD000',
    polygonFill: '#FFD000',
  },
  D: {
    stroke: '#FF7A00',
    polygonStroke: '#FF2E4C',
    polygonFill: '#FF2E4C',
  },
  F: {
    stroke: '#FF2E4C',
    polygonStroke: '#FF2E4C',
    polygonFill: '#FF2E4C',
  },
};

function clampScore(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, value));
}

function scoreColorClass(score: number): string {
  if (score >= 85) return 'text-[#D8FF00]';
  if (score >= 70) return 'text-[#00E5FF]';
  if (score >= 50) return 'text-[#FFD000]';
  return 'text-[#FF2E4C]';
}

function scoreStrokeHex(score: number): string {
  if (score >= 85) return '#D8FF00';
  if (score >= 70) return '#00E5FF';
  if (score >= 50) return '#FFD000';
  return '#FF2E4C';
}

function parseConsistencyBadge(posture: ConsistencyPosture): {
  short: string;
  detail: string;
  accentClass: string;
} {
  switch (posture) {
    case 'CP (Strong ACID)':
      return {
        short: 'STRICT',
        detail: 'ZERO-LOSS',
        accentClass: 'text-[#00E5FF]',
      };
    case 'AP (Eventual)':
      return {
        short: 'FAST',
        detail: 'SPEED-FIRST',
        accentClass: 'text-[#22E584]',
      };
    case 'Hybrid (ACID + Edge)':
      return {
        short: 'BALANCED',
        detail: 'SAFE + FAST',
        accentClass: 'text-[#D8FF00]',
      };
    case 'Degraded':
    default:
      return {
        short: 'STRUGGLING',
        detail: 'ISSUES',
        accentClass: 'text-[#FF2E4C]',
      };
  }
}

function formatCompactQps(qps: number): string {
  if (!Number.isFinite(qps)) return '0';
  if (qps >= 100_000) return `${(qps / 1000).toFixed(0)}k`;
  if (qps >= 1_000) return `${(qps / 1000).toFixed(1)}k`;
  return `${Math.round(qps)}`;
}

function formatElapsed(sec: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(sec) ? sec : 0));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function polarToCartesian(
  cx: number,
  cy: number,
  radius: number,
  angleDeg: number
): { x: number; y: number } {
  const rad = (angleDeg * Math.PI) / 180;
  return {
    x: cx + radius * Math.cos(rad),
    y: cy + radius * Math.sin(rad),
  };
}

function pointsToString(pts: Array<{ x: number; y: number }>): string {
  return pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
}

interface SparklineProps {
  history: TelemetryPoint[];
  currentQps: number;
  currentP99Ms: number;
}

const LiveTelemetrySparkline: React.FC<SparklineProps> = ({
  history,
  currentQps,
  currentP99Ms,
}) => {
  const width = 340;
  const height = 72;
  const padX = 6;
  const padTop = 8;
  const padBottom = 8;
  const plotW = width - padX * 2;
  const plotH = height - padTop - padBottom;

  const recent = useMemo(() => {
    return history.length > 60 ? history.slice(-60) : history;
  }, [history]);

  const {
    qpsPolyline,
    qpsArea,
    p99Polyline,
    lastQpsPt,
    lastP99Pt,
    maxQps,
    maxP99,
    windowSpanSec,
  } = useMemo(() => {
    if (recent.length < 2) {
      return {
        qpsPolyline: '',
        qpsArea: '',
        p99Polyline: '',
        lastQpsPt: null as { x: number; y: number } | null,
        lastP99Pt: null as { x: number; y: number } | null,
        maxQps: Math.max(10, currentQps),
        maxP99: Math.max(50, currentP99Ms),
        windowSpanSec: 0,
      };
    }

    const peakQps = Math.max(
      10,
      ...recent.map((pt) => (Number.isFinite(pt.qps) ? pt.qps : 0))
    );
    const peakP99 = Math.max(
      50,
      ...recent.map((pt) => (Number.isFinite(pt.p99Ms) ? pt.p99Ms : 0))
    );

    const qpsPts: Array<{ x: number; y: number }> = [];
    const p99Pts: Array<{ x: number; y: number }> = [];

    const denom = recent.length - 1;
    for (let i = 0; i < recent.length; i++) {
      const pt = recent[i];
      const x = padX + (i / denom) * plotW;
      const qVal = Number.isFinite(pt.qps) ? Math.max(0, pt.qps) : 0;
      const pVal = Number.isFinite(pt.p99Ms) ? Math.max(0, pt.p99Ms) : 0;

      const yQps = padTop + plotH - (qVal / peakQps) * plotH;
      const yP99 = padTop + plotH - (pVal / peakP99) * plotH;

      qpsPts.push({ x, y: yQps });
      p99Pts.push({ x, y: yP99 });
    }

    const baselineY = padTop + plotH;
    const areaPts = [
      { x: qpsPts[0].x, y: baselineY },
      ...qpsPts,
      { x: qpsPts[qpsPts.length - 1].x, y: baselineY },
    ];

    const span = Math.max(
      1,
      Math.round(recent[recent.length - 1].timeSec - recent[0].timeSec)
    );

    return {
      qpsPolyline: pointsToString(qpsPts),
      qpsArea: pointsToString(areaPts),
      p99Polyline: pointsToString(p99Pts),
      lastQpsPt: qpsPts[qpsPts.length - 1],
      lastP99Pt: p99Pts[p99Pts.length - 1],
      maxQps: peakQps,
      maxP99: peakP99,
      windowSpanSec: span,
    };
  }, [recent, currentQps, currentP99Ms, plotW, plotH]);

  return (
    <div className="rounded-[2px] bg-[#090A0D] border border-[#282D3A] p-3">
      <div className="flex items-center justify-between gap-2 mb-2">
        <span className="font-mono-tech text-[9.5px] font-medium uppercase tracking-[0.14em] text-[#5E6678]">
          LIVE HISTORY
        </span>

        <div className="flex items-center gap-2.5 font-mono-tech tabular-nums text-[10px]">
          <span className="inline-flex items-center gap-1.5 text-[#F4F6F9]">
            <span className="w-2.5 h-[2px] bg-[#00E5FF]" aria-hidden="true" />
            <span className="text-[#00E5FF] font-semibold">Traffic</span>
            <span>{formatCompactQps(currentQps)} req/s</span>
          </span>
          <span className="inline-flex items-center gap-1.5 text-[#F4F6F9]">
            <span className="w-2.5 h-[2px] bg-[#D8FF00]" aria-hidden="true" />
            <span className="text-[#D8FF00] font-semibold">Speed</span>
            <span>{Math.round(currentP99Ms)}ms</span>
          </span>
        </div>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-[72px] overflow-visible block"
        role="img"
        aria-label="Live traffic and response speed history chart"
      >
        {/* Subtle vertical oscilloscope time divisions */}
        {[0.25, 0.5, 0.75].map((ratio) => {
          const x = padX + plotW * ratio;
          return (
            <line
              key={ratio}
              x1={x}
              y1={padTop}
              x2={x}
              y2={padTop + plotH}
              stroke="#1A1E28"
              strokeWidth="1"
            />
          );
        })}

        {/* Crisp flat horizontal reference rails */}
        <line
          x1={padX}
          y1={padTop}
          x2={width - padX}
          y2={padTop}
          stroke="#282D3A"
          strokeDasharray="2 4"
          strokeWidth="1"
        />
        <line
          x1={padX}
          y1={padTop + plotH * 0.5}
          x2={width - padX}
          y2={padTop + plotH * 0.5}
          stroke="#282D3A"
          strokeDasharray="2 4"
          strokeWidth="1"
        />
        <line
          x1={padX}
          y1={padTop + plotH}
          x2={width - padX}
          y2={padTop + plotH}
          stroke="#282D3A"
          strokeWidth="1"
        />

        {recent.length >= 2 ? (
          <>
            {/* Crisp #00E5FF QPS trace + subtle flat area */}
            <polygon points={qpsArea} fill="#00E5FF" fillOpacity="0.09" />
            <polyline
              points={qpsPolyline}
              fill="none"
              stroke="#00E5FF"
              strokeWidth="1.75"
              strokeLinecap="square"
              strokeLinejoin="miter"
            />

            {/* Crisp #D8FF00 Acid Volt P99 trace */}
            <polyline
              points={p99Polyline}
              fill="none"
              stroke="#D8FF00"
              strokeWidth="1.75"
              strokeLinecap="square"
              strokeLinejoin="miter"
            />

            {/* Solid trailing oscilloscope cursors */}
            {lastQpsPt && (
              <rect
                x={lastQpsPt.x - 2.25}
                y={lastQpsPt.y - 2.25}
                width="4.5"
                height="4.5"
                fill="#00E5FF"
                stroke="#090A0D"
                strokeWidth="1"
              />
            )}
            {lastP99Pt && (
              <rect
                x={lastP99Pt.x - 2.25}
                y={lastP99Pt.y - 2.25}
                width="4.5"
                height="4.5"
                fill="#D8FF00"
                stroke="#090A0D"
                strokeWidth="1"
              />
            )}
          </>
        ) : (
          <text
            x={width / 2}
            y={height / 2 + 3}
            textAnchor="middle"
            fill="#5E6678"
            fontSize="9.5"
            letterSpacing="1.2"
            fontFamily="JetBrains Mono, ui-monospace, monospace"
          >
            WAITING FOR TRAFFIC...
          </text>
        )}
      </svg>

      <div className="flex items-center justify-between mt-2 pt-1.5 border-t border-[#1D212C] font-mono-tech tabular-nums text-[9.5px] text-[#5E6678]">
        <span>
          {windowSpanSec > 0 ? `-${windowSpanSec}s` : '0s'} · PEAK{' '}
          <span className="text-[#00E5FF] font-semibold">
            {formatCompactQps(maxQps)} req/s
          </span>
        </span>
        <span>
          PEAK{' '}
          <span className="text-[#D8FF00] font-semibold">
            {Math.round(maxP99)}ms
          </span>{' '}
          · NOW
        </span>
      </div>
    </div>
  );
};

interface HairlineMetricItem {
  label: string;
  value: string;
  valueClass: string;
}

export const TriangleRadar: React.FC<TriangleRadarProps> = ({
  telemetry,
  compact,
  onClose,
  onToggleCompact,
  nodes,
  className = '',
}) => {
  const [internalCompact, setInternalCompact] = useState<boolean>(
    compact ?? false
  );

  useEffect(() => {
    if (compact !== undefined) {
      setInternalCompact(compact);
    }
  }, [compact]);

  const isCompact = internalCompact;

  const handleToggleMode = () => {
    if (onToggleCompact) {
      onToggleCompact();
    }
    setInternalCompact((prev) => !prev);
  };

  const rel = clampScore(telemetry.reliabilityScore);
  const avl = clampScore(telemetry.availabilityScore);
  const scl = clampScore(telemetry.scalabilityScore);
  const maint = clampScore(telemetry.maintainabilityScore);

  const gradeStyle = GRADE_STYLES[telemetry.overallGrade];
  const consistency = parseConsistencyBadge(telemetry.consistencyPosture);
  const spofCount = telemetry.spofNodes.length;

  // Resolve SPOF node labels when optional nodes list is supplied
  const spofLabels = useMemo(() => {
    if (!nodes || nodes.length === 0) return telemetry.spofNodes;
    const nodeMap = new Map<string, CityNode>();
    for (const node of nodes) {
      nodeMap.set(node.id, node);
    }
    return telemetry.spofNodes.map((id) => {
      const found = nodeMap.get(id);
      if (!found) return id;
      return found.label || found.kind.replace(/_/g, ' ');
    });
  }, [nodes, telemetry.spofNodes]);

  // Equilateral DDIA Triangle geometry
  const cx = 160;
  const cy = 136;
  const radius = 80;

  // Angles: Reliability = top (-90°), Availability = bottom-right (30°), Scalability = bottom-left (150°)
  const outerVertices = useMemo(
    () => ({
      rel: polarToCartesian(cx, cy, radius, -90),
      avl: polarToCartesian(cx, cy, radius, 30),
      scl: polarToCartesian(cx, cy, radius, 150),
    }),
    []
  );

  const guideRings = useMemo(() => {
    return [0.25, 0.5, 0.75, 1].map((scale) => {
      const r = radius * scale;
      return {
        scale,
        points: pointsToString([
          polarToCartesian(cx, cy, r, -90),
          polarToCartesian(cx, cy, r, 30),
          polarToCartesian(cx, cy, r, 150),
        ]),
      };
    });
  }, []);

  const plotted = useMemo(() => {
    const rNorm = Math.max(0.1, rel / 100);
    const aNorm = Math.max(0.1, avl / 100);
    const sNorm = Math.max(0.1, scl / 100);

    const pRel = polarToCartesian(cx, cy, radius * rNorm, -90);
    const pAvl = polarToCartesian(cx, cy, radius * aNorm, 30);
    const pScl = polarToCartesian(cx, cy, radius * sNorm, 150);

    return {
      pRel,
      pAvl,
      pScl,
      polygonPoints: pointsToString([pRel, pAvl, pScl]),
    };
  }, [rel, avl, scl]);

  const metrics: HairlineMetricItem[] = [
    {
      label: 'ERROR RATE',
      value: `${telemetry.errorRatePct.toFixed(2)}%`,
      valueClass:
        telemetry.errorRatePct <= 0.5
          ? 'text-[#F4F6F9]'
          : telemetry.errorRatePct <= 3
            ? 'text-[#FFD000]'
            : 'text-[#FF2E4C]',
    },
    {
      label: 'DATA SAFETY',
      value: `${telemetry.durabilityPct.toFixed(2)}%`,
      valueClass:
        telemetry.durabilityPct >= 99
          ? 'text-[#F4F6F9]'
          : telemetry.durabilityPct >= 95
            ? 'text-[#FFD000]'
            : 'text-[#FF2E4C]',
    },
    {
      label: 'UPTIME RATING',
      value: telemetry.availabilityNines,
      valueClass:
        telemetry.availabilityPct >= 99.9
          ? 'text-[#22E584]'
          : telemetry.availabilityPct >= 99
            ? 'text-[#F4F6F9]'
            : telemetry.availabilityPct >= 95
              ? 'text-[#FFD000]'
              : 'text-[#FF2E4C]',
    },
    {
      label: 'AVG / SLOWEST',
      value: `${Math.round(telemetry.p50LatencyMs)}/${Math.round(telemetry.p99LatencyMs)}ms`,
      valueClass:
        telemetry.p99LatencyMs <= 90
          ? 'text-[#22E584]'
          : telemetry.p99LatencyMs <= 200
            ? 'text-[#F4F6F9]'
            : telemetry.p99LatencyMs <= 400
              ? 'text-[#FFD000]'
              : 'text-[#FF2E4C]',
    },
    {
      label: 'CACHE HITS',
      value: `${telemetry.cacheHitRatePct.toFixed(1)}%`,
      valueClass:
        telemetry.cacheHitRatePct >= 40
          ? 'text-[#00E5FF]'
          : 'text-[#5E6678]',
    },
    {
      label: 'CDN HANDLED',
      value: `${telemetry.cdnOffloadPct.toFixed(1)}%`,
      valueClass:
        telemetry.cdnOffloadPct >= 25
          ? 'text-[#00E5FF]'
          : 'text-[#5E6678]',
    },
    {
      label: 'FILES SPLIT',
      value: `${telemetry.chunkedFreightPct.toFixed(1)}%`,
      valueClass:
        telemetry.chunkedFreightPct >= 40
          ? 'text-[#F4F6F9]'
          : 'text-[#5E6678]',
    },
    {
      label: 'SYNC DELAY',
      value: `${Math.round(telemetry.replicationLagMs)}ms`,
      valueClass:
        telemetry.replicationLagMs <= 150
          ? 'text-[#F4F6F9]'
          : telemetry.replicationLagMs <= 400
            ? 'text-[#FFD000]'
            : 'text-[#FF2E4C]',
    },
  ];

  return (
    <section
      aria-label="System Health Radar"
      className={`relative flex max-h-full flex-col overflow-hidden rounded-t-[4px] sm:rounded-[2px] bg-[#111318] border-t sm:border border-[#3D4457] shadow-[0_16px_40px_rgba(0,0,0,0.72)] text-[#F4F6F9] select-none transition-[width] duration-200 ${
        isCompact
          ? 'w-full md:w-[304px] 2xl:w-[328px] max-w-full'
          : 'w-full md:w-[388px] xl:w-[404px] 2xl:w-[440px] max-w-full'
      } ${className}`}
    >
      {/* Top 2px Marathon signal bar */}
      <div
        className="h-[2px] w-full shrink-0 marathon-signal-bar"
        aria-hidden="true"
      />

      {/* Dossier Header */}
      <div className="shrink-0 flex items-center justify-between gap-2 px-3 sm:px-4 py-2.5 sm:py-3 bg-[#111318] border-b border-[#282D3A]">
        <div className="min-w-0">
          <div className="font-mono-tech text-[9.5px] font-medium uppercase tracking-[0.16em] text-[#5E6678] leading-none">
            SYSTEM HEALTH
          </div>
          <div className="flex items-center gap-2 mt-1">
            <span
              className="w-1.5 h-1.5 bg-[#D8FF00] shrink-0"
              aria-hidden="true"
            />
            <h2
              className="font-display text-[13px] font-bold tracking-[0.14em] uppercase text-[#F4F6F9] leading-none truncate"
              style={{
                fontFamily: "'Space Grotesk', var(--font-display), sans-serif",
              }}
            >
              Health Radar
            </h2>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <span
            className="hidden min-[380px]:inline-block font-mono-tech tabular-nums text-[10px] text-[#9BA3B5] px-2 py-0.5 rounded-[2px] bg-[#090A0D] border border-[#282D3A]"
            title="Simulation elapsed time"
          >
            Time {formatElapsed(telemetry.elapsedSec)}
          </span>
          <button
            type="button"
            onClick={handleToggleMode}
            title={
              isCompact
                ? 'Expand detailed stats'
                : 'Switch to compact view'
            }
            aria-label={
              isCompact ? 'Expand health radar' : 'Compact health radar'
            }
            className="hidden md:flex w-8 h-8 rounded-[2px] border border-transparent hover:border-[#282D3A] hover:bg-[#181B22] text-[#5E6678] hover:text-[#F4F6F9] items-center justify-center transition-colors cursor-pointer"
          >
            {isCompact ? (
              <Maximize2 className="w-3.5 h-3.5" />
            ) : (
              <Minimize2 className="w-3.5 h-3.5" />
            )}
          </button>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              title="Close Health Radar"
              aria-label="Close Health Radar"
              className="w-9 h-9 lg:w-7 lg:h-7 rounded-[2px] border border-transparent hover:border-[#FF2E4C]/60 hover:bg-[#181B22] text-[#5E6678] hover:text-[#FF2E4C] flex items-center justify-center transition-colors cursor-pointer"
            >
              <X className="w-4 h-4 lg:w-3.5 lg:h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Scrollable Dossier Body */}
      <div className="min-h-0 flex-1 overflow-y-auto p-3 sm:p-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))] md:pb-4 space-y-3 sm:space-y-4 overscroll-contain">
        {/* Stark Obsidian (#090A0D) Triangle Oscilloscope Plot Field */}
        <div className="rounded-[2px] bg-[#090A0D] border border-[#282D3A] p-3 relative">
          <div className="flex items-center justify-between font-mono-tech text-[9px] uppercase tracking-[0.14em] text-[#5E6678] mb-1">
            <span>3 CORE PILLARS</span>
            <span>RELIABILITY · UPTIME · SCALE</span>
          </div>

          <svg
            viewBox="0 0 320 248"
            className={`w-full block mx-auto ${
              isCompact
                ? 'max-h-[168px] sm:max-h-[192px] md:max-h-[192px] 2xl:max-h-[212px]'
                : 'max-h-[168px] sm:max-h-[192px] md:max-h-[212px] 2xl:max-h-[244px]'
            }`}
            role="img"
            aria-label={`System health radar: Reliability ${Math.round(rel)}, Uptime ${Math.round(
              avl
            )}, Scalability ${Math.round(scl)}, Grade ${telemetry.overallGrade}`}
          >
            {/* Outer calibration ring */}
            <circle
              cx={cx}
              cy={cy}
              r={radius + 6}
              fill="none"
              stroke="#1C202B"
              strokeWidth="1"
              strokeDasharray="2 5"
            />

            {/* Concentric #282D3A guide triangles */}
            {guideRings.map((ring) => (
              <polygon
                key={ring.scale}
                points={ring.points}
                fill={ring.scale === 1 ? '#0C0E13' : 'none'}
                stroke={ring.scale === 1 ? '#3D4457' : '#282D3A'}
                strokeWidth={ring.scale === 1 ? 1.25 : 0.85}
                strokeDasharray={ring.scale === 1 ? undefined : '2 3'}
              />
            ))}

            {/* Axis spokes */}
            <line
              x1={cx}
              y1={cy}
              x2={outerVertices.rel.x}
              y2={outerVertices.rel.y}
              stroke="#282D3A"
              strokeWidth="1"
            />
            <line
              x1={cx}
              y1={cy}
              x2={outerVertices.avl.x}
              y2={outerVertices.avl.y}
              stroke="#282D3A"
              strokeWidth="1"
            />
            <line
              x1={cx}
              y1={cy}
              x2={outerVertices.scl.x}
              y2={outerVertices.scl.y}
              stroke="#282D3A"
              strokeWidth="1"
            />

            {/* Calibration scale ticks */}
            <text
              x={cx + 5}
              y={cy - radius * 0.5 + 3}
              fill="#5E6678"
              fontSize="7.5"
              fontFamily="JetBrains Mono, ui-monospace, monospace"
            >
              50
            </text>
            <text
              x={cx + 5}
              y={cy - radius + 9}
              fill="#5E6678"
              fontSize="7.5"
              fontFamily="JetBrains Mono, ui-monospace, monospace"
            >
              100
            </text>

            {/* Crisp outer corner registration squares */}
            <rect
              x={outerVertices.rel.x - 3}
              y={outerVertices.rel.y - 3}
              width="6"
              height="6"
              fill="#090A0D"
              stroke="#00E5FF"
              strokeWidth="1.4"
            />
            <rect
              x={outerVertices.avl.x - 3}
              y={outerVertices.avl.y - 3}
              width="6"
              height="6"
              fill="#090A0D"
              stroke="#D8FF00"
              strokeWidth="1.4"
            />
            <rect
              x={outerVertices.scl.x - 3}
              y={outerVertices.scl.y - 3}
              width="6"
              height="6"
              fill="#090A0D"
              stroke="#F4F6F9"
              strokeWidth="1.4"
            />

            {/* Vivid crisp vector data polygon (zero blur) */}
            <polygon
              points={plotted.polygonPoints}
              fill={gradeStyle.polygonFill}
              fillOpacity="0.16"
              stroke={gradeStyle.polygonStroke}
              strokeWidth="2.1"
              strokeLinejoin="miter"
            />

            {/* Plotted vertex markers */}
            <rect
              x={plotted.pRel.x - 3}
              y={plotted.pRel.y - 3}
              width="6"
              height="6"
              fill={scoreStrokeHex(rel)}
              stroke="#090A0D"
              strokeWidth="1.4"
            />
            <rect
              x={plotted.pAvl.x - 3}
              y={plotted.pAvl.y - 3}
              width="6"
              height="6"
              fill={scoreStrokeHex(avl)}
              stroke="#090A0D"
              strokeWidth="1.4"
            />
            <rect
              x={plotted.pScl.x - 3}
              y={plotted.pScl.y - 3}
              width="6"
              height="6"
              fill={scoreStrokeHex(scl)}
              stroke="#090A0D"
              strokeWidth="1.4"
            />

            {/* Center Grade Medallion */}
            <g>
              <circle
                cx={cx}
                cy={cy}
                r="22"
                fill="#090A0D"
                stroke={gradeStyle.stroke}
                strokeWidth="1.75"
              />
              <circle
                cx={cx}
                cy={cy}
                r="18"
                fill="none"
                stroke="#282D3A"
                strokeWidth="0.75"
              />
              <text
                x={cx}
                y={cy - 9.5}
                textAnchor="middle"
                fill="#5E6678"
                fontSize="6"
                fontWeight="600"
                letterSpacing="1.4"
                fontFamily="JetBrains Mono, ui-monospace, monospace"
              >
                GRADE
              </text>
              <text
                x={cx}
                y={cy + 4.5}
                textAnchor="middle"
                dominantBaseline="central"
                fill={gradeStyle.stroke}
                fontSize="19"
                fontWeight="700"
                fontFamily="Space Grotesk, Barlow Condensed, sans-serif"
              >
                {telemetry.overallGrade}
              </text>
            </g>

            {/* Optical White (#F4F6F9) Corner Labels & Crisp Tabular Scores */}
            {/* Top: RELIABILITY */}
            <text
              x={cx}
              y={18}
              textAnchor="middle"
              fill="#F4F6F9"
              fontSize="9.5"
              fontWeight="700"
              letterSpacing="1.6"
              fontFamily="Space Grotesk, Barlow Condensed, sans-serif"
            >
              RELIABILITY
            </text>
            <text
              x={cx}
              y={35}
              textAnchor="middle"
              fill={scoreStrokeHex(rel)}
              fontSize="14"
              fontWeight="700"
              fontFamily="JetBrains Mono, ui-monospace, monospace"
            >
              {Math.round(rel)}
            </text>

            {/* Bottom-Left: SCALABILITY */}
            <text
              x={64}
              y={216}
              textAnchor="middle"
              fill="#F4F6F9"
              fontSize="9.5"
              fontWeight="700"
              letterSpacing="1.6"
              fontFamily="Space Grotesk, Barlow Condensed, sans-serif"
            >
              SCALABILITY
            </text>
            <text
              x={64}
              y={233}
              textAnchor="middle"
              fill={scoreStrokeHex(scl)}
              fontSize="14"
              fontWeight="700"
              fontFamily="JetBrains Mono, ui-monospace, monospace"
            >
              {Math.round(scl)}
            </text>

            {/* Bottom-Right: UPTIME */}
            <text
              x={256}
              y={216}
              textAnchor="middle"
              fill="#F4F6F9"
              fontSize="9.5"
              fontWeight="700"
              letterSpacing="1.6"
              fontFamily="Space Grotesk, Barlow Condensed, sans-serif"
            >
              UPTIME
            </text>
            <text
              x={256}
              y={233}
              textAnchor="middle"
              fill={scoreStrokeHex(avl)}
              fontSize="14"
              fontWeight="700"
              fontFamily="JetBrains Mono, ui-monospace, monospace"
            >
              {Math.round(avl)}
            </text>
          </svg>
        </div>

        {/* Flush Hairline Posture Strip (Data Mode · Simplicity · Weak Spots) */}
        <div className="grid grid-cols-3 border border-[#282D3A] rounded-[2px] divide-x divide-[#282D3A] bg-[#090A0D]">
          <div
            className="px-2.5 py-2 min-w-0"
            title={`Data mode: ${consistency.short} (${consistency.detail})`}
          >
            <div className="font-mono-tech text-[9px] uppercase tracking-[0.12em] text-[#5E6678] leading-none">
              DATA MODE
            </div>
            <div
              className={`font-mono-tech text-[11px] font-bold tracking-[0.04em] mt-1 truncate ${consistency.accentClass}`}
            >
              {consistency.short}
            </div>
          </div>

          <div
            className="px-2.5 py-2 min-w-0"
            title={`Simplicity score: ${Math.round(maint)}/100`}
          >
            <div className="font-mono-tech text-[9px] uppercase tracking-[0.12em] text-[#5E6678] leading-none">
              SIMPLICITY
            </div>
            <div
              className={`font-mono-tech tabular-nums text-[11px] font-bold mt-1 ${scoreColorClass(maint)}`}
            >
              {Math.round(maint)}
              <span className="text-[#5E6678] font-normal">/100</span>
            </div>
          </div>

          <div
            className="px-2.5 py-2 min-w-0"
            title={
              spofCount === 0
                ? 'No Single Failure Points detected'
                : `Single Failure Points (${spofCount}): ${spofLabels.join(', ')}`
            }
          >
            <div className="font-mono-tech text-[9px] uppercase tracking-[0.12em] text-[#5E6678] leading-none">
              WEAK SPOTS
            </div>
            <div
              className={`font-mono-tech tabular-nums text-[11px] font-bold mt-1 truncate ${
                spofCount === 0 ? 'text-[#22E584]' : 'text-[#FFD000]'
              }`}
            >
              {spofCount === 0 ? '0 RISKS' : `${spofCount} AT RISK`}
            </div>
          </div>
        </div>

        {/* Expanded Hairline-Separated Metric Grid + Dual-Trace Chart */}
        {!isCompact && (
          <div className="space-y-4">
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="font-mono-tech text-[9.5px] font-medium uppercase tracking-[0.16em] text-[#5E6678]">
                  DETAILED STATS
                </span>
                <span className="font-mono-tech text-[9.5px] uppercase tracking-[0.12em] text-[#5E6678]">
                  {consistency.detail}
                </span>
              </div>

              <div className="grid grid-cols-2 border-t border-[#282D3A]">
                {metrics.map((item, idx) => {
                  const isLeft = idx % 2 === 0;
                  return (
                    <div
                      key={item.label}
                      className={`flex min-w-0 items-baseline justify-between gap-1.5 sm:gap-2 py-2 border-b border-[#282D3A] ${
                        isLeft
                          ? 'pr-2.5 sm:pr-3.5 border-r border-[#282D3A]'
                          : 'pl-2.5 sm:pl-3.5'
                      }`}
                    >
                      <span className="font-mono-tech text-[9.5px] uppercase tracking-[0.1em] text-[#5E6678] truncate">
                        {item.label}
                      </span>
                      <span
                        className={`font-mono-tech tabular-nums text-[11.5px] font-semibold shrink-0 ${item.valueClass}`}
                      >
                        {item.value}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            <LiveTelemetrySparkline
              history={telemetry.history}
              currentQps={telemetry.deliveredQps}
              currentP99Ms={telemetry.p99LatencyMs}
            />

            {(spofCount > 0 || telemetry.activeFaults > 0) && (
              <div
                className={`rounded-[2px] bg-[#181B22] border border-[#282D3A] border-l-2 px-3 py-2 flex items-start gap-2 text-[10.5px] ${
                  telemetry.activeFaults > 0
                    ? 'border-l-[#FF2E4C]'
                    : 'border-l-[#FFD000]'
                }`}
              >
                <AlertTriangle
                  className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${
                    telemetry.activeFaults > 0
                      ? 'text-[#FF2E4C]'
                      : 'text-[#FFD000]'
                  }`}
                />
                <div className="min-w-0 leading-snug text-[#F4F6F9]">
                  {telemetry.activeFaults > 0 && (
                    <span className="font-mono-tech font-bold text-[#FF2E4C] uppercase mr-1.5">
                      {telemetry.activeFaults} ACTIVE ISSUE
                      {telemetry.activeFaults > 1 ? 'S' : ''}
                      {spofCount > 0 ? ' ·' : ''}
                    </span>
                  )}
                  {spofCount > 0 && (
                    <span className="text-[#9BA3B5]">
                      Single Failure Point:{' '}
                      <span className="font-mono-tech text-[#FFD000]">
                        {spofLabels.slice(0, 4).join(', ')}
                        {spofLabels.length > 4
                          ? ` +${spofLabels.length - 4}`
                          : ''}
                      </span>
                    </span>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
};

export default TriangleRadar;
