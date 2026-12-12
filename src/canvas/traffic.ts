import type { CityEdge, CityNode } from '../types/game';

export const trafficColors = {
  light: { idle: '#8996A6', clear: '#08B650', busy: '#FF9800', slow: '#EF3427', jam: '#A01525', broken: '#A01525' },
  dark: { idle: '#697687', clear: '#31CE70', busy: '#FFAA32', slow: '#FF5545', jam: '#B92943', broken: '#FF6A70' },
};

export type Flow = keyof typeof trafficColors.light;

function severity(load: number): Flow {
  if (load >= 1) return 'jam';
  if (load >= 0.9) return 'slow';
  if (load >= 0.65) return 'busy';
  return 'clear';
}

export function routeTraffic(
  edge: Pick<CityEdge, 'utilization' | 'activePackets' | 'severed'>,
  source: Pick<CityNode, 'status'>,
  target: Pick<CityNode, 'status' | 'loadRatio'>,
): { road: Flow; arrival: Flow } {
  if (edge.severed || source.status === 'down' || target.status === 'down') {
    return { road: 'broken', arrival: 'broken' };
  }
  if (!edge.utilization && !edge.activePackets) return { road: 'idle', arrival: 'idle' };
  const load = Math.max(edge.utilization, source.status === 'degraded' ? 0.9 : 0);
  return {
    road: severity(load),
    arrival: severity(Math.max(load, target.loadRatio, target.status === 'degraded' ? 0.9 : 0)),
  };
}
