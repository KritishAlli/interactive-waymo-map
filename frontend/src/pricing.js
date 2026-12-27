// Fare estimation for a Waymo trip. This is the only copy of the pricing logic: it runs in
// the browser so estimates never wait on the (free-tier, slow to wake) backend, and fare
// reports send its estimate to the backend to be stored next to what the user paid.
//
// Waymo does not publish its pricing formula. Per-city rates are least-squares fits
// (coefficients constrained >= 0) to the crowdsourced rides behind the Waymo Price Tracker
// (https://waymo-pricing.streamlit.app, data: github.com/EwoutH/Waymo-pricing), using the
// tracker's outlier filters: 113 rides, mostly 2024, as of Nov 2026. Tune rates here.
//
// There is no base fare: a trip is (distance + time) x the time-of-day multiplier + the
// booking fee, at least the minimum fare. Rates are fitted to that exact model, with each
// ride's multiplier from getTimeMultiplier applied, night rides included. Re-fit whenever
// the multipliers change.
//
// Prices differ a lot by city: Phoenix rides average ~$17 against ~$25 in SF and LA, so
// one formula for all cities was off by several dollars. Phoenix fares barely grow with
// distance, which a model with no base fare can't capture well (R² ~0): expect short
// Phoenix trips to be underestimated and long ones overestimated. Re-fit when more rides
// are reported.
//
// Los Angeles is fitted to the tracker's 24 LA rides plus this site's 12 fare reports
// (Nov 2026, all from pickups near UCLA). The site reports looked like a price drop until
// afternoon ones came in: the same trips cost ~$20 at night or in the morning and $38-44
// on a weekday afternoon, in line with tracker rides. LA fares follow trip time more than
// distance, hence the low per-mile rate. Off-peak LA reports were ~$20 regardless of
// distance, which this model can't capture: short off-peak trips are underestimated and
// long ones overestimated.
//
// LA off-peak: with one 1.3x peak for every city, the fit above (0.32/mi, 0.65/min)
// overestimated off-peak site reports by $8 on average ($34 for 13-14 mile trips that cost
// ~$20.50). The site reports are current pricing and the tracker's are 2024-25, so LA's
// standard rates are those fitted rates x 0.68 (the factor that best fits the 6 off-peak
// reports: average error $4.51 instead of $7.96) and its afternoon peak is 1.3 / 0.68 = 1.9x,
// which leaves afternoon estimates unchanged. That fits the ~2x afternoon swing in the site
// reports. Older off-peak tracker rides in LA are now underestimated.
export const CITY_RATES = {
  //                    $/mile  $/minute  weekday 3-6 pm     fit: n, R², mean abs error
  "San Francisco Bay": { perMile: 1.52, perMinute: 0.57 },                    // n=51, R² 0.47, MAE $5.53
  "Los Angeles":       { perMile: 0.22, perMinute: 0.44, afternoonPeak: 1.9 }, // see above
  "Phoenix":           { perMile: 1.03, perMinute: 0.33 },                    // n=38, R² -0.11, MAE $4.05
};

const AFTERNOON_PEAK = 1.3; // unless a city sets its own afternoonPeak

// Cities with no ride data yet (Dallas, San Diego, new areas): the average of the three
// fitted cities. A guess until rides from those cities are reported.
export const DEFAULT_RATES = { perMile: 0.96, perMinute: 0.52 };

export const FEES = {
  bookingFee: 2.50,    // flat fee added after the time-of-day multiplier ($)
  minimumFare: 6.50,   // no trip costs less than this ($)
  rangeSpread: 0.15,   // low/high = estimate -/+ 15%; the middle half of tracker rides
                       // landed within about -16%/+12% of their city's fit
};

export function ratesForCity(city) {
  return CITY_RATES[city] || DEFAULT_RATES;
}

// departAt is a wall-clock "YYYY-MM-DDTHH:mm" string in the trip's local time; city picks
// that city's afternoon peak, if it has its own. Returns { multiplier, label } for that
// day/hour.
//
// Time of day is the main adjustment. Against each city's distance + duration fit, tracker
// rides cost ~0.90x at midday, ~1.11x from 3-7 pm and ~0.85x from 10 pm-5 am. This site's
// LA reports show a much bigger swing: the same trips cost ~$20 on a weekday night or
// morning and $38-44 on a Monday/Tuesday afternoon (Nov 2026), but that is 6 afternoon
// reports from one neighborhood.
//
// The multipliers were chosen by re-fitting the city rates under each candidate and
// keeping what fit best across all three cities: the afternoon peak starts at 3 pm (the
// expensive LA reports were at 3:25-4:25 pm), is weekday-only (applying it on weekends or
// raising it to 1.4x made SF fit worse) and is 1.3x; the 0.85x night rate improved every
// city's fit. Overall weekend rides cost the same as weekday ones. Obi's rideshare
// reports (SF, 2025-26) also put the low point around 5-6 am and show only a small
// morning bump.
export function getTimeMultiplier(departAt, city) {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(departAt || "");
  if (!match) return { multiplier: 1.0, label: "Standard" };

  const [, y, m, d, h] = match.map(Number);
  const day = new Date(y, m - 1, d).getDay(); // 0 = Sunday ... 6 = Saturday
  const hour = h;
  const isWeekday = day >= 1 && day <= 5;

  if (isWeekday && hour >= 15 && hour < 18) {
    return { multiplier: ratesForCity(city).afternoonPeak || AFTERNOON_PEAK, label: "Afternoon peak" };
  }
  if (isWeekday && hour >= 7 && hour < 9) {
    return { multiplier: 1.1, label: "Morning commute" };
  }
  if (hour >= 5 && hour < 7) {
    return { multiplier: 0.9, label: "Early morning" };
  }
  if (hour >= 22 || hour < 5) {
    return { multiplier: 0.85, label: "Night" };
  }
  return { multiplier: 1.0, label: "Standard" };
}

const round2 = (n) => Math.round(n * 100) / 100;

// city is the service-area name from service-areas.json (e.g. "Phoenix"); unknown or
// missing cities use DEFAULT_RATES.
export function estimateFare(distanceMiles, durationMinutes, departAt, city) {
  const rates = ratesForCity(city);
  const { multiplier, label } = getTimeMultiplier(departAt, city);

  // The time-of-day multiplier scales distance and time; the booking fee is flat. The
  // breakdown shows the scaled amounts, plus a minimum-fare top-up when one applies, so
  // its lines always add up to the estimate.
  const distanceCost = round2(rates.perMile * distanceMiles * multiplier);
  const timeCost = round2(rates.perMinute * durationMinutes * multiplier);
  const fare = round2(distanceCost + timeCost + FEES.bookingFee);
  const estimate = Math.max(FEES.minimumFare, fare);

  return {
    estimate,
    low: round2(Math.max(FEES.minimumFare, estimate * (1 - FEES.rangeSpread))),
    high: round2(estimate * (1 + FEES.rangeSpread)),
    multiplier,
    timeLabel: label,
    breakdown: {
      distance: distanceCost,
      time: timeCost,
      bookingFee: FEES.bookingFee,
      minimumFareTopUp: round2(estimate - fare), // 0 unless the minimum fare applies
    },
  };
}
