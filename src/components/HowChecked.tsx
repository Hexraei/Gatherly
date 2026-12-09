/** Says plainly which part is the model and which part is code. */
export default function HowChecked() {
  return (
    <details className="card how">
      <summary>How this plan was checked</summary>
      <p>
        The AI agents propose the plan and write its wording. Plain code does the arithmetic and the rules: it makes the budget
        lines add up to exactly the budget, checks the contingency and per-guest floor, finds schedule overlaps and past due dates,
        and sends any problem back for another round. The model never gets the last word on a number.
      </p>
    </details>
  );
}
