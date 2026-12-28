// Intro, rates by city, example fares and FAQ at the bottom of the panel. Plain text so
// search engines have something to index besides the map. The content comes from
// fareGuide.js, which scripts/prerender.mjs also writes into the static HTML; keep the two
// renderings in step.
import {
  ALL_CITY_FARES, GENERAL_FAQ, cityFaq, cityFares, RATES_UPDATED, BOOKING_FEE, MINIMUM_FARE, PEAK_NOTE,
} from './fareGuide.js';

// city: an entry of CITY_PAGES on a city page (/los-angeles), else null
export default function About({ city }) {
  const featured = city ? cityFares(city) : null;
  const faq = city ? [...cityFaq(city), ...GENERAL_FAQ] : GENERAL_FAQ;

  return (
    <section className="about" aria-labelledby="about-title">
      <h2 className="section-title" id="about-title">
        {featured ? `Waymo fares in ${featured.label}` : 'Waymo fares'}
      </h2>
      <p>
        {featured
          ? `Waymo robotaxis in ${featured.region} cost about ${featured.perMile} per mile plus ${featured.perMinute} per minute, adjusted for time of day, plus a ${BOOKING_FEE} booking fee. `
          : 'Waymo Fare Calculator is a free, unofficial tool for estimating what a Waymo robotaxi ride will cost before you book. '}
        Enter a pickup and dropoff for a fare range based on distance, drive time and time of
        day, or search any address to see whether it&apos;s inside a Waymo service area.
      </p>

      {featured && (
        <>
          <h3 className="about-subtitle">Example {featured.label} fares</h3>
          <table className="fare-table">
            <thead><tr><th scope="col">Trip</th><th scope="col">Estimated fare</th></tr></thead>
            <tbody>
              {featured.examples.map((e) => (
                <tr key={e.miles}>
                  <td>{e.miles} miles, ~{e.minutes} min</td>
                  <td>{e.low} – {e.high}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}

      <h3 className="about-subtitle">Waymo rates by city</h3>
      <table className="fare-table">
        <thead>
          <tr><th scope="col">City</th><th scope="col">Per mile</th><th scope="col">Per min</th><th scope="col">5 mi trip</th></tr>
        </thead>
        <tbody>
          {ALL_CITY_FARES.map((c) => (
            <tr key={c.slug} aria-current={featured?.slug === c.slug ? 'page' : undefined}>
              <td><a href={`/${c.slug}`}>{c.label}</a></td>
              <td>{c.perMile}</td>
              <td>{c.perMinute}</td>
              <td>{c.examples[1].estimate}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="fare-table-note">
        Plus a {BOOKING_FEE} booking fee, {MINIMUM_FARE} minimum. Standard time of day; trips
        cost {PEAK_NOTE} and 15% less at night. Rates updated {RATES_UPDATED}.
        {city && <> <a href="/">All cities</a>.</>}
      </p>

      <h2 className="section-title about-faq-title">FAQ</h2>
      <div className="faq">
        {faq.map(({ q, a }) => (
          <details key={q}>
            <summary>{q}</summary>
            <p>{a}</p>
          </details>
        ))}
      </div>
    </section>
  );
}
