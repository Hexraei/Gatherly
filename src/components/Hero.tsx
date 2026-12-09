import { AlertTriangle, Check } from "lucide-react";

// The two tilted cards are a labelled sample, built from the same pieces the real plan uses.
export default function Hero() {
  return (
    <section className="hero" aria-labelledby="hero-heading">
      <div className="hero-copy">
        <h1 id="hero-heading">Plan the whole event. Three agents argue until it holds up.</h1>
        <p className="hero-sub muted">
          One drafts, one builds, one tries to break the plan. You get a schedule, a budget and a checklist that has
          already survived an argument.
        </p>
      </div>
      <div className="hero-art" aria-hidden="true">
        <div className="sample sample-a">
          <p className="sample-label"><span className="pill neutral">Sample</span> Budget</p>
          <ul>
            {[["Venue", 32], ["Catering", 40], ["Decor", 12]].map(([n, v]) => (
              <li key={n}>
                <span>{n}</span>
                <span className="mono">{v}%</span>
                <span className="bar"><span style={{ width: `${v}%` }} /></span>
              </li>
            ))}
          </ul>
        </div>
        <div className="sample sample-b">
          <p className="sample-label"><span className="pill neutral">Sample</span> Devil&apos;s Advocate</p>
          <p className="sample-flag"><AlertTriangle size={14} strokeWidth={1.5} /> Budget lines run 4,500 over</p>
          <p className="sample-ok"><Check size={14} strokeWidth={1.5} /> Fixed in round 2, passed</p>
        </div>
      </div>
    </section>
  );
}
