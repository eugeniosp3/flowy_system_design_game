import { describe, expect, it } from 'vitest';
import { routeTraffic } from './traffic';

const source = { status: 'healthy' } as const;
const target = { ...source, loadRatio: 0.2 };
const edge = { activePackets: 0, utilization: 0.2 };

describe('Traffic map', () => {
  it.each([
    [0, 'idle'], [0.01, 'clear'], [0.649, 'clear'], [0.65, 'busy'],
    [0.899, 'busy'], [0.9, 'slow'], [1, 'jam'],
  ] as const)('colors a route at %s utilization', (utilization, expected) => {
    expect(routeTraffic({ ...edge, utilization }, source, target)).toEqual({ road: expected, arrival: expected });
  });

  it('distinguishes pressure at the destination from pressure on the link', () => {
    expect(routeTraffic(edge, source, { ...target, loadRatio: 1.2 })).toEqual({ road: 'clear', arrival: 'jam' });
    expect(routeTraffic(edge, source, { ...target, status: 'degraded' })).toEqual({ road: 'clear', arrival: 'slow' });
  });

  it('shows outages even when no requests are moving', () => {
    const idle = { activePackets: 0, utilization: 0 };
    const broken = { road: 'broken', arrival: 'broken' };
    expect(routeTraffic({ ...idle, severed: true }, source, target)).toEqual(broken);
    expect(routeTraffic(idle, { status: 'down' }, target)).toEqual(broken);
    expect(routeTraffic(idle, source, { ...target, status: 'down' })).toEqual(broken);
  });
});
