import { Injectable } from '@nestjs/common';

/**
 * Inputs to the Value_Score computation for a single listing. All values are
 * plain numbers gathered by the caller (price, area, amenity count, completeness
 * signals, nearest transit distance). Keeping this pure makes the score fully
 * deterministic and unit-testable (Req 12.7, 12.10, 20.2).
 */
export interface ValueScoreInput {
  price: number | null;
  areaSqm: number | null;
  amenityCount: number | null;
  /** Distance in meters to the nearest transit station, or null if unknown. */
  transitDistanceM: number | null;
  /** Number of the completeness signals present (0..COMPLETENESS_SIGNALS). */
  completenessPresent: number | null;
}

export interface SubScore {
  value: number; // rounded to 2 decimals
  weight: number;
  reason?: string; // present when the component could not be scored (input missing)
}

export interface ValueScoreResult {
  score: number; // 0..100, 2 decimals
  formulaVersion: string;
  weights: Record<string, number>;
  subScores: {
    priceValue: SubScore;
    transit: SubScore;
    amenities: SubScore;
    completeness: SubScore;
  };
  normalization: Record<string, unknown>;
  inputs: ValueScoreInput;
}

// Fixed weights (Req 12.6). Sum = 100.
const WEIGHT_PRICE = 40;
const WEIGHT_TRANSIT = 30;
const WEIGHT_AMENITIES = 20;
const WEIGHT_COMPLETENESS = 10;

// Declared normalization reference values, versioned (Req 12.8, Assumption 6).
const FORMULA_VERSION = 'vs-1.0.0';
const NORM = {
  // price-per-sqm reference band (THB/m²): <= good gets full marks, >= poor gets 0.
  pricePerSqmGood: 50_000,
  pricePerSqmPoor: 250_000,
  // transit distance band (meters): 0m full, >= far gets 0.
  transitFarM: 2_000,
  // amenities reference: this many amenities gives full marks.
  amenitiesForFull: 8,
  // completeness signals considered (title, price, area, address, coords, image, etc.)
  completenessSignals: 6,
};

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function clamp01(n: number): number {
  return Math.max(0, Math.min(1, n));
}

/**
 * Deterministic, versioned Value_Score in [0,100] (Req 12.6-12.11, 20.2).
 * Components: price value (40), transit distance (30), amenities (20),
 * completeness (10). Missing inputs yield a 0 sub-score with a reason (Req 12.9).
 * No AI/ML/personalization (Req 12.10, 20.2).
 */
@Injectable()
export class ValueScoreService {
  get formulaVersion(): string {
    return FORMULA_VERSION;
  }

  get weights(): Record<string, number> {
    return {
      priceValue: WEIGHT_PRICE,
      transit: WEIGHT_TRANSIT,
      amenities: WEIGHT_AMENITIES,
      completeness: WEIGHT_COMPLETENESS,
    };
  }

  get normalization(): Record<string, unknown> {
    return { ...NORM };
  }

  compute(input: ValueScoreInput): ValueScoreResult {
    const priceValue = this.scorePrice(input);
    const transit = this.scoreTransit(input);
    const amenities = this.scoreAmenities(input);
    const completeness = this.scoreCompleteness(input);

    const total = priceValue.value + transit.value + amenities.value + completeness.value;

    return {
      score: round2(total),
      formulaVersion: FORMULA_VERSION,
      weights: this.weights,
      subScores: { priceValue, transit, amenities, completeness },
      normalization: this.normalization,
      inputs: input,
    };
  }

  /** Cheaper price-per-m² scores higher within the reference band (Req 12.6). */
  private scorePrice(input: ValueScoreInput): SubScore {
    if (input.price === null || input.areaSqm === null || input.areaSqm <= 0) {
      return { value: 0, weight: WEIGHT_PRICE, reason: 'price or area unavailable' }; // Req 12.9
    }
    const pricePerSqm = input.price / input.areaSqm;
    // Linear: good -> 1, poor -> 0.
    const ratio = clamp01(
      (NORM.pricePerSqmPoor - pricePerSqm) / (NORM.pricePerSqmPoor - NORM.pricePerSqmGood),
    );
    return { value: round2(ratio * WEIGHT_PRICE), weight: WEIGHT_PRICE };
  }

  /** Closer transit scores higher (Req 12.6). */
  private scoreTransit(input: ValueScoreInput): SubScore {
    if (input.transitDistanceM === null) {
      return { value: 0, weight: WEIGHT_TRANSIT, reason: 'transit distance unavailable' }; // Req 12.9
    }
    const ratio = clamp01((NORM.transitFarM - input.transitDistanceM) / NORM.transitFarM);
    return { value: round2(ratio * WEIGHT_TRANSIT), weight: WEIGHT_TRANSIT };
  }

  /** More amenities score higher, capped at the reference count (Req 12.6). */
  private scoreAmenities(input: ValueScoreInput): SubScore {
    if (input.amenityCount === null) {
      return { value: 0, weight: WEIGHT_AMENITIES, reason: 'amenities unavailable' }; // Req 12.9
    }
    const ratio = clamp01(input.amenityCount / NORM.amenitiesForFull);
    return { value: round2(ratio * WEIGHT_AMENITIES), weight: WEIGHT_AMENITIES };
  }

  /** Listing completeness proportion (Req 12.6). */
  private scoreCompleteness(input: ValueScoreInput): SubScore {
    if (input.completenessPresent === null) {
      return { value: 0, weight: WEIGHT_COMPLETENESS, reason: 'completeness unavailable' }; // Req 12.9
    }
    const ratio = clamp01(input.completenessPresent / NORM.completenessSignals);
    return { value: round2(ratio * WEIGHT_COMPLETENESS), weight: WEIGHT_COMPLETENESS };
  }
}
