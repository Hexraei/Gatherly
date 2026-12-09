import { useId } from "react";
import { FlaskConical, Sparkles } from "lucide-react";
import { useFormState } from "../hooks/useFormState";
import type { PlanInputPayload } from "../lib/api";
import ExampleChips from "./ExampleChips";
import FormFields from "./FormFields";

export default function PlannerForm({ disabled, onSubmit }: { disabled: boolean; onSubmit: (p: PlanInputPayload) => void }) {
  const uid = useId();
  const id = (name: string) => `${uid}-${name}`;
  const { values, errors, set, applyExample, submit } = useFormState(onSubmit);

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const invalid = submit();
        if (invalid) document.getElementById(id(invalid))?.focus();
      }}
      noValidate
      className="card form"
      aria-label="Event details"
    >
      <ExampleChips disabled={disabled} onPick={applyExample} />
      <FormFields values={values} errors={errors} disabled={disabled} set={set} id={id} />

      <label className="switch" htmlFor={id("demo")}>
        <input
          id={id("demo")}
          type="checkbox"
          role="switch"
          checked={values.demoMode}
          onChange={(e) => set("demoMode", e.target.checked)}
          disabled={disabled}
        />
        <span className="switch-track" aria-hidden="true" />
        <span className="switch-text">
          <strong>
            <FlaskConical size={14} strokeWidth={1.5} aria-hidden="true" /> Demo mode
          </strong>
          <span>Seed mistakes so you can watch the Devil&apos;s Advocate catch them.</span>
        </span>
      </label>

      <div className="cta-row">
        <button className="btn primary cta" type="submit" disabled={disabled}>
          <Sparkles size={16} strokeWidth={1.5} aria-hidden="true" /> {disabled ? "Agents are working" : "Generate plan"}
        </button>
        <p className="muted small">About 30 seconds. Demo mode takes closer to a minute.</p>
      </div>
    </form>
  );
}
