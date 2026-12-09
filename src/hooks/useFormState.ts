import { useCallback, useState } from "react";
import type { PlanInputPayload } from "../lib/api";
import { initialValues, toPayload, validate, type Example, type FormErrors, type FormValues } from "../lib/form";

export function useFormState(onSubmit: (p: PlanInputPayload) => void) {
  const [values, setValues] = useState<FormValues>(initialValues);
  const [errors, setErrors] = useState<FormErrors>({});

  const set = useCallback(<K extends keyof FormValues>(key: K, value: FormValues[K]) => setValues((v) => ({ ...v, [key]: value })), []);

  const applyExample = useCallback((x: Example) => {
    setValues((v) => ({ ...v, eventType: x.eventType, guests: x.guests, budget: x.budget, notes: x.notes }));
    setErrors({});
  }, []);

  /** Submits if valid. Otherwise records the errors and returns the first invalid field so the caller can focus it. */
  const submit = useCallback((): keyof FormErrors | undefined => {
    const next = validate(values);
    setErrors(next);
    const first = (Object.keys(next) as (keyof FormErrors)[])[0];
    if (!first) onSubmit(toPayload(values));
    return first;
  }, [values, onSubmit]);

  return { values, errors, set, applyExample, submit };
}
