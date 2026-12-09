import { AlertTriangle, Check } from "lucide-react";
import { EXAMPLE_LIST } from "../lib/examples";

// The two tilted cards are a labelled sample, built from the same pieces the real plan uses.
export default function Hero({ onExample }: { onExample: (id: string) => void }) {
  return (
    <section className="hero" aria-labelledby="hero-heading">
      <div className="hero-copy">
        <h1 id="hero-heading">Plan the whole event. Three agents argue until it holds up.</h1>
        <p className="hero-sub muted">
          One drafts, one builds, one tries to break the plan. You get a schedule, a budget and a checklist that has already survived an
          argument.
        </p>
        <div className="hero-examples">
          <p className="small muted" id="hero-ex-label">
            Or open a finished example, no wait:
          </p>
          <ul aria-labelledby="hero-ex-label">
            {EXAMPLE_LIST.map((x) => (
              <li key={x.id}>
                <button type="button" className="chip" aria-label={`Open example: ${x.label}`} onClick={() => onExample(x.id)}>
                  {x.label}
                </button>
              </li>
            ))}
          </ul>
        </div>
      </div>
      <div className="hero-art" aria-hidden="true">
        <div className="sample sample-a">
          <p className="sample-label">
            <span className="pill neutral">Sample</span> Budget
          </p>
          <ul>
            {[
              ["Venue", 32],
              ["Catering", 40],
              ["Decor", 12],
            ].map(([n, v]) => (
              <li key={n}>
                <span>{n}</span>
                <span className="mono">{v}%</span>
                <span className="bar">
                  <span style={{ width: `${v}%` }} />
                </span>
              </li>
            ))}
          </ul>
        </div>
        <div className="sample sample-b">
          <p className="sample-label">
            <span className="pill neutral">Sample</span> Devil&apos;s Advocate
          </p>
          <p className="sample-flag">
            <AlertTriangle size={14} strokeWidth={1.5} /> Budget lines run 4,500 over
          </p>
          <p className="sample-ok">
            <Check size={14} strokeWidth={1.5} /> Fixed in round 2, passed
          </p>
        </div>
      </div>
    </section>
  );
}
