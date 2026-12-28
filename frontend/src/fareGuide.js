// Text content for search engines: per-city rates, example fares and the FAQ. Everything
// is computed from pricing.js, so it stays in sync when rates are re-fitted.
//
// Used in two places: About.jsx renders it in the panel, and scripts/prerender.mjs writes it
// into static HTML (the home page plus one page per city) at build time. Keep this module
// free of browser APIs and non-JS imports: it also runs in Node.
import { ratesForCity, estimateFare, getTimeMultiplier, FEES } from './pricing.js';

export const SITE_URL = 'https://www.waymofares.org';

// Shown next to the rates; bump when pricing.js rates change.
export const RATES_UPDATED = 'December 2026';

// `name` matches the service-area `city` field (and CITIES in App.jsx).
// `rollingOut`: Waymo lists the city as "gradually adding riders"
export const CITY_PAGES = [
  { name: 'San Francisco Bay', slug: 'san-francisco', label: 'San Francisco', state: 'CA',
    region: 'the San Francisco Bay Area', fitted: true },
  { name: 'Los Angeles', slug: 'los-angeles', label: 'Los Angeles', state: 'CA',
    region: 'Los Angeles', fitted: true },
  { name: 'Phoenix', slug: 'phoenix', label: 'Phoenix', state: 'AZ',
    region: 'the Phoenix metro area', fitted: true },
  { name: 'San Diego', slug: 'san-diego', label: 'San Diego', state: 'CA',
    region: 'San Diego', fitted: false },
  { name: 'Dallas', slug: 'dallas', label: 'Dallas', state: 'TX',
    region: 'Dallas', fitted: false },
  { name: 'Miami', slug: 'miami', label: 'Miami', state: 'FL',
    region: 'the Miami area', fitted: false },
  { name: 'Orlando', slug: 'orlando', label: 'Orlando', state: 'FL',
    region: 'Orlando', fitted: false },
  { name: 'Tampa', slug: 'tampa', label: 'Tampa', state: 'FL',
    region: 'Tampa', fitted: false },
  { name: 'Nashville', slug: 'nashville', label: 'Nashville', state: 'TN',
    region: 'Nashville', fitted: false },
  { name: 'Houston', slug: 'houston', label: 'Houston', state: 'TX',
    region: 'Houston', fitted: false },
  { name: 'San Antonio', slug: 'san-antonio', label: 'San Antonio', state: 'TX',
    region: 'San Antonio', fitted: false },
  { name: 'Denver', slug: 'denver', label: 'Denver', state: 'CO',
    region: 'Denver', fitted: false, rollingOut: true },
  { name: 'Las Vegas', slug: 'las-vegas', label: 'Las Vegas', state: 'NV',
    region: 'Las Vegas', fitted: false, rollingOut: true },
];

const listNames = (names) => new Intl.ListFormat('en-US').format(names);
// "San Francisco, Los Angeles, ... and Las Vegas"
export const CITY_LIST = listNames(CITY_PAGES.map((c) => c.label));
const ROLLING_OUT = listNames(CITY_PAGES.filter((c) => c.rollingOut).map((c) => c.label));

// "/los-angeles" or "/los-angeles/" -> the city page, else null
export function cityPageFromPath(pathname) {
  const slug = (pathname || '').replace(/^\/+|\/+$/g, '');
  return CITY_PAGES.find((c) => c.slug === slug) || null;
}

// Example trips priced at the standard time-of-day rate. Durations are typical city
// driving times for the distance, not measured routes.
const EXAMPLE_TRIPS = [
  { miles: 2, minutes: 10 },
  { miles: 5, minutes: 18 },
  { miles: 10, minutes: 28 },
];

const money = (n) => `$${n.toFixed(2)}`;
const STANDARD_TIME = '2026-01-07T12:00'; // a Wednesday noon: the 1.0x multiplier
const PEAK_TIME = '2026-01-07T16:00';     // a Wednesday 4 pm: the afternoon peak

export function cityFares(city) {
  const rates = ratesForCity(city.name);
  return {
    ...city,
    perMile: money(rates.perMile),
    perMinute: money(rates.perMinute),
    // % more on weekday afternoons (3-6 pm); some cities have their own peak
    peakPct: Math.round((getTimeMultiplier(PEAK_TIME, city.name).multiplier - 1) * 100),
    examples: EXAMPLE_TRIPS.map(({ miles, minutes }) => {
      const f = estimateFare(miles, minutes, STANDARD_TIME, city.name);
      return { miles, minutes, low: money(f.low), high: money(f.high), estimate: money(f.estimate) };
    }),
  };
}

export const ALL_CITY_FARES = CITY_PAGES.map(cityFares);

export const BOOKING_FEE = money(FEES.bookingFee);

// "about 30% more on weekdays 3-6 pm (about 90% in Los Angeles)": the usual afternoon peak,
// plus any city whose peak differs from it.
const USUAL_PEAK = Math.round((getTimeMultiplier(PEAK_TIME).multiplier - 1) * 100);
const ODD_PEAKS = ALL_CITY_FARES.filter((c) => c.peakPct !== USUAL_PEAK);
const PEAK_EXCEPTIONS = ODD_PEAKS.map((c) => `about ${c.peakPct}% in ${c.label}`).join(', ');
export const PEAK_NOTE = `about ${USUAL_PEAK}% more on weekdays 3–6 pm` +
  (PEAK_EXCEPTIONS ? ` (${PEAK_EXCEPTIONS})` : '');
export const MINIMUM_FARE = money(FEES.minimumFare);

export const GENERAL_FAQ = [
  {
    q: 'How much does a Waymo ride cost?',
    a: `Most Waymo rides cost about $7 to $30. The fare is a per-mile rate plus a per-minute rate, adjusted for time of day, plus a ${BOOKING_FEE} booking fee, with a ${MINIMUM_FARE} minimum. A 5-mile trip runs roughly ${ALL_CITY_FARES[0].examples[1].low} to ${ALL_CITY_FARES[0].examples[1].high} in San Francisco.`,
  },
  {
    q: 'Is Waymo cheaper than Uber or Lyft?',
    a: 'Usually not. Reported Waymo fares tend to be similar to or somewhat higher than UberX and Lyft for the same trip, but Waymo has no tip and its prices swing less with demand. Compare the estimate here with your rideshare app before you book.',
  },
  {
    q: 'Does Waymo have surge pricing?',
    a: `Waymo prices vary with demand and time of day. Reported fares are highest on weekday afternoons from 3 to 6 pm (about ${USUAL_PEAK}% more${PEAK_EXCEPTIONS ? `; ${PEAK_EXCEPTIONS}` : ''}), slightly higher during the weekday morning commute, and lowest at night, from 10 pm to 5 am (about 15% less).`,
  },
  {
    q: 'Do you tip a Waymo?',
    a: 'No. There is no driver, and the Waymo app has no tipping option. The price shown in the app is what you pay.',
  },
  {
    q: 'Is this the official Waymo price?',
    a: 'No. Waymo does not publish its pricing formula, so these estimates come from rates fitted to fares riders have reported. The Waymo app shows the real price before you book.',
  },
  {
    q: 'Where does Waymo operate?',
    a: `Waymo offers rides in ${CITY_LIST}. ${ROLLING_OUT} are still adding riders gradually. In Austin and Atlanta, Waymo rides are only available through Uber, so they are not on this map. The map shows each service area; search an address to see whether it is inside one.`,
  },
  {
    q: 'What if my address is outside the service area?',
    a: 'The map draws a dashed line to the nearest edge of the service area and shows the distance in miles, so you know how far to go for a pickup.',
  },
  {
    q: 'Can I report what I paid?',
    a: 'Yes. After you get an estimate, enter the fare you actually paid. Reports are used to check and re-fit the rates.',
  },
];

export function cityFaq(city) {
  const c = cityFares(city);
  const [short, mid, long] = c.examples;
  return [
    {
      q: `How much does a Waymo cost in ${c.label}?`,
      a: `A Waymo ride in ${c.label} costs about ${c.perMile} per mile plus ${c.perMinute} per minute, plus a ${BOOKING_FEE} booking fee (${MINIMUM_FARE} minimum). At standard times a ${short.miles}-mile trip is about ${short.estimate}, a ${mid.miles}-mile trip about ${mid.estimate} and a ${long.miles}-mile trip about ${long.estimate}.`,
    },
    {
      q: `When is Waymo cheapest in ${c.label}?`,
      a: `Night, from 10 pm to 5 am, is about 15% cheaper, and early morning (5 to 7 am) about 10% cheaper. Weekday afternoons from 3 to 6 pm cost about ${c.peakPct}% more.`,
    },
    {
      q: `How accurate are these ${c.label} estimates?`,
      a: c.fitted
        ? `The ${c.label} rates are fitted to fares riders reported in ${c.region}. Most real fares land within about 15% of the estimate, which is the range shown.`
        : `There isn't enough ${c.label} ride data yet, so these rates are the average of San Francisco, Los Angeles and Phoenix. Reporting what you paid helps fit ${c.label}'s own rates.`,
    },
  ];
}
