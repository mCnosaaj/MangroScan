import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Building2,
  CalendarClock,
  Check,
  CheckSquare,
  Cpu,
  FileCheck2,
  FileText,
  Globe,
  Layers,
  MapPin,
  Plane,
  ShieldCheck,
  TreePine,
  Users,
} from "lucide-react";
import { Fragment, useState, type FormEvent, type ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";
import { authApi, type OrganizationRegistrationPayload } from "../api/auth";
import { ApiError } from "../api/client";
import { BrandLogo } from "../components/common/BrandLogo";
import { Button } from "../components/common/Button";
import { RichTextEditor } from "../components/common/RichTextEditor";

type StepNumber = 1 | 2 | 3 | 4 | 5;

type OrganizationType =
  | "lgu"
  | "government_denr"
  | "academic"
  | "ngo"
  | "private_research"
  | "community_cooperative";

type LandAccessType =
  | ""
  | "government_owned"
  | "private_easement"
  | "community_managed"
  | "protected_area"
  | "mixed";

type SurveyFrequency = "" | "monthly" | "quarterly" | "bi_annual" | "annual" | "as_needed";

interface RegistrationFormState {
  organization_name: string;
  organization_type: OrganizationType;
  contact_name: string;
  contact_email: string;
  contact_phone: string;
  address: string;
  website_url: string;
  institutional_background: string;
  registration_reason: string;
  land_access_type: LandAccessType;
  target_site_area_hectares: string;
  intended_survey_frequency: SurveyFrequency;
  target_coastal_region: string;
  specialist_name: string;
  specialist_email: string;
  researcher_name: string;
  researcher_email: string;
  operator_name: string;
  operator_email: string;
  caap_compliance_acknowledged: boolean;
  data_sharing_agreed: boolean;
}

type FieldErrors = Partial<Record<keyof RegistrationFormState, string>>;

const INITIAL_FORM: RegistrationFormState = {
  organization_name: "",
  organization_type: "lgu",
  contact_name: "",
  contact_email: "",
  contact_phone: "",
  address: "",
  website_url: "",
  institutional_background: "",
  registration_reason: "",
  land_access_type: "",
  target_site_area_hectares: "",
  intended_survey_frequency: "",
  target_coastal_region: "",
  specialist_name: "",
  specialist_email: "",
  researcher_name: "",
  researcher_email: "",
  operator_name: "",
  operator_email: "",
  caap_compliance_acknowledged: false,
  data_sharing_agreed: false,
};

const STEPS: ReadonlyArray<{ number: 1 | 2 | 3 | 4; label: string }> = [
  { number: 1, label: "Institutional Profile" },
  { number: 2, label: "Survey Intent" },
  { number: 3, label: "Personnel" },
  { number: 4, label: "Compliance" },
];

const ORGANIZATION_TYPE_OPTIONS: ReadonlyArray<{ value: OrganizationType; label: string }> = [
  { value: "lgu", label: "Local Government Unit (LGU)" },
  { value: "government_denr", label: "National Agency / DENR PENRO" },
  { value: "academic", label: "University / Marine Research Lab" },
  { value: "ngo", label: "Conservation NGO / Foundation" },
  { value: "private_research", label: "Private Ecological Research" },
  { value: "community_cooperative", label: "Community Cooperative" },
];

const LAND_ACCESS_OPTIONS: ReadonlyArray<{ value: Exclude<LandAccessType, "">; label: string }> = [
  { value: "government_owned", label: "Government-Owned Shoreline" },
  { value: "private_easement", label: "Private Land with Easement" },
  { value: "community_managed", label: "Community-Managed Marine Area" },
  { value: "protected_area", label: "Protected Area / Wildlife Sanctuary" },
  { value: "mixed", label: "Mixed / Multiple Tenures" },
];

const SURVEY_FREQUENCY_OPTIONS: ReadonlyArray<{ value: Exclude<SurveyFrequency, "">; label: string }> = [
  { value: "monthly", label: "Monthly" },
  { value: "quarterly", label: "Quarterly" },
  { value: "bi_annual", label: "Bi-Annual (twice/year)" },
  { value: "annual", label: "Annual" },
  { value: "as_needed", label: "As-Needed / Event-Driven" },
];

interface PersonnelRoleCardConfig {
  id: "specialist" | "researcher" | "operator";
  number: number;
  title: string;
  subtitle: string;
  nameField: "specialist_name" | "researcher_name" | "operator_name";
  emailField: "specialist_email" | "researcher_email" | "operator_email";
  namePlaceholder: string;
  icon: ReactNode;
  accentClass?: string;
}

const PERSONNEL_ROLES: ReadonlyArray<PersonnelRoleCardConfig> = [
  {
    id: "specialist",
    number: 1,
    title: "Environmental Specialist",
    subtitle: "Reviewer & Approver",
    nameField: "specialist_name",
    emailField: "specialist_email",
    namePlaceholder: "Full Name",
    icon: <ShieldCheck className="w-4 h-4 text-[#347f30]" />,
  },
  {
    id: "researcher",
    number: 2,
    title: "Researcher",
    subtitle: "Data Analyst & Geospatial Mapper",
    nameField: "researcher_name",
    emailField: "researcher_email",
    namePlaceholder: "Full Name",
    icon: <FileCheck2 className="w-4 h-4 text-[#347f30]" />,
  },
  {
    id: "operator",
    number: 3,
    title: "Drone Operator",
    subtitle: "Licensed Field Pilot",
    nameField: "operator_name",
    emailField: "operator_email",
    namePlaceholder: "Licensed Pilot Full Name",
    icon: <Plane className="w-4 h-4 text-[#0d9488]" />,
    accentClass: "text-[#0d9488]",
  },
];

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function validateStep(step: 1 | 2 | 3 | 4, form: RegistrationFormState): FieldErrors {
  const errors: FieldErrors = {};

  if (step === 1) {
    const orgName = form.organization_name.trim();
    if (orgName.length < 3) errors.organization_name = "Organization name must be at least 3 characters";
    else if (orgName.length > 160) errors.organization_name = "Organization name must be 160 characters or fewer";

    const contactName = form.contact_name.trim();
    if (contactName.length < 2) errors.contact_name = "Primary contact name is required";
    else if (contactName.length > 160) errors.contact_name = "Primary contact name must be 160 characters or fewer";

    if (!EMAIL_PATTERN.test(form.contact_email.trim())) {
      errors.contact_email = "Please enter a valid official email address";
    }
    if (form.contact_phone.trim().length > 50) {
      errors.contact_phone = "Contact phone must be 50 characters or fewer";
    }
    if (form.address.trim().length > 1000) {
      errors.address = "Institutional address must be 1,000 characters or fewer";
    }

    const website = form.website_url.trim();
    if (website && !/^https?:\/\//.test(website)) {
      errors.website_url = "Website URL must start with http:// or https://";
    } else if (website.length > 500) {
      errors.website_url = "Website URL must be 500 characters or fewer";
    }

    if (form.institutional_background.length > 20_000) {
      errors.institutional_background = "Institutional background must be 20,000 characters or fewer";
    }
  }

  if (step === 2) {
    if (form.registration_reason.length > 20_000) {
      errors.registration_reason = "Research justification must be 20,000 characters or fewer";
    }
    if (form.target_coastal_region.trim().length > 255) {
      errors.target_coastal_region = "Coastal region must be 255 characters or fewer";
    }
    const areaText = form.target_site_area_hectares.trim();
    if (areaText) {
      const area = Number(areaText);
      if (Number.isNaN(area) || area < 0.01) {
        errors.target_site_area_hectares = "Area must be greater than 0";
      } else if (area > 999_999) {
        errors.target_site_area_hectares = "Area must be 999,999 hectares or less";
      }
    }
  }

  if (step === 3) {
    if (form.specialist_name.trim().length < 2) errors.specialist_name = "Environmental Specialist name is required";
    else if (form.specialist_name.trim().length > 160) errors.specialist_name = "Name must be 160 characters or fewer";
    if (!EMAIL_PATTERN.test(form.specialist_email.trim())) errors.specialist_email = "Invalid official email address";

    if (form.researcher_name.trim().length < 2) errors.researcher_name = "Researcher name is required";
    else if (form.researcher_name.trim().length > 160) errors.researcher_name = "Name must be 160 characters or fewer";
    if (!EMAIL_PATTERN.test(form.researcher_email.trim())) errors.researcher_email = "Invalid official email address";

    if (form.operator_name.trim().length < 2) errors.operator_name = "Drone Operator name is required";
    else if (form.operator_name.trim().length > 160) errors.operator_name = "Name must be 160 characters or fewer";
    if (!EMAIL_PATTERN.test(form.operator_email.trim())) errors.operator_email = "Invalid official email address";
  }

  if (step === 4) {
    if (!form.caap_compliance_acknowledged) {
      errors.caap_compliance_acknowledged = "You must acknowledge CAAP & LGU regulatory compliance";
    }
    if (!form.data_sharing_agreed) {
      errors.data_sharing_agreed = "You must agree to the MangroScan data sharing terms";
    }
  }

  return errors;
}

function errorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    return Object.values(error.fieldErrors)[0]?.[0] ?? error.message;
  }
  return error instanceof Error
    ? error.message
    : "Unable to submit organization registration. Please try again.";
}

function buildRegistrationPayload(form: RegistrationFormState): OrganizationRegistrationPayload {
  const areaText = form.target_site_area_hectares.trim();
  const parsedArea = areaText ? Number(areaText) : undefined;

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
    target_site_area_hectares: parsedArea,
    intended_survey_frequency: form.intended_survey_frequency || undefined,
    target_coastal_region: form.target_coastal_region.trim() || undefined,
    personnel: [
      {
        role: "environmental_specialist",
        name: form.specialist_name.trim(),
        email: form.specialist_email.trim(),
      },
      {
        role: "researcher",
        name: form.researcher_name.trim(),
        email: form.researcher_email.trim(),
      },
      {
        role: "drone_operator",
        name: form.operator_name.trim(),
        email: form.operator_email.trim(),
      },
    ],
    caap_compliance_acknowledged: form.caap_compliance_acknowledged,
    data_sharing_agreed: form.data_sharing_agreed,
  };
}

export function RegisterOrganizationPage() {
  const navigate = useNavigate();
  const [step, setStep] = useState<StepNumber>(1);
  const [form, setForm] = useState<RegistrationFormState>(INITIAL_FORM);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [apiError, setApiError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submittedData, setSubmittedData] = useState<{
    orgName: string;
    requestId?: string;
  } | null>(null);

  const updateField = <K extends keyof RegistrationFormState>(
    field: K,
    value: RegistrationFormState[K],
  ) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    if (errors[field]) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[field];
        return next;
      });
    }
  };

  const goNext = () => {
    if (step >= 4) return;
    setApiError(null);
    const stepErrors = validateStep(step as 1 | 2 | 3, form);
    if (Object.keys(stepErrors).length > 0) {
      setErrors(stepErrors);
      return;
    }
    setErrors({});
    setStep((s) => (s + 1) as StepNumber);
  };

  const goBack = () => {
    if (step <= 1 || step === 5) return;
    setApiError(null);
    setErrors({});
    setStep((s) => (s - 1) as StepNumber);
  };

  const handleStepClick = (targetStep: 1 | 2 | 3 | 4) => {
    if (targetStep >= step || step === 5 || submitting) return;
    setApiError(null);
    setErrors({});
    setStep(targetStep);
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) return;

    setApiError(null);
    const step4Errors = validateStep(4, form);
    if (Object.keys(step4Errors).length > 0) {
      setErrors(step4Errors);
      return;
    }

    setSubmitting(true);
    try {
      const result = await authApi.registerOrganization(buildRegistrationPayload(form));
      setSubmittedData({
        orgName: result.organization_name || form.organization_name.trim(),
        requestId: result.request_id,
      });
      setStep(5);
    } catch (error) {
      setApiError(errorMessage(error));
    } finally {
      setSubmitting(false);
    }
  };

  const handleReset = () => {
    setForm(INITIAL_FORM);
    setErrors({});
    setApiError(null);
    setSubmittedData(null);
    setStep(1);
  };

  return (
    <div className="auth-shell">
      <div className="auth-container auth-container--register">
        {/* Left Hero Branding Showcase */}
        <section className="auth-hero-showcase" aria-label="MangroScan Institutional Onboarding">
          <div className="auth-hero-pill">
            <span className="auth-hero-pill__pulse" />
            <span>Department &amp; Institutional Onboarding</span>
          </div>

          <h1 className="auth-hero-title">
            Register Your <span>Mangrove Research Department</span>
          </h1>

          <p className="auth-hero-desc">
            Submit your institutional profile, coastal survey intent, and primary staff roster
            for administrator vetting and multi-role MangroScan workspace provisioning.
          </p>

          <div className="auth-hero-metrics">
            <div className="auth-hero-metric-card">
              <span className="auth-hero-metric-card__value">
                <Users size={20} style={{ color: "#34d399" }} /> 3 Roles
              </span>
              <span className="auth-hero-metric-card__label">
                Specialist, Researcher &amp; Drone Operator provisioned together
              </span>
            </div>

            <div className="auth-hero-metric-card">
              <span className="auth-hero-metric-card__value">
                <ShieldCheck size={20} style={{ color: "#38bdf8" }} /> CAAP &amp; DENR
              </span>
              <span className="auth-hero-metric-card__label">
                Coastal ordinance &amp; regulatory compliance alignment
              </span>
            </div>

            <div className="auth-hero-metric-card">
              <span className="auth-hero-metric-card__value">
                <Cpu size={20} style={{ color: "#fbbf24" }} /> Vetted
              </span>
              <span className="auth-hero-metric-card__label">
                Reviewed in the Administrative Portal before activation
              </span>
            </div>
          </div>

          <div>
            <Link
              className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-4 py-2.5 text-sm font-semibold text-white backdrop-blur-md transition hover:bg-white/20"
              to="/login"
            >
              <ArrowLeft size={16} />
              <span>Already registered? Sign in to Portal</span>
            </Link>
          </div>
        </section>

        {/* Right Registration Card */}
        <main
          aria-labelledby="register-org-heading"
          className="auth-card auth-card--register"
        >
          <header className="mb-5 flex flex-col gap-3 border-b border-[var(--border)] pb-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
              <BrandLogo variant="drone" />
              <div>
                <div className="mb-0.5 flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-widest text-[#347f30]">
                  <Building2 className="h-3.5 w-3.5" />
                  <span>Institutional Onboarding</span>
                </div>
                <h2
                  id="register-org-heading"
                  className="m-0 text-lg font-bold tracking-tight text-[var(--text)] sm:text-xl"
                >
                  Register Mangrove Research Organization
                </h2>
              </div>
            </div>
          </header>

          {/* Step Progress Bar */}
          {step !== 5 ? (
            <nav aria-label="Registration steps" className="auth-register-surface mb-5 px-4 py-3">
              <div className="flex items-center gap-1.5">
                {STEPS.map((s, index) => {
                  const isActive = step === s.number;
                  const isDone = step > s.number;
                  return (
                    <Fragment key={s.number}>
                      <button
                        type="button"
                        disabled={!isDone || submitting}
                        onClick={() => handleStepClick(s.number)}
                        className={`flex items-center gap-1.5 rounded-md border-0 bg-transparent p-0 text-left ${
                          isDone ? "cursor-pointer" : "cursor-default"
                        }`}
                        aria-current={isActive ? "step" : undefined}
                      >
                        <span
                          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold transition-colors ${
                            isDone
                              ? "bg-[#347f30] text-white"
                              : isActive
                                ? "bg-[#123D36] text-white"
                                : "bg-[var(--border)] text-[var(--text-muted)]"
                          }`}
                        >
                          {isDone ? <Check className="h-3 w-3" /> : s.number}
                        </span>
                        <span
                          className={`hidden font-mono text-[11px] sm:inline ${
                            isActive
                              ? "font-semibold text-[var(--text)]"
                              : isDone
                                ? "text-[#347f30]"
                                : "text-[var(--text-muted)]"
                          }`}
                        >
                          {s.label}
                        </span>
                      </button>
                      {index < STEPS.length - 1 ? (
                        <div
                          className={`h-px flex-1 transition-colors ${
                            isDone ? "bg-[#347f30]" : "bg-[var(--border)]"
                          }`}
                        />
                      ) : null}
                    </Fragment>
                  );
                })}
              </div>
            </nav>
          ) : null}

          {/* API Error Banner */}
          {apiError ? (
            <div
              className="mb-5 flex items-start gap-3 rounded-xl border border-[var(--error-border)] bg-[var(--error-soft)] p-4 text-sm text-[var(--error-text)]"
              role="alert"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--error)]" />
              <div>
                <strong className="mb-0.5 block text-xs font-semibold uppercase tracking-wide">
                  Registration Issue
                </strong>
                <span className="text-xs leading-relaxed">{apiError}</span>
              </div>
            </div>
          ) : null}

          {/* STEP 1: Institutional Profile */}
          {step === 1 ? (
            <div className="space-y-4">
              <div className="auth-register-callout">
                <Building2 className="h-4 w-4 shrink-0" />
                <span>Provide your organization&apos;s official identity and institutional context.</span>
              </div>

              <div>
                <label className="auth-register-label" htmlFor="reg-org-name">
                  Official Entity Name <span className="text-[var(--primary)]">*</span>
                </label>
                <input
                  id="reg-org-name"
                  type="text"
                  placeholder="e.g. LGU Dumaguete City – Coastal Resource Management"
                  value={form.organization_name}
                  onChange={(e) => updateField("organization_name", e.target.value)}
                  className="auth-register-input"
                />
                {errors.organization_name ? (
                  <p className="mt-1 text-xs text-red-600" role="alert">{errors.organization_name}</p>
                ) : null}
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="auth-register-label" htmlFor="reg-org-type">
                    Institution Type <span className="text-[var(--primary)]">*</span>
                  </label>
                  <select
                    id="reg-org-type"
                    value={form.organization_type}
                    onChange={(e) => updateField("organization_type", e.target.value as OrganizationType)}
                    className="auth-register-input"
                  >
                    {ORGANIZATION_TYPE_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="auth-register-label" htmlFor="reg-website">
                    Official Website{" "}
                    <span className="font-normal normal-case text-[var(--text-subtle)]">(optional)</span>
                  </label>
                  <div className="relative">
                    <Globe className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-[var(--text-subtle)]" />
                    <input
                      id="reg-website"
                      type="url"
                      placeholder="https://lgu-example.gov.ph"
                      value={form.website_url}
                      onChange={(e) => updateField("website_url", e.target.value)}
                      className="auth-register-input auth-register-input--with-icon"
                    />
                  </div>
                  {errors.website_url ? (
                    <p className="mt-1 text-xs text-red-600" role="alert">{errors.website_url}</p>
                  ) : null}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="auth-register-label" htmlFor="reg-contact-name">
                    Primary Contact Name <span className="text-[var(--primary)]">*</span>
                  </label>
                  <input
                    id="reg-contact-name"
                    type="text"
                    placeholder="Full Name"
                    value={form.contact_name}
                    onChange={(e) => updateField("contact_name", e.target.value)}
                    className="auth-register-input"
                  />
                  {errors.contact_name ? (
                    <p className="mt-1 text-xs text-red-600" role="alert">{errors.contact_name}</p>
                  ) : null}
                </div>

                <div>
                  <label className="auth-register-label" htmlFor="reg-contact-email">
                    Contact Email <span className="text-[var(--primary)]">*</span>
                  </label>
                  <input
                    id="reg-contact-email"
                    type="email"
                    placeholder="official@org.gov.ph"
                    value={form.contact_email}
                    onChange={(e) => updateField("contact_email", e.target.value)}
                    className="auth-register-input"
                  />
                  {errors.contact_email ? (
                    <p className="mt-1 text-xs text-red-600" role="alert">{errors.contact_email}</p>
                  ) : null}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="auth-register-label" htmlFor="reg-contact-phone">
                    Contact Phone{" "}
                    <span className="font-normal normal-case text-[var(--text-subtle)]">(optional)</span>
                  </label>
                  <input
                    id="reg-contact-phone"
                    type="tel"
                    placeholder="+63 912 345 6789"
                    value={form.contact_phone}
                    onChange={(e) => updateField("contact_phone", e.target.value)}
                    className="auth-register-input"
                  />
                  {errors.contact_phone ? (
                    <p className="mt-1 text-xs text-red-600" role="alert">{errors.contact_phone}</p>
                  ) : null}
                </div>

                <div>
                  <label className="auth-register-label" htmlFor="reg-address">
                    Institutional Address{" "}
                    <span className="font-normal normal-case text-[var(--text-subtle)]">(optional)</span>
                  </label>
                  <div className="relative">
                    <MapPin className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-[var(--text-subtle)]" />
                    <input
                      id="reg-address"
                      type="text"
                      placeholder="City / Province"
                      value={form.address}
                      onChange={(e) => updateField("address", e.target.value)}
                      className="auth-register-input auth-register-input--with-icon"
                    />
                  </div>
                  {errors.address ? (
                    <p className="mt-1 text-xs text-red-600" role="alert">{errors.address}</p>
                  ) : null}
                </div>
              </div>

              <div>
                <label className="auth-register-label" htmlFor="reg-institutional-bg">
                  Institutional Background &amp; Brief History{" "}
                  <span className="font-normal normal-case text-[var(--text-subtle)]">(optional, rich text)</span>
                </label>
                <RichTextEditor
                  id="reg-institutional-bg"
                  ariaLabel="Institutional background and history"
                  placeholder="Describe your organization's legal mandate, history, conservation priorities, and prior research activities (supports headings, bold, bullet points, links)..."
                  value={form.institutional_background}
                  onChange={(val) => updateField("institutional_background", val)}
                  error={errors.institutional_background}
                  maxLength={20_000}
                />
              </div>

              <div className="flex justify-end pt-2">
                <Button type="button" onClick={goNext}>
                  <span>Continue</span>
                  <ArrowRight className="h-4 w-4 text-[#8AE45E]" />
                </Button>
              </div>
            </div>
          ) : null}

          {/* STEP 2: Survey Intent & Land Access */}
          {step === 2 ? (
            <div className="space-y-4">
              <div className="auth-register-callout">
                <Layers className="h-4 w-4 shrink-0" />
                <span>Describe your mangrove survey goals, coastal site, and intended UAV usage frequency.</span>
              </div>

              <div>
                <label className="auth-register-label" htmlFor="reg-reason">
                  <FileText className="h-3 w-3 shrink-0" />
                  <span>Reason for Registration &amp; Research Justification</span>
                  <span className="font-normal normal-case text-[var(--text-subtle)]">(rich text)</span>
                </label>
                <RichTextEditor
                  id="reg-reason"
                  ariaLabel="Reason for registration and research justification"
                  placeholder="Detail your mangrove conservation objectives, drone surveying methodology, ecological justification, and expected outcomes (supports headings, bold, bullet points, links)..."
                  value={form.registration_reason}
                  onChange={(val) => updateField("registration_reason", val)}
                  error={errors.registration_reason}
                  maxLength={20_000}
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="auth-register-label" htmlFor="reg-coastal-region">
                    <MapPin className="h-3 w-3 shrink-0" />
                    <span>Target Coastal Region / Municipality</span>
                  </label>
                  <input
                    id="reg-coastal-region"
                    type="text"
                    placeholder="e.g. Bais Bay, Negros Oriental"
                    value={form.target_coastal_region}
                    onChange={(e) => updateField("target_coastal_region", e.target.value)}
                    className="auth-register-input"
                  />
                  {errors.target_coastal_region ? (
                    <p className="mt-1 text-xs text-red-600" role="alert">{errors.target_coastal_region}</p>
                  ) : null}
                </div>

                <div>
                  <label className="auth-register-label" htmlFor="reg-land-access">
                    Land / Site Access Type
                  </label>
                  <select
                    id="reg-land-access"
                    value={form.land_access_type}
                    onChange={(e) => updateField("land_access_type", e.target.value as LandAccessType)}
                    className="auth-register-input"
                  >
                    <option value="">Select access type</option>
                    {LAND_ACCESS_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="auth-register-label" htmlFor="reg-site-area">
                    <TreePine className="h-3 w-3 shrink-0" />
                    <span>Estimated Mangrove Area (hectares)</span>
                  </label>
                  <input
                    id="reg-site-area"
                    type="number"
                    min="0.01"
                    step="0.01"
                    placeholder="e.g. 185"
                    value={form.target_site_area_hectares}
                    onChange={(e) => updateField("target_site_area_hectares", e.target.value)}
                    className="auth-register-input"
                  />
                  {errors.target_site_area_hectares ? (
                    <p className="mt-1 text-xs text-red-600" role="alert">{errors.target_site_area_hectares}</p>
                  ) : null}
                </div>

                <div>
                  <label className="auth-register-label" htmlFor="reg-survey-frequency">
                    <CalendarClock className="h-3 w-3 shrink-0" />
                    <span>Intended Survey Frequency</span>
                  </label>
                  <select
                    id="reg-survey-frequency"
                    value={form.intended_survey_frequency}
                    onChange={(e) => updateField("intended_survey_frequency", e.target.value as SurveyFrequency)}
                    className="auth-register-input"
                  >
                    <option value="">Select frequency</option>
                    {SURVEY_FREQUENCY_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex items-center justify-between pt-2">
                <Button
                  type="button"
                  variant="outline"
                  icon={<ArrowLeft className="h-3.5 w-3.5" />}
                  onClick={goBack}
                >
                  Back
                </Button>
                <Button type="button" onClick={goNext}>
                  <span>Continue</span>
                  <ArrowRight className="h-4 w-4 text-[#8AE45E]" />
                </Button>
              </div>
            </div>
          ) : null}

          {/* STEP 3: Personnel */}
          {step === 3 ? (
            <div className="space-y-4">
              <div className="auth-register-callout">
                <Users className="h-4 w-4 shrink-0 text-[#347f30]" />
                <span>
                  Designate your three primary staff roles. Initial workspace accounts will be provisioned for each.
                </span>
              </div>

              {PERSONNEL_ROLES.map((roleConfig) => (
                <div key={roleConfig.id} className="auth-register-surface p-4">
                  <div
                    className={`mb-3 flex flex-wrap items-center gap-2 font-mono text-xs font-semibold uppercase ${
                      roleConfig.accentClass ?? "text-[#123D36]"
                    }`}
                  >
                    {roleConfig.icon}
                    <span>
                      {roleConfig.number}. {roleConfig.title}
                    </span>
                    <span className="font-normal normal-case text-[var(--text-muted)]">
                      — {roleConfig.subtitle}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <input
                        aria-label={`${roleConfig.title} full name`}
                        type="text"
                        placeholder={roleConfig.namePlaceholder}
                        value={form[roleConfig.nameField]}
                        onChange={(e) => updateField(roleConfig.nameField, e.target.value)}
                        className="auth-register-input text-xs"
                      />
                      {errors[roleConfig.nameField] ? (
                        <p className="mt-1 text-xs text-red-600" role="alert">
                          {errors[roleConfig.nameField]}
                        </p>
                      ) : null}
                    </div>
                    <div>
                      <input
                        aria-label={`${roleConfig.title} official email`}
                        type="email"
                        placeholder="Official Email Address"
                        value={form[roleConfig.emailField]}
                        onChange={(e) => updateField(roleConfig.emailField, e.target.value)}
                        className="auth-register-input text-xs"
                      />
                      {errors[roleConfig.emailField] ? (
                        <p className="mt-1 text-xs text-red-600" role="alert">
                          {errors[roleConfig.emailField]}
                        </p>
                      ) : null}
                    </div>
                  </div>
                </div>
              ))}

              <div className="flex items-center justify-between pt-2">
                <Button
                  type="button"
                  variant="outline"
                  icon={<ArrowLeft className="h-3.5 w-3.5" />}
                  onClick={goBack}
                >
                  Back
                </Button>
                <Button type="button" onClick={goNext}>
                  <span>Continue</span>
                  <ArrowRight className="h-4 w-4 text-[#8AE45E]" />
                </Button>
              </div>
            </div>
          ) : null}

          {/* STEP 4: Compliance & Submit */}
          {step === 4 ? (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="auth-register-callout">
                <CheckSquare className="h-4 w-4 shrink-0" />
                <span>
                  Review the compliance requirements. Both acknowledgements are mandatory to proceed.
                </span>
              </div>

              <div className="auth-register-surface space-y-2 p-4 text-xs text-[var(--text-muted)]">
                <p className="mb-3 text-sm font-semibold text-[var(--text)]">Registration Summary</p>
                <div className="grid grid-cols-2 gap-x-4 gap-y-1.5">
                  <span className="font-mono text-[10px] uppercase text-[var(--text-subtle)]">Organization</span>
                  <span className="font-medium text-[var(--text)]">{form.organization_name}</span>
                  <span className="font-mono text-[10px] uppercase text-[var(--text-subtle)]">Type</span>
                  <span className="capitalize">{form.organization_type.replaceAll("_", " ")}</span>
                  <span className="font-mono text-[10px] uppercase text-[var(--text-subtle)]">Primary Contact</span>
                  <span>{form.contact_name}</span>
                  <span className="font-mono text-[10px] uppercase text-[var(--text-subtle)]">Region</span>
                  <span>{form.target_coastal_region.trim() || "—"}</span>
                  <span className="font-mono text-[10px] uppercase text-[var(--text-subtle)]">Site Area</span>
                  <span>{form.target_site_area_hectares.trim() ? `${form.target_site_area_hectares.trim()} ha` : "—"}</span>
                  <span className="font-mono text-[10px] uppercase text-[var(--text-subtle)]">Personnel</span>
                  <span>3 roles designated</span>
                </div>
              </div>

              <div className="rounded-xl border border-[var(--control-border)] bg-[var(--primary-soft)] p-4">
                <label className="flex cursor-pointer items-start gap-3">
                  <input
                    type="checkbox"
                    checked={form.caap_compliance_acknowledged}
                    onChange={(e) => updateField("caap_compliance_acknowledged", e.target.checked)}
                    className="mt-0.5 h-4 w-4 shrink-0 rounded border-[var(--control-border)] text-[#123D36] focus:ring-[#123D36]"
                  />
                  <div className="text-xs leading-relaxed text-[var(--text-muted)]">
                    <strong className="mb-0.5 block font-semibold text-[var(--text)]">
                      CAAP &amp; LGU Coastal Regulatory Acknowledgement <span className="text-[#123D36]">*</span>
                    </strong>
                    I acknowledge that all UAV autonomous flights conducted under this organization will fully
                    comply with the Civil Aviation Authority of the Philippines (CAAP) regulations, applicable
                    local LGU coastal ordinances, and DENR biodiversity survey guidelines.
                  </div>
                </label>
                {errors.caap_compliance_acknowledged ? (
                  <p className="ml-7 mt-2 text-xs text-red-600" role="alert">
                    {errors.caap_compliance_acknowledged}
                  </p>
                ) : null}
              </div>

              <div className="rounded-xl border border-[var(--control-border)] bg-[var(--primary-soft)] p-4">
                <label className="flex cursor-pointer items-start gap-3">
                  <input
                    type="checkbox"
                    checked={form.data_sharing_agreed}
                    onChange={(e) => updateField("data_sharing_agreed", e.target.checked)}
                    className="mt-0.5 h-4 w-4 shrink-0 rounded border-[var(--control-border)] text-[#123D36] focus:ring-[#123D36]"
                  />
                  <div className="text-xs leading-relaxed text-[var(--text-muted)]">
                    <strong className="mb-0.5 block font-semibold text-[var(--text)]">
                      MangroScan Data Sharing &amp; Research Use Agreement <span className="text-[#123D36]">*</span>
                    </strong>
                    I agree that survey data, species classification outputs, and geospatial layers generated
                    through MangroScan may be aggregated for national mangrove health research and disclosed
                    to authorized DENR and academic partners in anonymized form for conservation purposes.
                  </div>
                </label>
                {errors.data_sharing_agreed ? (
                  <p className="ml-7 mt-2 text-xs text-red-600" role="alert">
                    {errors.data_sharing_agreed}
                  </p>
                ) : null}
              </div>

              <div className="flex items-center justify-between pt-2">
                <Button
                  type="button"
                  variant="outline"
                  icon={<ArrowLeft className="h-3.5 w-3.5" />}
                  onClick={goBack}
                  disabled={submitting}
                >
                  Back
                </Button>
                <Button type="submit" loading={submitting}>
                  <span>{submitting ? "Submitting..." : "Submit Registration"}</span>
                  {!submitting ? <ArrowRight className="h-4 w-4 text-[#8AE45E]" /> : null}
                </Button>
              </div>
            </form>
          ) : null}

          {/* STEP 5: Success */}
          {step === 5 ? (
            <div className="px-2 py-5 text-center">
              <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl border border-[var(--control-border)] bg-[var(--primary-soft)] shadow-sm">
                <BrandLogo variant="drone" />
              </div>

              <div className="mb-3 inline-flex items-center gap-1.5 rounded-full border border-[var(--control-border)] bg-[var(--primary-soft)] px-3 py-1 font-mono text-[10px] uppercase tracking-widest text-[var(--primary)]">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#347f30]" />
                <span>Pending Administrator Review</span>
              </div>

              <h3 className="mb-2 text-xl font-semibold text-[var(--text)]">
                Registration Successfully Received
              </h3>

              <p className="mx-auto mb-5 max-w-md text-sm leading-relaxed text-[var(--text-muted)]">
                Registration for{" "}
                <strong className="text-[var(--text)]">{submittedData?.orgName}</strong> has been
                queued in the MangroScan Administrative Portal for review.
              </p>

              <div className="auth-register-surface mx-auto mb-5 max-w-md space-y-3 p-4 text-left text-xs text-[var(--text-muted)]">
                <div className="flex items-center justify-between border-b border-[var(--border)] pb-2.5">
                  <span className="font-mono text-[10px] uppercase text-[var(--text-subtle)]">
                    Reference Request ID
                  </span>
                  <span className="font-mono font-semibold text-[var(--primary)]">
                    {submittedData?.requestId?.slice(0, 8).toUpperCase() ?? "PENDING"}
                  </span>
                </div>
                <div>
                  <strong className="mb-1.5 block text-xs text-[var(--text)]">What happens next:</strong>
                  <ul className="m-0 list-none space-y-1.5 p-0 text-[var(--text-muted)]">
                    <li className="flex items-start gap-2">
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#347f30]" />
                      <span>Administrator reviews your institutional background and vetting details.</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#347f30]" />
                      <span>Upon approval, system credentials are dispatched to all designated personnel.</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#347f30]" />
                      <span>Survey site setup, flight planning, and mission tools become immediately available.</span>
                    </li>
                  </ul>
                </div>
              </div>

              <div className="flex flex-col items-center justify-center gap-3 sm:flex-row">
                <Button type="button" onClick={() => navigate("/login")}>
                  Return to Sign In
                </Button>
                <Button type="button" variant="outline" onClick={handleReset}>
                  Register Another Organization
                </Button>
              </div>
            </div>
          ) : null}

          <footer className="mt-6 border-t border-[var(--border)] pt-4 text-center">
            <p className="text-sm leading-6 text-[var(--text-muted)]">
              Already have workspace credentials?{" "}
              <Link
                className="font-semibold text-[var(--primary)] underline-offset-4 hover:underline"
                to="/login"
              >
                Sign in to Portal
              </Link>
            </p>
            <p className="mt-1.5 text-xs leading-5 text-[var(--text-subtle)]">
              Administrator?{" "}
              <Link
                className="font-semibold text-[var(--primary)] underline-offset-4 hover:underline"
                to="/admin/login"
              >
                Sign in here
              </Link>
            </p>
          </footer>
        </main>
      </div>
    </div>
  );
}
