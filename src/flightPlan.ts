import { AIRPORTS, AIRPORT_BY_CODE, type Airport } from "./airports";
import type { Settings } from "./store";

export type FlightType = "dual_local" | "dual_xc" | "solo_local" | "solo_xc";
export type FlightRules = "VFR" | "IFR";

export type FlightStop = { code: string; groundMinutes: number };

/**
 * Per-flight planning numbers are optional: null means "follow 設定".
 */
export type FlightLike = {
  flightType: FlightType;
  flightRules: FlightRules;
  isNight: boolean;
  startAirport: string;
  stops: FlightStop[];
  legOverrides: (number | null)[];
  rentalStart: string;
  rentalEnd: string;
  cruiseSpeedKt: number | null;
  prepMinutes: number | null;
  finalParkMinutes: number | null;
  driveMinutes: number | null;
  wakeBufferMinutes: number | null;
};

/** Planning numbers after applying settings defaults. */
export type ResolvedNumbers = {
  cruiseSpeedKt: number;
  prepMinutes: number;
  finalParkMinutes: number;
  wakeBufferMinutes: number;
};

export function resolveNumbers(flight: FlightLike, settings: Settings): ResolvedNumbers {
  return {
    cruiseSpeedKt: flight.cruiseSpeedKt ?? settings.cruiseSpeedKt,
    prepMinutes: flight.prepMinutes ?? settings.prepMinutes,
    finalParkMinutes: flight.finalParkMinutes ?? settings.finalParkMinutes,
    wakeBufferMinutes: flight.wakeBufferMinutes ?? settings.wakeBufferMinutes,
  };
}

/** Auto drive time from the settings rule (before / after the cutoff time). */
export function autoDriveMinutes(rentalStart: Date, settings: Settings): number {
  const [h, m] = settings.driveCutoff.split(":").map((v) => Number.parseInt(v, 10));
  const cutoff = (Number.isFinite(h) ? (h as number) : 10) * 60 + (Number.isFinite(m) ? (m as number) : 30);
  const startLocal = rentalStart.getHours() * 60 + rentalStart.getMinutes();
  return startLocal < cutoff ? settings.driveEarlyMinutes : settings.driveLateMinutes;
}

export type FlightRecord = FlightLike & { id: number; notes: string };

export const FLIGHT_TYPE_LABELS: Record<FlightType, string> = {
  dual_local: "Dual Local",
  dual_xc: "Dual Cross-Country",
  solo_local: "Solo Local",
  solo_xc: "Solo Cross-Country",
};

// Air Fleet Training Systems (KCDW) rental weather minimums, shown only when
// the Air Fleet preset is on. They must prevail for the entire route and duration.
export const WEATHER_MINIMUMS: Record<
  FlightType,
  { ceiling: string; visibility: string; winds: string }
> = {
  dual_local: {
    ceiling: "由 acting chief instructor 決定",
    visibility: "由 acting chief instructor 決定",
    winds: "由 acting chief instructor 決定",
  },
  dual_xc: {
    ceiling: "由 acting chief instructor 決定",
    visibility: "由 acting chief instructor 決定",
    winds: "由 acting chief instructor 決定",
  },
  solo_local: {
    ceiling: "≥ 3,000 ft",
    visibility: "≥ 7 miles",
    winds: "≤ 15 kt，crosswind component ≤ 10 kt",
  },
  solo_xc: {
    ceiling: "≥ 5,000 ft",
    visibility: "≥ 7 miles",
    winds: "≤ 15 kt，且不超過飛機 maximum demonstrated crosswind component",
  },
};

export function airportLabel(code: string): string {
  const airport = AIRPORT_BY_CODE.get(code.toUpperCase());
  if (!airport) return code.toUpperCase();
  return `${airport.code} · ${airport.city}, ${airport.state}`;
}

export function airportName(code: string): string | null {
  return AIRPORT_BY_CODE.get(code.toUpperCase())?.name ?? null;
}

const POPULAR_CODES = ["KMSV", "KOXC", "KPOU", "KDXR", "KMGJ", "KSWF", "KFRG", "KHPN"];

export function searchAirports(query: string): Airport[] {
  const q = query.trim().toUpperCase();
  if (!q) {
    return POPULAR_CODES.map((code) => AIRPORT_BY_CODE.get(code)).filter(
      (a): a is Airport => a !== undefined,
    );
  }
  const scored: { airport: Airport; score: number }[] = [];
  for (const airport of AIRPORTS) {
    let score = -1;
    if (airport.code === q) score = 0;
    else if (airport.code.startsWith(q)) score = 1;
    else if (airport.city.toUpperCase().startsWith(q)) score = 2;
    else if (airport.name.toUpperCase().includes(q)) score = 3;
    else if (airport.city.toUpperCase().includes(q)) score = 4;
    if (score >= 0) scored.push({ airport, score });
  }
  // AIRPORTS is sorted by distance from KCDW (data origin), so ties stay nearest-first.
  scored.sort((a, b) => a.score - b.score);
  return scored.slice(0, 8).map((entry) => entry.airport);
}

export function distanceNm(fromCode: string, toCode: string): number | null {
  const from = AIRPORT_BY_CODE.get(fromCode.toUpperCase());
  const to = AIRPORT_BY_CODE.get(toCode.toUpperCase());
  if (!from || !to) return null;
  const rad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = rad(to.lat - from.lat);
  const dLon = rad(to.lon - from.lon);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(from.lat)) * Math.cos(rad(to.lat)) * Math.sin(dLon / 2) ** 2;
  return 3440.065 * 2 * Math.asin(Math.sqrt(h));
}

export type PlannedLeg = {
  from: string;
  to: string;
  distanceNm: number | null;
  /** Minutes from wheels-up to parked at the destination. */
  minutes: number;
  /** Auto estimate before any manual override; null when unknown/local. */
  estimatedMinutes: number | null;
  override: number | null;
  depart: Date;
  arrive: Date;
  /** Latest wheels-up that still parks by rental end. */
  latestDepart: Date;
  isFinal: boolean;
  isLocal: boolean;
};

export type FlightPlan = {
  driveMinutes: number;
  driveIsAuto: boolean;
  wake: Date;
  leaveHome: Date;
  arriveAirport: Date;
  takeoff: Date;
  legs: PlannedLeg[];
  parked: Date;
  rentalEnd: Date;
  bufferMinutes: number;
  totalFlightMinutes: number;
  totalGroundMinutes: number;
  hasUnknownLeg: boolean;
};

const addMinutes = (date: Date, minutes: number) =>
  new Date(date.getTime() + minutes * 60000);

function round5(minutes: number): number {
  return Math.max(15, Math.round(minutes / 5) * 5);
}

/**
 * Timeline assumptions (defaults live in 設定, each flight can override):
 * - Arrive at the start airport at rental start; prepMinutes until wheels-up.
 * - Each leg: great-circle distance / cruise TAS + 10 min for climb,
 *   descent and pattern, rounded to 5 min. The final leg back to the start
 *   airport instead adds finalParkMinutes (last reporting point until
 *   parked). A manual per-leg override replaces the estimate.
 * - Ground time at a stop includes turnaround and the next start/taxi.
 * - Drive home → start airport: settings rule (before/after cutoff),
 *   overridable per flight. Wake = leave home − wake-to-door.
 */
export function planFlight(flight: FlightLike, settings: Settings): FlightPlan {
  const n = resolveNumbers(flight, settings);
  const rentalStart = new Date(flight.rentalStart);
  const rentalEnd = new Date(flight.rentalEnd);
  const driveMinutes = flight.driveMinutes ?? autoDriveMinutes(rentalStart, settings);
  const leaveHome = addMinutes(rentalStart, -driveMinutes);
  const wake = addMinutes(leaveHome, -n.wakeBufferMinutes);
  const takeoff = addMinutes(rentalStart, n.prepMinutes);

  const route = [
    flight.startAirport.toUpperCase(),
    ...flight.stops.map((stop) => stop.code.toUpperCase()),
    flight.startAirport.toUpperCase(),
  ];
  const isLocal = flight.stops.length === 0;
  const legCount = route.length - 1;

  const legMinutes: number[] = [];
  const legEstimates: (number | null)[] = [];
  const legDistances: (number | null)[] = [];
  for (let i = 0; i < legCount; i++) {
    const from = route[i] ?? flight.startAirport;
    const to = route[i + 1] ?? flight.startAirport;
    const override = flight.legOverrides[i] ?? null;
    if (isLocal) {
      legDistances.push(null);
      legEstimates.push(null);
      legMinutes.push(override ?? 60);
      continue;
    }
    const dist = distanceNm(from, to);
    legDistances.push(dist);
    const isFinal = i === legCount - 1;
    const estimate =
      dist === null
        ? null
        : round5(
            (dist / n.cruiseSpeedKt) * 60 +
              (isFinal ? n.finalParkMinutes : 10),
          );
    legEstimates.push(estimate);
    legMinutes.push(override ?? estimate ?? 60);
  }

  const legs: PlannedLeg[] = [];
  let cursor = takeoff;
  for (let i = 0; i < legCount; i++) {
    const minutes = legMinutes[i] ?? 60;
    const depart = cursor;
    const arrive = addMinutes(depart, minutes);
    // Remaining time after this leg departs: this leg + later grounds/legs.
    let remaining = minutes;
    for (let j = i; j < flight.stops.length; j++) {
      remaining += flight.stops[j]?.groundMinutes ?? 0;
      remaining += legMinutes[j + 1] ?? 0;
    }
    legs.push({
      from: route[i] ?? flight.startAirport,
      to: route[i + 1] ?? flight.startAirport,
      distanceNm: legDistances[i] ?? null,
      minutes,
      estimatedMinutes: legEstimates[i] ?? null,
      override: flight.legOverrides[i] ?? null,
      depart,
      arrive,
      latestDepart: addMinutes(rentalEnd, -remaining),
      isFinal: i === legCount - 1,
      isLocal,
    });
    const ground = flight.stops[i]?.groundMinutes ?? 0;
    cursor = addMinutes(arrive, ground);
  }

  const parked = legs[legs.length - 1]?.arrive ?? takeoff;
  return {
    driveMinutes,
    driveIsAuto: flight.driveMinutes === null,
    wake,
    leaveHome,
    arriveAirport: rentalStart,
    takeoff,
    legs,
    parked,
    rentalEnd,
    bufferMinutes: Math.round((rentalEnd.getTime() - parked.getTime()) / 60000),
    totalFlightMinutes: legMinutes.reduce((sum, m) => sum + m, 0),
    totalGroundMinutes: flight.stops.reduce((sum, s) => sum + s.groundMinutes, 0),
    hasUnknownLeg: legEstimates.some(
      (estimate, i) => estimate === null && !isLocal && (flight.legOverrides[i] ?? null) === null,
    ),
  };
}

export function routeLabel(flight: FlightLike): string {
  const codes = [
    flight.startAirport.toUpperCase(),
    ...flight.stops.map((stop) => stop.code.toUpperCase()),
    flight.startAirport.toUpperCase(),
  ];
  return codes.join(" → ");
}

export function fuelNote(flight: FlightLike, legMinutes: number, airFleet: boolean): string {
  if (flight.flightRules === "IFR") {
    return `油量：目的地 + alternate + 45 分鐘（本腿約 ${legMinutes} 分鐘）`;
  }
  if (airFleet) {
    const reserve = flight.isNight ? 60 : 45;
    return `油量至少可飛 ${legMinutes + reserve} 分鐘（含 ${reserve} 分鐘備用，Air Fleet 規定）`;
  }
  const reserve = flight.isNight ? 45 : 30;
  return `油量至少可飛 ${legMinutes + reserve} 分鐘（含 ${reserve} 分鐘備用，FAR 91.151 最低要求）`;
}
