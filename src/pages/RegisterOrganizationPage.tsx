import { useEffect, useRef, useState, type FormEvent, type HTMLInputTypeAttribute } from "react";
import { Link } from "react-router-dom";
import { authApi, type OrganizationRegistrationPayload, type OrganizationRegistrationResult } from "../api/auth";
import { ApiError } from "../api/client";
import { AccessPage } from "../components/auth/AccessPage";
import { AppCheckbox, AppFormField, AppFormGrid, AppInput, AppSelect } from "../components/common/AppForm";
import { Button } from "../components/common/Button";
import { MarkdownContent, RichTextEditor } from "../components/common/RichTextEditor";

const ORGANIZATION_TYPES = {
  lgu: "Local government unit",
  government_denr: "Government agency or DENR office",
  academic: "University or research laboratory",
  ngo: "Nonprofit or conservation organization",
  private_research: "Private research organization",
  community_cooperative: "Community cooperative",
};

const LAND_ACCESS_TYPES = {
  government_owned: "Government-owned shoreline",
  private_easement: "Private land with easement",
  community_managed: "Community-managed marine area",
  protected_area: "Protected area or wildlife sanctuary",
  mixed: "Multiple tenure types",
};

const SURVEY_FREQUENCIES = {
  monthly: "Monthly",
  quarterly: "Quarterly",
  bi_annual: "Twice a year",
  annual: "Annually",
  as_needed: "As needed",
};

const PERSONNEL = [
  { role: "environmental_specialist", title: "Environmental specialist", name: "specialist_name", email: "specialist_email" },
  { role: "researcher", title: "Researcher", name: "researcher_name", email: "researcher_email" },
  { role: "drone_operator", title: "Drone operator", name: "operator_name", email: "operator_email" },
] as const;

const INITIAL = {
  organization_name: "", organization_type: "", website_url: "", institutional_background: "",
  contact_name: "", contact_email: "", contact_phone: "", address: "",
  registration_reason: "", land_access_type: "", target_site_area_hectares: "",
  intended_survey_frequency: "", target_coastal_region: "",
  specialist_name: "", specialist_email: "", researcher_name: "", researcher_email: "",
  operator_name: "", operator_email: "", caap_compliance_acknowledged: false, data_sharing_agreed: false,
};

type Application = typeof INITIAL;
type FieldName = keyof Application;
type TextField = Exclude<FieldName, "caap_compliance_acknowledged" | "data_sharing_agreed">;
type FieldErrors = Partial<Record<FieldName, string>>;

const STEPS: ReadonlyArray<{ label: string; fields: FieldName[] }> = [
  { label: "Institution", fields: ["organization_name", "organization_type", "website_url", "institutional_background"] },
  { label: "Contact details", fields: ["contact_name", "contact_email", "contact_phone", "address"] },
  { label: "Survey intent", fields: ["registration_reason", "land_access_type", "target_site_area_hectares", "intended_survey_frequency", "target_coastal_region"] },
  { label: "Personnel", fields: PERSONNEL.flatMap(({ name, email }) => [name, email]) },
  { label: "Review and submit", fields: ["caap_compliance_acknowledged", "data_sharing_agreed"] },
];

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function validate(form: Application): FieldErrors {
  const errors: FieldErrors = {};
  if (form.organization_name.trim().length < 3) errors.organization_name = "Enter at least three characters.";
  if (!form.organization_type) errors.organization_type = "Select an institution type.";
  const website = form.website_url.trim();
  if (website && (!URL.canParse(website) || !/^https?:\/\//i.test(website))) {
    errors.website_url = "Enter a complete web address beginning with https:// or http://.";
  }
  if (form.contact_name.trim().length < 2) errors.contact_name = "Enter the primary contact's name.";
  if (!EMAIL.test(form.contact_email.trim())) errors.contact_email = "Enter a valid email address.";
  const area = Number(form.target_site_area_hectares.trim());
  if (form.target_site_area_hectares.trim() && (!Number.isFinite(area) || area < 0.01 || area > 999_999)) {
    errors.target_site_area_hectares = "Enter an area from 0.01 to 999,999 hectares.";
  }
  const emails = new Set<string>();
  for (const { name, email } of PERSONNEL) {
    if (form[name].trim().length < 2) errors[name] = "Enter the team member's name.";
    const normalized = form[email].trim().toLowerCase();
    if (!EMAIL.test(normalized)) errors[email] = "Enter a valid email address.";
    else if (emails.has(normalized)) errors[email] = "Use a different email address for each role.";
    emails.add(normalized);
  }
  if (!form.caap_compliance_acknowledged) errors.caap_compliance_acknowledged = "Confirm the regulatory acknowledgement.";
  if (!form.data_sharing_agreed) errors.data_sharing_agreed = "Confirm the data-sharing acknowledgement.";
  return errors;
}

function toPayload(form: Application): OrganizationRegistrationPayload {
  return {
    organization_name: form.organization_name.trim(),
    organization_type: form.organization_type,
    contact_name: form.contact_name.trim(),
    contact_email: form.contact_email.trim(),
    contact_phone: form.contact_phone.trim() || undefined,
    address: form.address.trim() || undefined,
    website_url: form.website_url.trim() || undefined,
    institutional_background: form.institutional_background.trim() || undefined,
    registration_reason: form.registration_reason.trim() || undefined,
    land_access_type: form.land_access_type || undefined,
    target_site_area_hectares: form.target_site_area_hectares.trim() ? Number(form.target_site_area_hectares) : undefined,
    intended_survey_frequency: form.intended_survey_frequency || undefined,
    target_coastal_region: form.target_coastal_region.trim() || undefined,
    personnel: PERSONNEL.map(({ role, name, email }) => ({ role, name: form[name].trim(), email: form[email].trim() })),
    caap_compliance_acknowledged: form.caap_compliance_acknowledged,
    data_sharing_agreed: form.data_sharing_agreed,
  };
}

function fieldName(path: string): FieldName | undefined {
  if (Object.hasOwn(INITIAL, path)) return path as FieldName;
  const personnelField = /^personnel\.(\d+)\.(name|email)$/.exec(path);
  if (!personnelField) return undefined;
  const member = PERSONNEL[Number(personnelField[1])];
  return personnelField[2] === "name" ? member?.name : member?.email;
}

function summaryRows(rows: Array<[string, string]>) {
  return (
    <dl className="application-summary">
      {rows.filter(([, value]) => value.trim()).map(([label, value]) => (
        <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
      ))}
    </dl>
  );
}

export function RegisterOrganizationPage() {
  const [step, setStep] = useState(0);
  const [form, setForm] = useState(INITIAL);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [requestError, setRequestError] = useState<string>();
  const [submitting, setSubmitting] = useState(false);
  const [receipt, setReceipt] = useState<OrganizationRegistrationResult>();
  const heading = useRef<HTMLHeadingElement>(null);
  const focusStep = useRef(false);
  const focusField = useRef<FieldName | undefined>(undefined);
  const review = step === STEPS.length - 1;

  useEffect(() => {
    const field = focusField.current;
    if (field) {
      document.getElementById(field)?.focus();
      focusField.current = undefined;
    } else if (focusStep.current) {
      heading.current?.focus();
    }
    focusStep.current = false;
  }, [step, receipt, errors]);

  const update = <Key extends FieldName>(name: Key, value: Application[Key]) => {
    setForm((current) => ({ ...current, [name]: value }));
    if (errors[name]) setErrors((current) => ({ ...current, [name]: undefined }));
  };

  const goTo = (target: number) => {
    focusStep.current = true;
    setRequestError(undefined);
    setErrors({});
    setStep(target);
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) return;
    setRequestError(undefined);

    const found = validate(form);
    const invalid = (review ? STEPS.flatMap(({ fields }) => fields) : STEPS[step].fields).find((field) => found[field]);
    if (invalid) {
      focusField.current = invalid;
      if (review) setStep(STEPS.findIndex(({ fields }) => fields.includes(invalid)));
      setErrors(found);
      return;
    }
    if (!review) {
      goTo(step + 1);
      return;
    }

    setSubmitting(true);
    try {
      const result = await authApi.registerOrganization(toPayload(form));
      focusStep.current = true;
      setReceipt(result);
    } catch (error) {
      setRequestError(error instanceof Error ? error.message : "The application could not be submitted. Try again.");
      if (error instanceof ApiError) {
        const fields: FieldErrors = {};
        for (const [key, messages] of Object.entries(error.fieldErrors)) {
          const name = fieldName(key);
          if (name && messages[0]) fields[name] = messages[0];
        }
        const first = STEPS.flatMap(({ fields: names }) => names).find((name) => fields[name]);
        if (first) {
          focusField.current = first;
          setStep(STEPS.findIndex(({ fields: names }) => names.includes(first)));
          setErrors(fields);
        }
      }
    } finally {
      setSubmitting(false);
    }
  };

  const accessibility = (name: FieldName) => ({
    id: name,
    name,
    "aria-invalid": errors[name] ? true : undefined,
    "aria-describedby": errors[name] ? name + "-error" : undefined,
  });

  const input = (name: TextField, label: string, maxLength: number, type: HTMLInputTypeAttribute = "text", optional = false, autoComplete?: string) => (
    <AppFormField error={errors[name]} htmlFor={name} label={label} optional={optional}>
      <AppInput {...accessibility(name)} type={type} autoComplete={autoComplete} required={!optional} maxLength={maxLength}
        value={form[name]} onChange={(event) => update(name, event.target.value)} />
    </AppFormField>
  );

  const select = (name: TextField, label: string, options: Record<string, string>, optional = false) => (
    <AppFormField error={errors[name]} htmlFor={name} label={label} optional={optional}>
      <AppSelect {...accessibility(name)} required={!optional} value={form[name]} onChange={(event) => update(name, event.target.value)}>
        <option value="">{optional ? "Choose if known" : "Select one"}</option>
        {Object.entries(options).map(([value, option]) => <option key={value} value={value}>{option}</option>)}
      </AppSelect>
    </AppFormField>
  );

  const notes = (name: "institutional_background" | "registration_reason", label: string, placeholder: string) => (
    <AppFormField htmlFor={name} label={label} optional>
      <RichTextEditor ariaLabel={label} compact error={errors[name]} id={name} placeholder={placeholder}
        value={form[name]} onChange={(value) => update(name, value)} />
    </AppFormField>
  );

  if (receipt) {
    return (
      <AccessPage title="Application submitted" description={receipt.organization_name}>
        <section className="application-panel" aria-labelledby="application-status">
          <h2 id="application-status" ref={heading} tabIndex={-1}>Pending administrator review</h2>
          <p>The administrator will review your institution and proposed team. After approval, each designated team member receives instructions to activate their account.</p>
          {summaryRows([["Application reference", receipt.request_id], ["Primary contact", form.contact_email]])}
          <Link className="button button--primary" to="/login">Return to sign in</Link>
        </section>
      </AccessPage>
    );
  }

  return (
    <AccessPage title="Register an organization" description="Apply for a MangroScan workspace for your research team. An administrator reviews the application before accounts are provisioned.">
      <nav className="application-steps" aria-label="Application steps">
        <ol>
          {STEPS.map(({ label }, index) => (
            <li key={label} aria-current={index === step ? "step" : undefined} data-complete={index < step || undefined}>
              {index < step
                ? <button disabled={submitting} onClick={() => goTo(index)} type="button">{label}</button>
                : <span>{label}</span>}
            </li>
          ))}
        </ol>
      </nav>

      <form className="application-panel" noValidate onSubmit={submit}>
        <h2 ref={heading} tabIndex={-1}>{STEPS[step].label}</h2>
        <p className="application-stage">Step {step + 1} of {STEPS.length}</p>
        {requestError && <p className="access-feedback" role="alert">{requestError}</p>}
        <fieldset className="application-fields" disabled={submitting} aria-label={STEPS[step].label}>
          {step === 0 && <>
            <AppFormGrid>
              {input("organization_name", "Official organization name", 160, "text", false, "organization")}
              {select("organization_type", "Institution type", ORGANIZATION_TYPES)}
            </AppFormGrid>
            {input("website_url", "Official website", 500, "url", true, "url")}
            {notes("institutional_background", "Institutional background", "Describe your institution's remit and relevant research.")}
          </>}

          {step === 1 && <AppFormGrid>
            {input("contact_name", "Primary contact name", 160, "text", false, "name")}
            {input("contact_email", "Primary contact email", 255, "email", false, "email")}
            {input("contact_phone", "Contact phone", 50, "tel", true, "tel")}
            {input("address", "Institutional address", 1000, "text", true, "street-address")}
          </AppFormGrid>}

          {step === 2 && <>
            <AppFormGrid>
              {input("target_coastal_region", "Target coastal region", 255, "text", true)}
              <AppFormField error={errors.target_site_area_hectares} htmlFor="target_site_area_hectares" label="Estimated coverage (ha)" optional>
                <AppInput {...accessibility("target_site_area_hectares")} type="number" inputMode="decimal" min="0.01" max="999999" step="any"
                  value={form.target_site_area_hectares} onChange={(event) => update("target_site_area_hectares", event.target.value)} />
              </AppFormField>
              {select("land_access_type", "Land access", LAND_ACCESS_TYPES, true)}
              {select("intended_survey_frequency", "Survey frequency", SURVEY_FREQUENCIES, true)}
            </AppFormGrid>
            {notes("registration_reason", "Research purpose", "Describe the proposed surveys and what the team hopes to measure.")}
          </>}

          {step === 3 && <>
            <p className="application-hint">Provide one contact for each role. Use distinct work email addresses for account activation.</p>
            {PERSONNEL.map(({ role, title, name, email }) => (
              <fieldset className="application-person" key={role}>
                <legend>{title}</legend>
                <AppFormGrid>
                  {input(name, title + " name", 160)}
                  {input(email, title + " email", 150, "email")}
                </AppFormGrid>
              </fieldset>
            ))}
          </>}

          {review && <>
            <section aria-label="Application details">
              {summaryRows([
                ["Institution", form.organization_name], ["Institution type", ORGANIZATION_TYPES[form.organization_type as keyof typeof ORGANIZATION_TYPES]],
                ["Official website", form.website_url], ["Primary contact", form.contact_name], ["Contact email", form.contact_email],
                ["Contact phone", form.contact_phone], ["Institutional address", form.address], ["Coastal region", form.target_coastal_region],
                ["Estimated coverage", form.target_site_area_hectares ? form.target_site_area_hectares + " ha" : ""],
                ["Land access", LAND_ACCESS_TYPES[form.land_access_type as keyof typeof LAND_ACCESS_TYPES] ?? ""],
                ["Survey frequency", SURVEY_FREQUENCIES[form.intended_survey_frequency as keyof typeof SURVEY_FREQUENCIES] ?? ""],
                ...PERSONNEL.map(({ title, name, email }): [string, string] => [title, form[name] + " (" + form[email] + ")"]),
              ])}
              {form.institutional_background && <details><summary>Institutional background</summary><MarkdownContent value={form.institutional_background} /></details>}
              {form.registration_reason && <details><summary>Research purpose</summary><MarkdownContent value={form.registration_reason} /></details>}
            </section>
            <fieldset className="application-person">
              <legend>Required acknowledgements</legend>
              <AppCheckbox {...accessibility("caap_compliance_acknowledged")} required checked={form.caap_compliance_acknowledged}
                label="I acknowledge that all autonomous UAV flights conducted under this organization will comply with Civil Aviation Authority of the Philippines (CAAP) regulations, applicable local LGU coastal ordinances, and DENR biodiversity survey guidelines."
                onChange={(event) => update("caap_compliance_acknowledged", event.target.checked)} />
              {errors.caap_compliance_acknowledged && <p className="app-field__error" id="caap_compliance_acknowledged-error">{errors.caap_compliance_acknowledged}</p>}
              <AppCheckbox {...accessibility("data_sharing_agreed")} required checked={form.data_sharing_agreed}
                label="I agree that survey data, species classifications, and geospatial layers generated through MangroScan may be aggregated for national mangrove health research and disclosed to authorized DENR and academic partners in anonymized form for conservation."
                onChange={(event) => update("data_sharing_agreed", event.target.checked)} />
              {errors.data_sharing_agreed && <p className="app-field__error" id="data_sharing_agreed-error">{errors.data_sharing_agreed}</p>}
            </fieldset>
          </>}
        </fieldset>

        <footer className="application-actions">
          {step > 0 && <Button disabled={submitting} onClick={() => goTo(step - 1)} type="button" variant="outline">Back</Button>}
          <Button loading={submitting} type="submit">
            {review ? (submitting ? "Submitting…" : "Submit application") : "Continue"}
          </Button>
        </footer>
      </form>
    </AccessPage>
  );
}
