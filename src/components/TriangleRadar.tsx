import React, { useEffect, useId, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Database,
  Gauge,
  GitBranch,
  HardDrive,
  Layers,
  Maximize2,
  Minimize2,
  ShieldCheck,
  Truck,
  Wrench,
  X,
  Zap,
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
  text: string;
  stroke: string;
  badgeBg: string;
  badgeBorder: string;
  glow: string;
  fillStart: string;
  fillEnd: string;
}

const GRADE_STYLES: Record<Grade, GradeStyle> = {
  S: {
    text: 'text-cyan-200',
    stroke: '#22d3ee',
    badgeBg: 'bg-cyan-500/15',
    badgeBorder: 'border-cyan-400/50',
    glow: 'rgba(34, 211, 238, 0.55)',
    fillStart: '#22d3ee',
    fillEnd: '#10b981',
  },
  A: {
    text: 'text-emerald-300',
    stroke: '#34d399',
    badgeBg: 'bg-emerald-500/15',
    badgeBorder: 'border-emerald-400/50',
    glow: 'rgba(52, 211, 153, 0.5)',
    fillStart: '#22d3ee',
    fillEnd: '#10b981',
  },
  B: {
    text: 'text-sky-300',
    stroke: '#38bdf8',
    badgeBg: 'bg-sky-500/15',
    badgeBorder: 'border-sky-400/45',
    glow: 'rgba(56, 189, 248, 0.45)',
    fillStart: '#22d3ee',
    fillEnd: '#34d399',
  },
  C: {
    text: 'text-amber-300',
    stroke: '#fbbf24',
    badgeBg: 'bg-amber-500/15',
    badgeBorder: 'border-amber-400/45',
    glow: 'rgba(251, 191, 36, 0.45)',
    fillStart: '#22d3ee',
    fillEnd: '#f59e0b',
  },
  D: {
    text: 'text-orange-300',
    stroke: '#fb923c',
    badgeBg: 'bg-orange-500/15',
    badgeBorder: 'border-orange-400/50',
    glow: 'rgba(251, 146, 60, 0.45)',
    fillStart: '#38bdf8',
    fillEnd: '#fb923c',
  },
  F: {
    text: 'text-rose-300',
    stroke: '#fb7185',
    badgeBg: 'bg-rose-500/15',
    badgeBorder: 'border-rose-500/55',
    glow: 'rgba(244, 63, 94, 0.5)',
    fillStart: '#f59e0b',
    fillEnd: '#f43f5e',
  },
};

function clampScore(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, value));
}

function scoreColorClass(score: number): string {
  if (score >= 85) return 'text-emerald-300';
  if (score >= 70) return 'text-cyan-300';
  if (score >= 50) return 'text-amber-300';
  return 'text-rose-400';
}

function scoreStrokeHex(score: number): string {
  if (score >= 85) return '#34d399';
  if (score >= 70) return '#22d3ee';
  if (score >= 50) return '#fbbf24';
  return '#fb7185';
}

function parseConsistencyBadge(posture: ConsistencyPosture): {
  short: string;
  detail: string;
  toneClass: string;
} {
  switch (posture) {
    case 'CP (Strong ACID)':
      return {
        short: 'CP',
        detail: 'Strong ACID',
        toneClass: 'bg-cyan-500/12 border-cyan-400/35 text-cyan-200',
      };
    case 'AP (Eventual)':
      return {
        short: 'AP',
        detail: 'Eventual',
        toneClass: 'bg-emerald-500/12 border-emerald-400/35 text-emerald-200',
      };
    case 'Hybrid (ACID + Edge)':
      return {
        short: 'Hybrid',
        detail: 'ACID + Edge',
        toneClass: 'bg-violet-500/15 border-violet-400/35 text-violet-200',
      };
    case 'Degraded':
    default:
      return {
        short: 'Degraded',
        detail: 'Unstable',
        toneClass: 'bg-rose-500/15 border-rose-500/40 text-rose-200',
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
  idPrefix: string;
}

const LiveTelemetrySparkline: React.FC<SparklineProps> = ({
  history,
  currentQps,
  currentP99Ms,
  idPrefix,
}) => {
  const width = 328;
  const height = 66;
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

  const qpsAreaGradId = `${idPrefix}-qps-area`;

  return (
    <div className="rounded-xl bg-slate-950/75 border border-slate-800/80 px-2.5 py-2">
      <div className="flex items-center justify-between gap-2 mb-1.5">
        <div className="flex items-center gap-1.5">
          <Activity className="w-3 h-3 text-cyan-400" />
          <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400">
            Live Stream
          </span>
        </div>
        <div className="flex items-center gap-2.5 font-mono-tech tabular-nums text-[10px]">
          <span className="inline-flex items-center gap-1 text-cyan-300">
            <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 shadow-[0_0_6px_#22d3ee]" />
            QPS {formatCompactQps(currentQps)}
          </span>
          <span className="inline-flex items-center gap-1 text-amber-300">
            <span className="w-1.5 h-1.5 rounded-full bg-amber-400 shadow-[0_0_6px_#fbbf24]" />
            P99 {Math.round(currentP99Ms)}ms
          </span>
        </div>
      </div>

      <div className="relative">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-[66px] overflow-visible block"
          role="img"
          aria-label="Live QPS and P99 latency sparkline"
        >
          <defs>
            <linearGradient id={qpsAreaGradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#22d3ee" stopOpacity="0.30" />
              <stop offset="100%" stopColor="#22d3ee" stopOpacity="0.01" />
            </linearGradient>
          </defs>

          {/* Subtle horizontal reference rails */}
          <line
            x1={padX}
            y1={padTop}
            x2={width - padX}
            y2={padTop}
            stroke="rgba(148, 163, 184, 0.10)"
            strokeDasharray="2 3"
            strokeWidth="1"
          />
          <line
            x1={padX}
            y1={padTop + plotH * 0.5}
            x2={width - padX}
            y2={padTop + plotH * 0.5}
            stroke="rgba(148, 163, 184, 0.10)"
            strokeDasharray="2 3"
            strokeWidth="1"
          />
          <line
            x1={padX}
            y1={padTop + plotH}
            x2={width - padX}
            y2={padTop + plotH}
            stroke="rgba(56, 189, 248, 0.16)"
            strokeWidth="1"
          />

          {recent.length >= 2 ? (
            <>
              {/* QPS area & line */}
              <polygon points={qpsArea} fill={`url(#${qpsAreaGradId})`} />
              <polyline
                points={qpsPolyline}
                fill="none"
                stroke="#22d3ee"
                strokeWidth="1.75"
                strokeLinecap="round"
                strokeLinejoin="round"
              />

              {/* P99 latency line */}
              <polyline
                points={p99Polyline}
                fill="none"
                stroke="#fbbf24"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeOpacity="0.92"
              />

              {/* Live trailing beacons */}
              {lastQpsPt && (
                <g>
                  <circle
                    cx={lastQpsPt.x}
                    cy={lastQpsPt.y}
                    r="4.5"
                    fill="#22d3ee"
                    fillOpacity="0.25"
                  />
                  <circle cx={lastQpsPt.x} cy={lastQpsPt.y} r="2.2" fill="#ecfeff" />
                </g>
              )}
              {lastP99Pt && (
                <g>
                  <circle
                    cx={lastP99Pt.x}
                    cy={lastP99Pt.y}
                    r="4"
                    fill="#fbbf24"
                    fillOpacity="0.25"
                  />
                  <circle cx={lastP99Pt.x} cy={lastP99Pt.y} r="2" fill="#fef3c7" />
                </g>
              )}
            </>
          ) : (
            <text
              x={width / 2}
              y={height / 2 + 3}
              textAnchor="middle"
              fill="rgba(148, 163, 184, 0.55)"
              fontSize="10"
              fontFamily="JetBrains Mono, ui-monospace, monospace"
            >
              Sampling live telemetry...
            </text>
          )}
        </svg>

        <div className="flex items-center justify-between mt-1 font-mono-tech tabular-nums text-[9px] text-slate-500">
          <span>
            {windowSpanSec > 0 ? `-${windowSpanSec}s` : 'T-0s'} · Peak{' '}
            <span className="text-cyan-400/80">{formatCompactQps(maxQps)} QPS</span>
          </span>
          <span>
            Peak <span className="text-amber-400/80">{Math.round(maxP99)}ms</span> · NOW
          </span>
        </div>
      </div>
    </div>
  );
};

interface MetricCellProps {
  label: string;
  value: string;
  valueClass: string;
  icon: React.ReactNode;
}

const MetricCell: React.FC<MetricCellProps> = ({ label, value, valueClass, icon }) => (
  <div className="rounded-lg bg-slate-950/65 border border-slate-800/75 px-2.5 py-1.5 flex items-center justify-between gap-2">
    <div className="flex items-center gap-1.5 min-w-0">
      <span className="text-slate-500 shrink-0">{icon}</span>
      <span className="text-[10px] text-slate-400 truncate">{label}</span>
    </div>
    <span className={`font-mono-tech tabular-nums text-[11px] font-semibold shrink-0 ${valueClass}`}>
      {value}
    </span>
  </div>
);

export const TriangleRadar: React.FC<TriangleRadarProps> = ({
  telemetry,
  compact,
  onClose,
  onToggleCompact,
  nodes,
  className = '',
}) => {
  const rawId = useId();
  const idPrefix = rawId.replace(/[^a-zA-Z0-9_-]/g, '');

  const [internalCompact, setInternalCompact] = useState<boolean>(compact ?? false);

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
  const cx = 150;
  const cy = 136;
  const radius = 84;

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

  const polyFillId = `${idPrefix}-poly-fill`;
  const polyStrokeId = `${idPrefix}-poly-stroke`;
  const glowFilterId = `${idPrefix}-glow`;
  const softGlowId = `${idPrefix}-soft-glow`;

  return (
    <section
      aria-label="DDIA System Design Triangle Radar"
      className={`relative flex max-h-full flex-col overflow-hidden rounded-2xl bg-[#070C18]/92 backdrop-blur-xl border border-cyan-500/20 shadow-[0_14px_48px_rgba(0,0,0,0.7),0_0_28px_rgba(34,211,238,0.08)] text-slate-100 select-none transition-[width] duration-200 ${
        isCompact ? 'w-[294px]' : 'w-[388px]'
      } ${className}`}
    >
      {/* Top luminous accent hairline */}
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-cyan-400/55 to-transparent"
        aria-hidden="true"
      />

      {/* Header */}
      <div className="shrink-0 flex items-center justify-between gap-2 px-3.5 pt-2.5 pb-1.5 border-b border-slate-800/70">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className="w-2 h-2 rounded-full bg-cyan-400 shadow-[0_0_8px_#22d3ee] shrink-0"
            aria-hidden="true"
          />
          <div className="min-w-0">
            <h2 className="font-display text-[11px] font-bold tracking-[0.16em] uppercase text-cyan-100 truncate">
              DDIA Triangle
            </h2>
            {!isCompact && (
              <p className="text-[9.5px] text-slate-400 leading-tight truncate">
                Reliability · Availability · Scalability
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <span
            className="font-mono-tech tabular-nums text-[10px] text-slate-400 px-1.5 py-0.5 rounded bg-slate-900/80 border border-slate-800/80"
            title="Simulation elapsed time"
          >
            {formatElapsed(telemetry.elapsedSec)}
          </span>
          <button
            type="button"
            onClick={handleToggleMode}
            title={isCompact ? 'Expand full telemetry breakdown' : 'Switch to compact radar'}
            aria-label={isCompact ? 'Expand telemetry radar' : 'Compact telemetry radar'}
            className="p-1 rounded-md text-slate-400 hover:text-cyan-200 hover:bg-cyan-500/10 transition-colors cursor-pointer"
          >
            {isCompact ? <Maximize2 className="w-3.5 h-3.5" /> : <Minimize2 className="w-3.5 h-3.5" />}
          </button>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              title="Close DDIA Triangle overlay"
              aria-label="Close DDIA Triangle overlay"
              className="p-1 rounded-md text-slate-400 hover:text-rose-300 hover:bg-rose-500/10 transition-colors cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Scrollable Body (keeps radar clear of BuildDock on 720p/800p viewports) */}
      <div className="min-h-0 flex-1 overflow-y-auto">
      {/* Inline SVG DDIA Triangle Radar */}
      <div className={isCompact ? 'px-2.5 pt-1.5 pb-1' : 'px-3 pt-2 pb-1.5'}>
        <svg
          viewBox="0 0 300 246"
          className={`w-full block mx-auto ${isCompact ? 'max-h-[192px]' : 'max-h-[218px]'}`}
          role="img"
          aria-label={`DDIA radar: Reliability ${Math.round(rel)}, Availability ${Math.round(
            avl
          )}, Scalability ${Math.round(scl)}, Grade ${telemetry.overallGrade}`}
        >
          <defs>
            <linearGradient id={polyFillId} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor={gradeStyle.fillStart} stopOpacity="0.42" />
              <stop offset="55%" stopColor="#06b6d4" stopOpacity="0.28" />
              <stop offset="100%" stopColor={gradeStyle.fillEnd} stopOpacity="0.38" />
            </linearGradient>

            <linearGradient id={polyStrokeId} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#22d3ee" />
              <stop offset="50%" stopColor="#34d399" />
              <stop offset="100%" stopColor={gradeStyle.stroke} />
            </linearGradient>

            <filter id={glowFilterId} x="-35%" y="-35%" width="170%" height="170%">
              <feGaussianBlur stdDeviation="3.5" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>

            <filter id={softGlowId} x="-40%" y="-40%" width="180%" height="180%">
              <feGaussianBlur stdDeviation="5.5" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          {/* Subtle ambient orbital ring */}
          <circle
            cx={cx}
            cy={cy}
            r={radius + 6}
            fill="none"
            stroke="rgba(34, 211, 238, 0.07)"
            strokeWidth="1"
            strokeDasharray="4 6"
          />

          {/* Concentric guide triangles */}
          {guideRings.map((ring) => (
            <polygon
              key={ring.scale}
              points={ring.points}
              fill={ring.scale === 1 ? 'rgba(6, 13, 28, 0.72)' : 'none'}
              stroke={
                ring.scale === 1
                  ? 'rgba(56, 189, 248, 0.30)'
                  : 'rgba(148, 163, 184, 0.14)'
              }
              strokeWidth={ring.scale === 1 ? 1.25 : 0.85}
              strokeDasharray={ring.scale === 1 ? undefined : '3 3'}
            />
          ))}

          {/* Axis spokes from centroid to each corner */}
          <line
            x1={cx}
            y1={cy}
            x2={outerVertices.rel.x}
            y2={outerVertices.rel.y}
            stroke="rgba(56, 189, 248, 0.22)"
            strokeWidth="1"
          />
          <line
            x1={cx}
            y1={cy}
            x2={outerVertices.avl.x}
            y2={outerVertices.avl.y}
            stroke="rgba(52, 211, 153, 0.22)"
            strokeWidth="1"
          />
          <line
            x1={cx}
            y1={cy}
            x2={outerVertices.scl.x}
            y2={outerVertices.scl.y}
            stroke="rgba(56, 189, 248, 0.22)"
            strokeWidth="1"
          />

          {/* Subtle numeric scale ticks on vertical axis */}
          <text
            x={cx + 5}
            y={cy - radius * 0.5 + 3}
            fill="rgba(148, 163, 184, 0.42)"
            fontSize="7.5"
            fontFamily="JetBrains Mono, ui-monospace, monospace"
          >
            50
          </text>
          <text
            x={cx + 5}
            y={cy - radius + 9}
            fill="rgba(148, 163, 184, 0.48)"
            fontSize="7.5"
            fontFamily="JetBrains Mono, ui-monospace, monospace"
          >
            100
          </text>

          {/* Outer glowing corner anchors */}
          {/* Top: RELIABILITY */}
          <g filter={`url(#${softGlowId})`}>
            <circle
              cx={outerVertices.rel.x}
              cy={outerVertices.rel.y}
              r="5.5"
              fill="rgba(34, 211, 238, 0.22)"
              stroke="#22d3ee"
              strokeWidth="1.2"
            />
            <circle cx={outerVertices.rel.x} cy={outerVertices.rel.y} r="2.2" fill="#e0f2fe" />
          </g>

          {/* Bottom-Right: AVAILABILITY */}
          <g filter={`url(#${softGlowId})`}>
            <circle
              cx={outerVertices.avl.x}
              cy={outerVertices.avl.y}
              r="5.5"
              fill="rgba(52, 211, 153, 0.22)"
              stroke="#34d399"
              strokeWidth="1.2"
            />
            <circle cx={outerVertices.avl.x} cy={outerVertices.avl.y} r="2.2" fill="#d1fae5" />
          </g>

          {/* Bottom-Left: SCALABILITY */}
          <g filter={`url(#${softGlowId})`}>
            <circle
              cx={outerVertices.scl.x}
              cy={outerVertices.scl.y}
              r="5.5"
              fill="rgba(56, 189, 248, 0.22)"
              stroke="#38bdf8"
              strokeWidth="1.2"
            />
            <circle cx={outerVertices.scl.x} cy={outerVertices.scl.y} r="2.2" fill="#e0f2fe" />
          </g>

          {/* Live Luminous Data Polygon */}
          <polygon
            points={plotted.polygonPoints}
            fill={`url(#${polyFillId})`}
            stroke={`url(#${polyStrokeId})`}
            strokeWidth="2.25"
            strokeLinejoin="round"
            filter={`url(#${glowFilterId})`}
          />

          {/* Plotted pillar vertex beacons */}
          <g filter={`url(#${glowFilterId})`}>
            <circle
              cx={plotted.pRel.x}
              cy={plotted.pRel.y}
              r="4.2"
              fill="#070C18"
              stroke={scoreStrokeHex(rel)}
              strokeWidth="2"
            />
            <circle cx={plotted.pRel.x} cy={plotted.pRel.y} r="1.5" fill="#ffffff" />

            <circle
              cx={plotted.pAvl.x}
              cy={plotted.pAvl.y}
              r="4.2"
              fill="#070C18"
              stroke={scoreStrokeHex(avl)}
              strokeWidth="2"
            />
            <circle cx={plotted.pAvl.x} cy={plotted.pAvl.y} r="1.5" fill="#ffffff" />

            <circle
              cx={plotted.pScl.x}
              cy={plotted.pScl.y}
              r="4.2"
              fill="#070C18"
              stroke={scoreStrokeHex(scl)}
              strokeWidth="2"
            />
            <circle cx={plotted.pScl.x} cy={plotted.pScl.y} r="1.5" fill="#ffffff" />
          </g>

          {/* Center Overall Grade Medallion */}
          <g>
            <circle
              cx={cx}
              cy={cy}
              r="24"
              fill={gradeStyle.glow}
              fillOpacity="0.14"
            />
            <circle
              cx={cx}
              cy={cy}
              r="20.5"
              fill="rgba(7, 12, 24, 0.92)"
              stroke={gradeStyle.stroke}
              strokeWidth="1.6"
              filter={`url(#${glowFilterId})`}
            />
            <text
              x={cx}
              y={cy + 3}
              textAnchor="middle"
              dominantBaseline="central"
              fill={gradeStyle.stroke}
              fontSize="20"
              fontWeight="700"
              fontFamily="Space Grotesk, Inter, sans-serif"
            >
              {telemetry.overallGrade}
            </text>
            <text
              x={cx}
              y={cy - 11.5}
              textAnchor="middle"
              fill="rgba(148, 163, 184, 0.8)"
              fontSize="6"
              fontWeight="600"
              letterSpacing="1.2"
              fontFamily="Inter, sans-serif"
            >
              GRADE
            </text>
          </g>

          {/* Corner Labels & Live Numeric Scores */}
          {/* Top: RELIABILITY */}
          <text
            x={cx}
            y={18}
            textAnchor="middle"
            fill="#bae6fd"
            fontSize="9.5"
            fontWeight="700"
            letterSpacing="1.4"
            fontFamily="Space Grotesk, Inter, sans-serif"
          >
            RELIABILITY
          </text>
          <text
            x={cx}
            y={34}
            textAnchor="middle"
            fill={scoreStrokeHex(rel)}
            fontSize="13.5"
            fontWeight="700"
            fontFamily="JetBrains Mono, ui-monospace, monospace"
          >
            {Math.round(rel)}
          </text>

          {/* Bottom-Left: SCALABILITY */}
          <text
            x={66}
            y={204}
            textAnchor="middle"
            fill="#bae6fd"
            fontSize="9.5"
            fontWeight="700"
            letterSpacing="1.4"
            fontFamily="Space Grotesk, Inter, sans-serif"
          >
            SCALABILITY
          </text>
          <text
            x={66}
            y={221}
            textAnchor="middle"
            fill={scoreStrokeHex(scl)}
            fontSize="13.5"
            fontWeight="700"
            fontFamily="JetBrains Mono, ui-monospace, monospace"
          >
            {Math.round(scl)}
          </text>

          {/* Bottom-Right: AVAILABILITY */}
          <text
            x={234}
            y={204}
            textAnchor="middle"
            fill="#a7f3d0"
            fontSize="9.5"
            fontWeight="700"
            letterSpacing="1.4"
            fontFamily="Space Grotesk, Inter, sans-serif"
          >
            AVAILABILITY
          </text>
          <text
            x={234}
            y={221}
            textAnchor="middle"
            fill={scoreStrokeHex(avl)}
            fontSize="13.5"
            fontWeight="700"
            fontFamily="JetBrains Mono, ui-monospace, monospace"
          >
            {Math.round(avl)}
          </text>
        </svg>
      </div>

      {/* Compact Posture / Maintainability / SPOF Pills */}
      <div className="px-3 pb-3 flex items-center gap-1.5 flex-wrap">
        <div
          className={`flex-1 min-w-0 inline-flex items-center justify-center gap-1.5 rounded-lg border px-2 py-1 text-[10.5px] font-medium ${consistency.toneClass}`}
          title={`Consistency posture: ${telemetry.consistencyPosture}`}
        >
          <GitBranch className="w-3 h-3 shrink-0 opacity-85" />
          <span className="font-mono-tech font-bold tracking-tight">{consistency.short}</span>
          {!isCompact && (
            <span className="text-[9.5px] opacity-75 truncate">{consistency.detail}</span>
          )}
        </div>

        <div
          className="inline-flex items-center justify-center gap-1 rounded-lg border border-slate-700/80 bg-slate-900/75 px-2 py-1 text-[10.5px]"
          title={`Maintainability score: ${Math.round(maint)}/100`}
        >
          <Wrench className="w-3 h-3 text-slate-400 shrink-0" />
          <span className="text-slate-400 text-[10px]">Maint</span>
          <span className={`font-mono-tech tabular-nums font-bold ${scoreColorClass(maint)}`}>
            {Math.round(maint)}
          </span>
        </div>

        <div
          className={`inline-flex items-center justify-center gap-1 rounded-lg border px-2 py-1 text-[10.5px] font-mono-tech tabular-nums font-semibold ${
            spofCount === 0
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
              : 'bg-amber-500/15 border-amber-400/45 text-amber-200'
          }`}
          title={
            spofCount === 0
              ? 'No Single Points of Failure detected'
              : `Single Points of Failure (${spofCount}): ${spofLabels.join(', ')}`
          }
        >
          {spofCount === 0 ? (
            <ShieldCheck className="w-3 h-3 text-emerald-400 shrink-0" />
          ) : (
            <AlertTriangle className="w-3 h-3 text-amber-400 shrink-0 animate-pulse" />
          )}
          <span>{spofCount === 0 ? '0 SPOF' : `${spofCount} SPOF`}</span>
        </div>
      </div>

      {/* Expanded Exact Telemetry Breakdown + Live Sparkline */}
      {!isCompact && (
        <div className="px-3 pb-3 pt-2 border-t border-slate-800/75 space-y-2.5 bg-slate-950/30">
          <div className="grid grid-cols-2 gap-1.5">
            <MetricCell
              label="Error Rate"
              value={`${telemetry.errorRatePct.toFixed(2)}%`}
              valueClass={
                telemetry.errorRatePct <= 0.5
                  ? 'text-emerald-300'
                  : telemetry.errorRatePct <= 3
                    ? 'text-amber-300'
                    : 'text-rose-400'
              }
              icon={<AlertTriangle className="w-3 h-3" />}
            />

            <MetricCell
              label="Durability"
              value={`${telemetry.durabilityPct.toFixed(2)}%`}
              valueClass={
                telemetry.durabilityPct >= 99.9
                  ? 'text-emerald-300'
                  : telemetry.durabilityPct >= 99
                    ? 'text-cyan-300'
                    : telemetry.durabilityPct >= 95
                      ? 'text-amber-300'
                      : 'text-rose-400'
              }
              icon={<HardDrive className="w-3 h-3" />}
            />

            <MetricCell
              label="Avail Nines"
              value={telemetry.availabilityNines}
              valueClass={
                telemetry.availabilityPct >= 99.9
                  ? 'text-emerald-300'
                  : telemetry.availabilityPct >= 99
                    ? 'text-cyan-300'
                    : telemetry.availabilityPct >= 95
                      ? 'text-amber-300'
                      : 'text-rose-400'
              }
              icon={<ShieldCheck className="w-3 h-3" />}
            />

            <MetricCell
              label="P50 / P99"
              value={`${Math.round(telemetry.p50LatencyMs)}/${Math.round(telemetry.p99LatencyMs)}ms`}
              valueClass={
                telemetry.p99LatencyMs <= 90
                  ? 'text-emerald-300'
                  : telemetry.p99LatencyMs <= 200
                    ? 'text-cyan-300'
                    : telemetry.p99LatencyMs <= 400
                      ? 'text-amber-300'
                      : 'text-rose-400'
              }
              icon={<Gauge className="w-3 h-3" />}
            />

            <MetricCell
              label="Cache Hit"
              value={`${telemetry.cacheHitRatePct.toFixed(1)}%`}
              valueClass={
                telemetry.cacheHitRatePct >= 75
                  ? 'text-emerald-300'
                  : telemetry.cacheHitRatePct >= 40
                    ? 'text-cyan-300'
                    : 'text-slate-300'
              }
              icon={<Zap className="w-3 h-3" />}
            />

            <MetricCell
              label="CDN Offload"
              value={`${telemetry.cdnOffloadPct.toFixed(1)}%`}
              valueClass={
                telemetry.cdnOffloadPct >= 60
                  ? 'text-emerald-300'
                  : telemetry.cdnOffloadPct >= 25
                    ? 'text-cyan-300'
                    : 'text-slate-300'
              }
              icon={<Layers className="w-3 h-3" />}
            />

            <MetricCell
              label="Chunk Freight"
              value={`${telemetry.chunkedFreightPct.toFixed(1)}%`}
              valueClass={
                telemetry.chunkedFreightPct >= 80
                  ? 'text-emerald-300'
                  : telemetry.chunkedFreightPct >= 40
                    ? 'text-cyan-300'
                    : 'text-slate-300'
              }
              icon={<Truck className="w-3 h-3" />}
            />

            <MetricCell
              label="Repl. Lag"
              value={`${Math.round(telemetry.replicationLagMs)} ms`}
              valueClass={
                telemetry.replicationLagMs <= 40
                  ? 'text-emerald-300'
                  : telemetry.replicationLagMs <= 150
                    ? 'text-cyan-300'
                    : telemetry.replicationLagMs <= 400
                      ? 'text-amber-300'
                      : 'text-rose-400'
              }
              icon={<Database className="w-3 h-3" />}
            />
          </div>

          <LiveTelemetrySparkline
            history={telemetry.history}
            currentQps={telemetry.deliveredQps}
            currentP99Ms={telemetry.p99LatencyMs}
            idPrefix={idPrefix}
          />

          {(spofCount > 0 || telemetry.activeFaults > 0) && (
            <div className="rounded-lg bg-amber-500/10 border border-amber-500/30 px-2.5 py-1.5 flex items-start gap-2 text-[10px]">
              <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
              <div className="min-w-0 leading-snug text-amber-100/90">
                {telemetry.activeFaults > 0 && (
                  <span className="font-semibold text-rose-300 mr-1.5">
                    {telemetry.activeFaults} active fault{telemetry.activeFaults > 1 ? 's' : ''}.
                  </span>
                )}
                {spofCount > 0 && (
                  <span>
                    SPOF risk:{' '}
                    <span className="font-mono-tech text-amber-200">
                      {spofLabels.slice(0, 4).join(', ')}
                      {spofLabels.length > 4 ? ` +${spofLabels.length - 4}` : ''}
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
