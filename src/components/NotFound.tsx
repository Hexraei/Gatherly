import { Compass } from "lucide-react";

export default function NotFound() {
  return (
    <section className="card notfound" aria-labelledby="nf-heading">
      <Compass size={24} strokeWidth={1.5} aria-hidden="true" />
      <h1 id="nf-heading" className="h2">
        That page does not exist
      </h1>
      <p className="muted">The link may be old or mistyped. Plans live on the home page.</p>
      <a className="btn primary" href="/">
        Back to Gatherly
      </a>
    </section>
  );
}
