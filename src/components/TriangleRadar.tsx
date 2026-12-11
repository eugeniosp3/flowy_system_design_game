import React, { useEffect, useMemo, useState } from 'react';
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
  stroke: string;
  polygonStroke: string;
  polygonFill: string;
}

const GRADE_STYLES: Record<Grade, GradeStyle> = {
  S: {
    stroke: '#1FBAC4',
    polygonStroke: '#1FBAC4',
    polygonFill: '#1FBAC4',
  },
  A: {
    stroke: '#4FB26B',
    polygonStroke: '#1FBAC4',
    polygonFill: '#1FBAC4',
  },
  B: {
    stroke: '#ECE2D0',
    polygonStroke: '#1FBAC4',
    polygonFill: '#1FBAC4',
  },
  C: {
    stroke: '#F1AA1C',
    polygonStroke: '#F1AA1C',
    polygonFill: '#F1AA1C',
  },
  D: {
    stroke: '#E86A24',
    polygonStroke: '#E86A24',
    polygonFill: '#E86A24',
  },
  F: {
    stroke: '#DC3C32',
    polygonStroke: '#DC3C32',
    polygonFill: '#DC3C32',
  },
};

function clampScore(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, value));
}

function scoreColorClass(score: number): string {
  if (score >= 85) return 'text-[#4FB26B]';
  if (score >= 70) return 'text-[#1FBAC4]';
  if (score >= 50) return 'text-[#F1AA1C]';
  return 'text-[#DC3C32]';
}

function scoreStrokeHex(score: number): string {
  if (score >= 85) return '#4FB26B';
  if (score >= 70) return '#1FBAC4';
  if (score >= 50) return '#F1AA1C';
  return '#DC3C32';
}

function parseConsistencyBadge(posture: ConsistencyPosture): {
  short: string;
  detail: string;
  toneClass: string;
  accentClass: string;
} {
  switch (posture) {
    case 'CP (Strong ACID)':
      return {
        short: 'CP',
        detail: 'Strong ACID',
        toneClass: 'bg-[#172125] border-[#2A474D] text-[#ECE2D0]',
        accentClass: 'text-[#1FBAC4]',
      };
    case 'AP (Eventual)':
      return {
        short: 'AP',
        detail: 'Eventual',
        toneClass: 'bg-[#17231C] border-[#2C4B38] text-[#ECE2D0]',
        accentClass: 'text-[#4FB26B]',
      };
    case 'Hybrid (ACID + Edge)':
      return {
        short: 'Hybrid',
        detail: 'ACID + Edge',
        toneClass: 'bg-[#252016] border-[#524322] text-[#ECE2D0]',
        accentClass: 'text-[#F1AA1C]',
      };
    case 'Degraded':
    default:
      return {
        short: 'Degraded',
        detail: 'Unstable',
        toneClass: 'bg-[#251719] border-[#5B2928] text-[#ECE2D0]',
        accentClass: 'text-[#DC3C32]',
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

  return (
    <div className="rounded-[3px] bg-[#101216] border border-[#2A2E38] px-2.5 py-2">
      <div className="flex items-center justify-between gap-2 mb-1.5">
        <div className="flex items-center gap-1.5">
          <Activity className="w-3 h-3 text-[#8B867B]" />
          <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#8B867B]">
            Live Stream
          </span>
        </div>
        <div className="flex items-center gap-2.5 font-mono-tech tabular-nums text-[10px]">
          <span className="inline-flex items-center gap-1.5 text-[#ECE2D0]">
            <span className="w-2.5 h-[2px] bg-[#1FBAC4]" aria-hidden="true" />
            <span className="text-[#1FBAC4]">QPS</span>{' '}
            {formatCompactQps(currentQps)}
          </span>
          <span className="inline-flex items-center gap-1.5 text-[#ECE2D0]">
            <span className="w-2.5 h-[2px] bg-[#F1AA1C]" aria-hidden="true" />
            <span className="text-[#F1AA1C]">P99</span>{' '}
            {Math.round(currentP99Ms)}ms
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
          {/* Crisp flat horizontal oscilloscope reference rails */}
          <line
            x1={padX}
            y1={padTop}
            x2={width - padX}
            y2={padTop}
            stroke="#242833"
            strokeDasharray="2 3"
            strokeWidth="1"
          />
          <line
            x1={padX}
            y1={padTop + plotH * 0.5}
            x2={width - padX}
            y2={padTop + plotH * 0.5}
            stroke="#242833"
            strokeDasharray="2 3"
            strokeWidth="1"
          />
          <line
            x1={padX}
            y1={padTop + plotH}
            x2={width - padX}
            y2={padTop + plotH}
            stroke="#2E3340"
            strokeWidth="1"
          />

          {recent.length >= 2 ? (
            <>
              {/* Flat QPS fill + crisp teal trace */}
              <polygon points={qpsArea} fill="#1FBAC4" fillOpacity="0.10" />
              <polyline
                points={qpsPolyline}
                fill="none"
                stroke="#1FBAC4"
                strokeWidth="1.75"
                strokeLinecap="square"
                strokeLinejoin="round"
              />

              {/* Crisp Action Gold P99 trace */}
              <polyline
                points={p99Polyline}
                fill="none"
                stroke="#F1AA1C"
                strokeWidth="1.6"
                strokeLinecap="square"
                strokeLinejoin="round"
              />

              {/* Solid trailing cursor pins */}
              {lastQpsPt && (
                <circle
                  cx={lastQpsPt.x}
                  cy={lastQpsPt.y}
                  r="2.5"
                  fill="#1FBAC4"
                  stroke="#101216"
                  strokeWidth="1"
                />
              )}
              {lastP99Pt && (
                <circle
                  cx={lastP99Pt.x}
                  cy={lastP99Pt.y}
                  r="2.4"
                  fill="#F1AA1C"
                  stroke="#101216"
                  strokeWidth="1"
                />
              )}
            </>
          ) : (
            <text
              x={width / 2}
              y={height / 2 + 3}
              textAnchor="middle"
              fill="#8B867B"
              fontSize="10"
              fontFamily="JetBrains Mono, ui-monospace, monospace"
            >
              Sampling live telemetry...
            </text>
          )}
        </svg>

        <div className="flex items-center justify-between mt-1 font-mono-tech tabular-nums text-[9px] text-[#8B867B]">
          <span>
            {windowSpanSec > 0 ? `-${windowSpanSec}s` : 'T-0s'} · Peak{' '}
            <span className="text-[#1FBAC4]">
              {formatCompactQps(maxQps)} QPS
            </span>
          </span>
          <span>
            Peak <span className="text-[#F1AA1C]">{Math.round(maxP99)}ms</span>{' '}
            · NOW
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

const MetricCell: React.FC<MetricCellProps> = ({
  label,
  value,
  valueClass,
  icon,
}) => (
  <div className="rounded-[3px] bg-[#1C1F27] border border-[#2A2E38] px-2.5 py-1.5 flex items-center justify-between gap-2">
    <div className="flex items-center gap-1.5 min-w-0">
      <span className="text-[#8B867B] shrink-0">{icon}</span>
      <span className="text-[10px] text-[#8B867B] truncate">{label}</span>
    </div>
    <span
      className={`font-mono-tech tabular-nums text-[11px] font-semibold shrink-0 ${valueClass}`}
    >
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

  return (
    <section
      aria-label="DDIA System Design Triangle Radar"
      className={`relative flex max-h-full flex-col overflow-hidden rounded-[4px] bg-[#16181E] border border-[#2E323D] shadow-[0_12px_28px_rgba(0,0,0,0.52)] text-[#ECE2D0] select-none transition-[width] duration-200 ${
        isCompact ? 'w-[294px]' : 'w-[388px]'
      } ${className}`}
    >
      {/* Crisp 2px ARC Raiders 4-color top dossier rule */}
      <div className="h-[2px] w-full shrink-0 arc-stripes" aria-hidden="true" />

      {/* Header */}
      <div className="shrink-0 flex items-center justify-between gap-2 px-3.5 py-2 bg-[#14161B] border-b border-[#2A2E38]">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className="w-2 h-2 rounded-[1px] bg-[#F1AA1C] shrink-0"
            aria-hidden="true"
          />
          <div className="min-w-0">
            <h2 className="font-display text-[12px] font-bold tracking-[0.16em] uppercase text-[#ECE2D0] truncate">
              DDIA Triangle
            </h2>
            {!isCompact && (
              <p className="text-[9.5px] text-[#8B867B] leading-tight truncate">
                Reliability · Availability · Scalability
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <span
            className="font-mono-tech tabular-nums text-[10px] text-[#B8B0A2] px-1.5 py-0.5 rounded-[2px] bg-[#101216] border border-[#2B2F3A]"
            title="Simulation elapsed time"
          >
            {formatElapsed(telemetry.elapsedSec)}
          </span>
          <button
            type="button"
            onClick={handleToggleMode}
            title={
              isCompact
                ? 'Expand full telemetry breakdown'
                : 'Switch to compact radar'
            }
            aria-label={
              isCompact ? 'Expand telemetry radar' : 'Compact telemetry radar'
            }
            className="p-1 rounded-[2px] text-[#8B867B] hover:text-[#ECE2D0] hover:bg-[#232732] transition-colors cursor-pointer"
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
              title="Close DDIA Triangle overlay"
              aria-label="Close DDIA Triangle overlay"
              className="p-1 rounded-[2px] text-[#8B867B] hover:text-[#DC3C32] hover:bg-[#251618] transition-colors cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Scrollable Body (keeps radar clear of BuildDock on 720p/800p viewports) */}
      <div className="min-h-0 flex-1 overflow-y-auto">
        {/* Inline SVG DDIA Triangle Radar — Analog Oscilloscope / Technical Manual Style */}
        <div className={isCompact ? 'px-2.5 pt-2 pb-1' : 'px-3 pt-2.5 pb-1.5'}>
          <svg
            viewBox="0 0 300 246"
            className={`w-full block mx-auto ${isCompact ? 'max-h-[192px]' : 'max-h-[218px]'}`}
            role="img"
            aria-label={`DDIA radar: Reliability ${Math.round(rel)}, Availability ${Math.round(
              avl
            )}, Scalability ${Math.round(scl)}, Grade ${telemetry.overallGrade}`}
          >
            {/* Outer drafting calibration circle */}
            <circle
              cx={cx}
              cy={cy}
              r={radius + 7}
              fill="none"
              stroke="#242832"
              strokeWidth="1"
              strokeDasharray="3 5"
            />

            {/* Concentric technical manual guide triangles */}
            {guideRings.map((ring) => (
              <polygon
                key={ring.scale}
                points={ring.points}
                fill={ring.scale === 1 ? '#111318' : 'none'}
                stroke={ring.scale === 1 ? '#3B404E' : '#2D313C'}
                strokeWidth={ring.scale === 1 ? 1.25 : 0.9}
                strokeDasharray={ring.scale === 1 ? undefined : '2 3'}
              />
            ))}

            {/* Axis spokes from centroid to each corner */}
            <line
              x1={cx}
              y1={cy}
              x2={outerVertices.rel.x}
              y2={outerVertices.rel.y}
              stroke="#2D313C"
              strokeWidth="1"
            />
            <line
              x1={cx}
              y1={cy}
              x2={outerVertices.avl.x}
              y2={outerVertices.avl.y}
              stroke="#2D313C"
              strokeWidth="1"
            />
            <line
              x1={cx}
              y1={cy}
              x2={outerVertices.scl.x}
              y2={outerVertices.scl.y}
              stroke="#2D313C"
              strokeWidth="1"
            />

            {/* Scale ticks on vertical axis */}
            <text
              x={cx + 5}
              y={cy - radius * 0.5 + 3}
              fill="#7A766C"
              fontSize="7.5"
              fontFamily="JetBrains Mono, ui-monospace, monospace"
            >
              50
            </text>
            <text
              x={cx + 5}
              y={cy - radius + 9}
              fill="#8B867B"
              fontSize="7.5"
              fontFamily="JetBrains Mono, ui-monospace, monospace"
            >
              100
            </text>

            {/* Crisp solid circular outer corner markers */}
            <circle
              cx={outerVertices.rel.x}
              cy={outerVertices.rel.y}
              r="3.8"
              fill="#14161B"
              stroke="#1FBAC4"
              strokeWidth="1.6"
            />
            <circle
              cx={outerVertices.avl.x}
              cy={outerVertices.avl.y}
              r="3.8"
              fill="#14161B"
              stroke="#4FB26B"
              strokeWidth="1.6"
            />
            <circle
              cx={outerVertices.scl.x}
              cy={outerVertices.scl.y}
              r="3.8"
              fill="#14161B"
              stroke="#F1AA1C"
              strokeWidth="1.6"
            />

            {/* Crisp solid data polygon (20% fill + 2px crisp stroke, zero blur) */}
            <polygon
              points={plotted.polygonPoints}
              fill={gradeStyle.polygonFill}
              fillOpacity="0.20"
              stroke={gradeStyle.polygonStroke}
              strokeWidth="2"
              strokeLinejoin="round"
            />

            {/* Crisp solid plotted pillar vertex markers */}
            <circle
              cx={plotted.pRel.x}
              cy={plotted.pRel.y}
              r="3.6"
              fill={scoreStrokeHex(rel)}
              stroke="#14161B"
              strokeWidth="1.5"
            />
            <circle
              cx={plotted.pAvl.x}
              cy={plotted.pAvl.y}
              r="3.6"
              fill={scoreStrokeHex(avl)}
              stroke="#14161B"
              strokeWidth="1.5"
            />
            <circle
              cx={plotted.pScl.x}
              cy={plotted.pScl.y}
              r="3.6"
              fill={scoreStrokeHex(scl)}
              stroke="#14161B"
              strokeWidth="1.5"
            />

            {/* Solid matte #14161B Center Overall Grade Medallion */}
            <g>
              <circle
                cx={cx}
                cy={cy}
                r="21"
                fill="#14161B"
                stroke={gradeStyle.stroke}
                strokeWidth="1.75"
              />
              <circle
                cx={cx}
                cy={cy}
                r="17.5"
                fill="none"
                stroke="#2A2E38"
                strokeWidth="0.75"
              />
              <text
                x={cx}
                y={cy - 10}
                textAnchor="middle"
                fill="#8B867B"
                fontSize="6"
                fontWeight="600"
                letterSpacing="1.2"
                fontFamily="Barlow, sans-serif"
              >
                GRADE
              </text>
              <text
                x={cx}
                y={cy + 4}
                textAnchor="middle"
                dominantBaseline="central"
                fill={gradeStyle.stroke}
                fontSize="19"
                fontWeight="700"
                fontFamily="Barlow Condensed, Barlow, sans-serif"
              >
                {telemetry.overallGrade}
              </text>
            </g>

            {/* Corner Labels & Live Numeric Scores */}
            {/* Top: RELIABILITY */}
            <text
              x={cx}
              y={18}
              textAnchor="middle"
              fill="#B8B0A2"
              fontSize="10"
              fontWeight="700"
              letterSpacing="1.5"
              fontFamily="Barlow Condensed, Barlow, sans-serif"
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
              fill="#B8B0A2"
              fontSize="10"
              fontWeight="700"
              letterSpacing="1.5"
              fontFamily="Barlow Condensed, Barlow, sans-serif"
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
              fill="#B8B0A2"
              fontSize="10"
              fontWeight="700"
              letterSpacing="1.5"
              fontFamily="Barlow Condensed, Barlow, sans-serif"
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

        {/* Compact Posture / Maintainability / SPOF Chips */}
        <div className="px-3 pb-3 flex items-center gap-1.5 flex-wrap">
          <div
            className={`flex-1 min-w-0 inline-flex items-center justify-center gap-1.5 rounded-[3px] border px-2 py-1 text-[10.5px] font-medium ${consistency.toneClass}`}
            title={`Consistency posture: ${telemetry.consistencyPosture}`}
          >
            <GitBranch
              className={`w-3 h-3 shrink-0 ${consistency.accentClass}`}
            />
            <span
              className={`font-mono-tech font-bold tracking-tight ${consistency.accentClass}`}
            >
              {consistency.short}
            </span>
            {!isCompact && (
              <span className="text-[9.5px] text-[#B8B0A2] truncate">
                {consistency.detail}
              </span>
            )}
          </div>

          <div
            className="inline-flex items-center justify-center gap-1 rounded-[3px] border border-[#2A2E38] bg-[#1C1F27] px-2 py-1 text-[10.5px]"
            title={`Maintainability score: ${Math.round(maint)}/100`}
          >
            <Wrench className="w-3 h-3 text-[#8B867B] shrink-0" />
            <span className="text-[#8B867B] text-[10px]">Maint</span>
            <span
              className={`font-mono-tech tabular-nums font-bold ${scoreColorClass(maint)}`}
            >
              {Math.round(maint)}
            </span>
          </div>

          <div
            className={`inline-flex items-center justify-center gap-1 rounded-[3px] border px-2 py-1 text-[10.5px] font-mono-tech tabular-nums font-semibold ${
              spofCount === 0
                ? 'bg-[#17231C] border-[#2C4B38] text-[#4FB26B]'
                : 'bg-[#252016] border-[#F1AA1C]/65 text-[#F1AA1C]'
            }`}
            title={
              spofCount === 0
                ? 'No Single Points of Failure detected'
                : `Single Points of Failure (${spofCount}): ${spofLabels.join(', ')}`
            }
          >
            {spofCount === 0 ? (
              <ShieldCheck className="w-3 h-3 text-[#4FB26B] shrink-0" />
            ) : (
              <AlertTriangle className="w-3 h-3 text-[#F1AA1C] shrink-0" />
            )}
            <span>{spofCount === 0 ? '0 SPOF' : `${spofCount} SPOF`}</span>
          </div>
        </div>

        {/* Expanded Exact Telemetry Breakdown + Flat Dual-Line Sparkline */}
        {!isCompact && (
          <div className="px-3 pb-3 pt-2.5 border-t border-[#2A2E38] space-y-2.5 bg-[#121419]">
            <div className="grid grid-cols-2 gap-1.5">
              <MetricCell
                label="Error Rate"
                value={`${telemetry.errorRatePct.toFixed(2)}%`}
                valueClass={
                  telemetry.errorRatePct <= 0.5
                    ? 'text-[#ECE2D0]'
                    : telemetry.errorRatePct <= 3
                      ? 'text-[#F1AA1C]'
                      : 'text-[#DC3C32]'
                }
                icon={<AlertTriangle className="w-3 h-3" />}
              />

              <MetricCell
                label="Durability"
                value={`${telemetry.durabilityPct.toFixed(2)}%`}
                valueClass={
                  telemetry.durabilityPct >= 99
                    ? 'text-[#ECE2D0]'
                    : telemetry.durabilityPct >= 95
                      ? 'text-[#F1AA1C]'
                      : 'text-[#DC3C32]'
                }
                icon={<HardDrive className="w-3 h-3" />}
              />

              <MetricCell
                label="Avail Nines"
                value={telemetry.availabilityNines}
                valueClass={
                  telemetry.availabilityPct >= 99.9
                    ? 'text-[#4FB26B]'
                    : telemetry.availabilityPct >= 99
                      ? 'text-[#ECE2D0]'
                      : telemetry.availabilityPct >= 95
                        ? 'text-[#F1AA1C]'
                        : 'text-[#DC3C32]'
                }
                icon={<ShieldCheck className="w-3 h-3" />}
              />

              <MetricCell
                label="P50 / P99"
                value={`${Math.round(telemetry.p50LatencyMs)}/${Math.round(telemetry.p99LatencyMs)}ms`}
                valueClass={
                  telemetry.p99LatencyMs <= 90
                    ? 'text-[#4FB26B]'
                    : telemetry.p99LatencyMs <= 200
                      ? 'text-[#ECE2D0]'
                      : telemetry.p99LatencyMs <= 400
                        ? 'text-[#F1AA1C]'
                        : 'text-[#DC3C32]'
                }
                icon={<Gauge className="w-3 h-3" />}
              />

              <MetricCell
                label="Cache Hit"
                value={`${telemetry.cacheHitRatePct.toFixed(1)}%`}
                valueClass={
                  telemetry.cacheHitRatePct >= 40
                    ? 'text-[#ECE2D0]'
                    : 'text-[#8B867B]'
                }
                icon={<Zap className="w-3 h-3" />}
              />

              <MetricCell
                label="CDN Offload"
                value={`${telemetry.cdnOffloadPct.toFixed(1)}%`}
                valueClass={
                  telemetry.cdnOffloadPct >= 25
                    ? 'text-[#ECE2D0]'
                    : 'text-[#8B867B]'
                }
                icon={<Layers className="w-3 h-3" />}
              />

              <MetricCell
                label="Chunk Freight"
                value={`${telemetry.chunkedFreightPct.toFixed(1)}%`}
                valueClass={
                  telemetry.chunkedFreightPct >= 40
                    ? 'text-[#ECE2D0]'
                    : 'text-[#8B867B]'
                }
                icon={<Truck className="w-3 h-3" />}
              />

              <MetricCell
                label="Repl. Lag"
                value={`${Math.round(telemetry.replicationLagMs)} ms`}
                valueClass={
                  telemetry.replicationLagMs <= 150
                    ? 'text-[#ECE2D0]'
                    : telemetry.replicationLagMs <= 400
                      ? 'text-[#F1AA1C]'
                      : 'text-[#DC3C32]'
                }
                icon={<Database className="w-3 h-3" />}
              />
            </div>

            <LiveTelemetrySparkline
              history={telemetry.history}
              currentQps={telemetry.deliveredQps}
              currentP99Ms={telemetry.p99LatencyMs}
            />

            {(spofCount > 0 || telemetry.activeFaults > 0) && (
              <div className="rounded-[3px] bg-[#241E14] border border-[#F1AA1C]/55 px-2.5 py-1.5 flex items-start gap-2 text-[10px]">
                <AlertTriangle className="w-3.5 h-3.5 text-[#F1AA1C] shrink-0 mt-0.5" />
                <div className="min-w-0 leading-snug text-[#ECE2D0]">
                  {telemetry.activeFaults > 0 && (
                    <span className="font-semibold text-[#DC3C32] mr-1.5">
                      {telemetry.activeFaults} active fault
                      {telemetry.activeFaults > 1 ? 's' : ''}.
                    </span>
                  )}
                  {spofCount > 0 && (
                    <span>
                      SPOF risk:{' '}
                      <span className="font-mono-tech text-[#F1AA1C]">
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
