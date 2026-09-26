import { describe, expect, it } from 'vitest';
import { accuracyText, forecastText, measurableFrom, outcome, platformOf, formatLabel, slotDate } from './slots';

describe('slots', () => {
  it('reads a forecast the way people say it', () => {
    expect(forecastText(180000, 260000)).toBe('180K–260K views');
    expect(forecastText(1_200_000, 2_000_000)).toBe('1.2M–2M views');
    expect(formatLabel('youtube_short')).toBe('YouTube Short');
    expect(platformOf('instagram_story')).toBe('instagram');
    expect(slotDate('2026-11-14')).toBe('Sat 14 Nov');
  });
  it('measures at 7 days old', () => {
    expect(measurableFrom('2026-11-14')).toBe('2026-11-21');
    expect(measurableFrom('2026-12-28')).toBe('2027-01-04');
  });
  it('places the actual against the forecast', () => {
    const f = { forecast_low: 100, forecast_high: 200 };
    expect(outcome({ ...f, actual_views: 150 })).toBe('in_range');
    expect(outcome({ ...f, actual_views: 100 })).toBe('in_range');
    expect(outcome({ ...f, actual_views: 250 })).toBe('above');
    expect(outcome({ ...f, actual_views: 20 })).toBe('below');
    expect(outcome({ ...f, actual_views: null })).toBeNull();
  });
  it('says nothing about accuracy until there is history', () => {
    expect(accuracyText({ measured: 0, in_range: 0, above: 0, below: 0, verified: 0 })).toBeNull();
    expect(accuracyText({ measured: 9, in_range: 7, above: 1, below: 1, verified: 4 })).toBe('7 of 9 forecasts landed in range');
    expect(accuracyText({ measured: 1, in_range: 1, above: 0, below: 0, verified: 0 })).toBe('1 of 1 forecast landed in range');
  });
});
