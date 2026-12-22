// The ability chart's axis and shading. Its labels lost their first digit
// ("8%" for 88%), and the shading filled from the middle of the scale rather
// than down from the line, so a learner under 50% got a block hanging above it.
import { describe, it, expect, vi } from 'vitest';
import { render } from '@testing-library/react';

const drawn = {};
vi.mock('recharts', () => {
  const Box = ({ children }) => <div>{children}</div>;
  const keep = (name) => (props) => { drawn[name] = props; return props.children ? <div>{props.children}</div> : null; };
  return {
    ResponsiveContainer: Box, AreaChart: keep('chart'), Area: keep('area'), YAxis: keep('yAxis'),
    XAxis: () => null, CartesianGrid: () => null, Tooltip: () => null, ReferenceLine: () => null,
  };
});

const { default: ThetaVelocityChart } = await import('./ThetaVelocityChart');

describe('ThetaVelocityChart', () => {
  it('shades down from the line to the foot of the chart, with room for the labels', () => {
    render(<ThetaVelocityChart history={[{ date: '2026-12-20', theta: -1.2 }, { date: '2026-12-21', theta: -0.8 }]} />);
    expect(drawn.area.baseValue).toBe(drawn.yAxis.domain[0]);
    expect(drawn.area.baseValue).toBeLessThan(-1.2);
    expect(drawn.chart.margin.left).toBeGreaterThanOrEqual(0);
  });
});
