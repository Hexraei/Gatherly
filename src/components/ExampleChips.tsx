import type { Example } from "../lib/form";
import { FORM_EXAMPLES } from "../lib/examples";

export default function ExampleChips({ disabled, onPick }: { disabled: boolean; onPick: (x: Example) => void }) {
  return (
    <fieldset className="examples" disabled={disabled}>
      <legend>Start from an example</legend>
      {FORM_EXAMPLES.map((x) => (
        <button type="button" key={x.label} className="chip" onClick={() => onPick(x)}>
          {x.label}
        </button>
      ))}
    </fieldset>
  );
}
