import { beforeEach, describe, expect, it } from 'vitest';
import { chartReduce, useChart, type ChartPhase } from './chartFlow';

const run = (start: ChartPhase, ...events: Parameters<typeof chartReduce>[1][]) => events.reduce(chartReduce, start);

describe('chart flow at sea', () => {
  it('opens from closed', () => expect(run('closed', 'open')).toBe('open'));
  it('Escape and Cancel both close the open form and leave nothing created', () => {
    expect(run('closed', 'open', 'cancel')).toBe('closed');
  });
  it('confirm starts creating, done closes it', () => {
    expect(run('closed', 'open', 'confirm')).toBe('creating');
    expect(run('closed', 'open', 'confirm', 'done')).toBe('closed');
  });
  it('a failed creation goes back to the open form', () => {
    expect(run('closed', 'open', 'confirm', 'fail')).toBe('open');
  });
  it('cancel is ignored while the island is being created', () => {
    expect(run('closed', 'open', 'confirm', 'cancel')).toBe('creating');
  });
  it('ignores events that make no sense', () => {
    expect(run('closed', 'confirm')).toBe('closed');
    expect(run('closed', 'done')).toBe('closed');
    expect(run('closed', 'cancel')).toBe('closed');
    expect(run('open', 'open')).toBe('open');
    expect(run('creating', 'open')).toBe('creating');
  });
});

describe('useChart store', () => {
  beforeEach(() => useChart.setState({ phase: 'closed' }));
  it('follows the reducer', () => {
    useChart.getState().dispatch('open');
    expect(useChart.getState().phase).toBe('open');
    useChart.getState().dispatch('cancel');
    expect(useChart.getState().phase).toBe('closed');
  });
});
