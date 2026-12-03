"use client";

import { useRef, useState, type FormEvent } from "react";
import { Button, Card, Notice, TextField } from "@/components/ui";
import {
  EMPTY_BASICS, normalizeBasics, todayLocalISO, validateBasics,
  type BasicsErrors, type BasicsValues,
} from "./validation";
import "./basics.css";

export type BasicsFormProps = {
  onBack: () => void;
  onContinue: (values: BasicsValues) => void;
  initialValues?: BasicsValues;
};

const STAGES = [
  { label: "Basics", optional: false },
  { label: "Interests & topics", optional: false },
  { label: "Perspectives", optional: true },
  { label: "Communication", optional: true },
] as const;

export function BasicsForm({ onBack, onContinue, initialValues = EMPTY_BASICS }: BasicsFormProps) {
  const [values, setValues] = useState<BasicsValues>(initialValues);
  const [errors, setErrors] = useState<BasicsErrors>({});
  const [submitted, setSubmitted] = useState(false);
  const displayNameRef = useRef<HTMLInputElement>(null);
  const dobRef = useRef<HTMLInputElement>(null);
  const localityRef = useRef<HTMLInputElement>(null);
  const countryRef = useRef<HTMLInputElement>(null);
  const today = todayLocalISO();

  function updateField(field: keyof BasicsValues, value: string) {
    setValues(previous => ({ ...previous, [field]: value }));
    if (errors[field]) setErrors(previous => ({ ...previous, [field]: undefined }));
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const normalized = normalizeBasics(values);
    const nextErrors = validateBasics(normalized, today);
    setSubmitted(true);
    setErrors(nextErrors);
    const firstError = (["displayName", "dateOfBirth", "locality", "country"] as const).find(key => nextErrors[key]);
    if (firstError) {
      ({ displayName: displayNameRef, dateOfBirth: dobRef, locality: localityRef, country: countryRef })[firstError].current?.focus();
      return;
    }
    onContinue(normalized);
  }

  return (
    <div className="rl-basics">
      <p className="eyebrow">REAL LOVE V2</p>
      <nav aria-label="Onboarding progress">
        <ol className="rl-onboarding-stages">
          {STAGES.map((stage, index) => (
            <li key={stage.label} className={index === 0 ? "rl-onboarding-stages__active" : ""} aria-current={index === 0 ? "step" : undefined}>
              <span className="rl-onboarding-stages__number" aria-hidden="true">{index + 1}</span>
              <span>{stage.label}{stage.optional && <span className="rl-onboarding-stages__optional"> (optional)</span>}</span>
            </li>
          ))}
        </ol>
      </nav>

      <header className="rl-basics__intro">
        <span className="rl-basics__step">Step 1 of 4</span>
        <h1 className="rl-section-title">Start with the basics</h1>
        <p className="rl-muted">Build a profile around who you are, not just how you look. You can add more later.</p>
      </header>

      <Card>
        <form onSubmit={submit} noValidate className="rl-basics__form">
          {submitted && Object.values(errors).some(Boolean) && (
            <div role="alert" className="rl-basics__summary">
              Please correct the highlighted fields to continue.
            </div>
          )}
          <TextField
            ref={displayNameRef} id="basics-display-name" name="displayName"
            label="Display name" autoComplete="nickname" required maxLength={80}
            description="This is the name other people will see."
            placeholder="What should people call you?"
            value={values.displayName} error={errors.displayName}
            onChange={event => updateField("displayName", event.target.value)}
          />
          <TextField
            ref={dobRef} id="basics-date-of-birth" name="dateOfBirth"
            label="Date of birth (private)" type="date" required
            max={today}
            description="Used to verify you're at least 18. Your date of birth is never shown on your profile."
            value={values.dateOfBirth} error={errors.dateOfBirth}
            onChange={event => updateField("dateOfBirth", event.target.value)}
          />
          <fieldset className="rl-basics__location">
            <legend>General location</legend>
            <p className="rl-muted">Enter your general location manually. We do not ask for GPS or an exact address.</p>
            <TextField
              ref={localityRef} id="basics-locality" name="locality"
              label="City or general area" autoComplete="address-level2" required
              description="Use a city or general area, not a street address."
              placeholder="City or area" value={values.locality} error={errors.locality}
              onChange={event => updateField("locality", event.target.value)}
            />
            <TextField
              id="basics-region" name="region" label="State or region (optional)"
              autoComplete="address-level1"
              placeholder="State or region" value={values.region}
              onChange={event => updateField("region", event.target.value)}
            />
            <TextField
              ref={countryRef} id="basics-country" name="country" label="Country"
              autoComplete="country-name" required placeholder="Country"
              description="Your country and general location must be supported before your profile can be activated."
              value={values.country} error={errors.country}
              onChange={event => updateField("country", event.target.value)}
            />
          </fieldset>
          <Notice>Profile details stay in this browser preview only. No information is being saved or sent to the server.</Notice>
          <div className="rl-basics__actions">
            <Button variant="secondary" type="button" onClick={onBack}>Back</Button>
            <Button type="submit">Continue</Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
