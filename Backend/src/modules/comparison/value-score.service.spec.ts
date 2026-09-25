import { ValueScoreService, ValueScoreInput } from './value-score.service';

describe('ValueScoreService (Req 12.6-12.11, 20.2)', () => {
  let service: ValueScoreService;

  beforeEach(() => {
    service = new ValueScoreService();
  });

  const fullInput: ValueScoreInput = {
    price: 2_000_000,
    areaSqm: 40, // 50,000/m² -> best price band
    amenityCount: 8,
    transitDistanceM: 0,
    completenessPresent: 6,
  };

  it('is deterministic: same input + version yields the same score to 2 decimals (Req 12.7)', () => {
    const a = service.compute(fullInput);
    const b = service.compute(fullInput);
    expect(a.score).toBe(b.score);
    expect(a.formulaVersion).toBe(b.formulaVersion);
    // All sub-scores identical.
    expect(a.subScores).toEqual(b.subScores);
  });

  it('awards the maximum score for ideal inputs (Req 12.6)', () => {
    const r = service.compute(fullInput);
    expect(r.score).toBeCloseTo(100, 2);
    expect(r.subScores.priceValue.value).toBeCloseTo(40, 2);
    expect(r.subScores.transit.value).toBeCloseTo(30, 2);
    expect(r.subScores.amenities.value).toBeCloseTo(20, 2);
    expect(r.subScores.completeness.value).toBeCloseTo(10, 2);
  });

  it('keeps the score within [0,100] for poor inputs', () => {
    const poor: ValueScoreInput = {
      price: 100_000_000,
      areaSqm: 40, // very high price/m²
      amenityCount: 0,
      transitDistanceM: 100_000,
      completenessPresent: 0,
    };
    const r = service.compute(poor);
    expect(r.score).toBeGreaterThanOrEqual(0);
    expect(r.score).toBeLessThanOrEqual(100);
  });

  it('exposes weights, formulaVersion, normalization, and inputs (Req 12.8)', () => {
    const r = service.compute(fullInput);
    expect(r.weights).toEqual({ priceValue: 40, transit: 30, amenities: 20, completeness: 10 });
    expect(r.formulaVersion).toBe('vs-1.0.0');
    expect(r.normalization).toBeDefined();
    expect(r.inputs).toEqual(fullInput);
  });

  it('assigns 0 with a reason to a component when its input is missing (Req 12.9)', () => {
    const missing: ValueScoreInput = {
      price: null,
      areaSqm: null,
      amenityCount: null,
      transitDistanceM: null,
      completenessPresent: null,
    };
    const r = service.compute(missing);
    expect(r.score).toBe(0);
    expect(r.subScores.priceValue).toMatchObject({ value: 0, reason: expect.any(String) });
    expect(r.subScores.transit).toMatchObject({ value: 0, reason: expect.any(String) });
    expect(r.subScores.amenities).toMatchObject({ value: 0, reason: expect.any(String) });
    expect(r.subScores.completeness).toMatchObject({ value: 0, reason: expect.any(String) });
  });

  it('rounds sub-scores to 2 decimals (Req 12.7)', () => {
    const r = service.compute({
      price: 4_000_000,
      areaSqm: 33, // ~121,212/m² -> partial
      amenityCount: 3,
      transitDistanceM: 750,
      completenessPresent: 4,
    });
    for (const sub of Object.values(r.subScores)) {
      const decimals = (sub.value.toString().split('.')[1] ?? '').length;
      expect(decimals).toBeLessThanOrEqual(2);
    }
  });
});
