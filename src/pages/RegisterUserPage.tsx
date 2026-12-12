import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { Link } from "react-router-dom";
import { authApi, type RegistrationOptions, type UserRegistrationPayload, type UserRegistrationResult } from "../api/auth";
import { ApiError } from "../api/client";
import { AccessPage } from "../components/auth/AccessPage";
import { PasswordField } from "../components/auth/PasswordField";
import { AppFormField, AppFormGrid, AppInput, AppSelect } from "../components/common/AppForm";
import { Button } from "../components/common/Button";

type Organization = RegistrationOptions["organizations"][number];
type Fields = Partial<Record<keyof UserRegistrationPayload, string>>;

const INITIAL = {
  first_name: "", middle_name: "", last_name: "", username: "", email: "",
  role_code: "", department: "", position_title: "", password: "", password_confirmation: "",
};

interface SearchResult {
  search: string;
  attempt: number;
  data?: RegistrationOptions;
  error?: string;
}

function OrganizationSearch({ result, loading, selected, search, onSearch, onSelect, onRetry, error }: {
  result?: SearchResult;
  loading: boolean;
  selected?: Organization;
  search: string;
  onSearch: (value: string) => void;
  onSelect: (value: Organization | undefined) => void;
  onRetry: () => void;
  error?: string;
}) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const input = useRef<HTMLInputElement>(null);
  const options = loading ? [] : (result?.data?.organizations ?? []);
  const expanded = open && !selected;

  const select = (organization: Organization) => {
    onSelect(organization);
    setActive(-1);
    setOpen(false);
    input.current?.focus();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (selected) return;
    if (event.key === "Escape" && expanded) {
      setOpen(false);
      setActive(-1);
      event.preventDefault();
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      setOpen(true);
      if (!options.length) return;
      const next = event.key === "ArrowDown" ? (active + 1) % options.length : (active <= 0 ? options.length - 1 : active - 1);
      setActive(next);
      document.getElementById("organization-option-" + next)?.scrollIntoView({ block: "nearest" });
    } else if (event.key === "Enter" && expanded && options[active]) {
      event.preventDefault();
      select(options[active]);
    }
  };

  return (
    <AppFormField error={error} htmlFor="organization_id" label="Organization">
      <div className="organization-search" onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) {
          setOpen(false);
          setActive(-1);
        }
      }}>
        <AppInput
          ref={input}
          id="organization_id"
          role="combobox"
          aria-required="true"
          aria-autocomplete="list"
          aria-controls="organization-results"
          aria-expanded={expanded}
          aria-invalid={error ? true : undefined}
          aria-activedescendant={expanded && options[active] ? "organization-option-" + active : undefined}
          aria-describedby={error ? "organization_id-error" : "organization-search-help"}
          autoComplete="off"
          maxLength={120}
          value={selected?.organization_name ?? search}
          placeholder="Search by organization name"
          readOnly={Boolean(selected)}
          onFocus={() => { if (!selected) setOpen(true); }}
          onKeyDown={onKeyDown}
          onChange={(event) => {
            setOpen(true);
            setActive(-1);
            onSearch(event.target.value);
          }}
        />
        {selected ? (
          <div className="organization-selected" id="organization-search-help">
            <span>Selected organization</span>
            <Button size="sm" type="button" variant="ghost" onClick={() => {
              onSelect(undefined);
              setOpen(true);
              input.current?.focus();
            }}>Change organization</Button>
          </div>
        ) : <small className="app-field__help" id="organization-search-help">Select your institution before submitting a membership request.</small>}

        <div hidden={!expanded} className="organization-results">
          {loading && <p role="status">Searching organizations…</p>}
          {!loading && result?.error && (
            <div className="organization-search-error">
              <p role="alert">{result.error}</p>
              <Button variant="outline" size="sm" type="button" onClick={onRetry}>Retry search</Button>
            </div>
          )}
          {!loading && !result?.error && options.length === 0 && <p role="status">No eligible organizations match your search.</p>}
          <ul aria-label="Matching organizations" id="organization-results" role="listbox">
            {options.map((organization, index) => (
              <li key={organization.organization_id} role="option"
                id={"organization-option-" + index}
                aria-selected={index === active}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => select(organization)}>
                {organization.organization_name}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </AppFormField>
  );
}

export function RegisterUserPage() {
  const [form, setForm] = useState(INITIAL);
  const [selected, setSelected] = useState<Organization>();
  const [search, setSearch] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<SearchResult>();
  const [options, setOptions] = useState<RegistrationOptions>();
  const [errors, setErrors] = useState<Fields>({});
  const [error, setError] = useState<string>();
  const [submitting, setSubmitting] = useState(false);
  const [receipt, setReceipt] = useState<UserRegistrationResult>();
  const query = search.trim();
  const loading = result?.search !== query || result?.attempt !== attempt;

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      void authApi.getRegistrationOptions(query, controller.signal).then((data) => {
        if (controller.signal.aborted) return;
        setResult({ search: query, attempt, data });
        setOptions(data);
      }).catch(() => {
        if (!controller.signal.aborted) setResult({ search: query, attempt, error: "Could not load organizations. Check your connection and try again." });
      });
    }, 280);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [query, attempt]);

  const update = (name: keyof typeof INITIAL, value: string) => {
    setForm((current) => ({ ...current, [name]: value }));
    if (errors[name]) setErrors((current) => ({ ...current, [name]: undefined }));
  };

  const showErrors = (fields: Fields) => {
    setErrors(fields);
    const first = Object.keys(fields)[0];
    if (first) window.requestAnimationFrame(() => document.getElementById(first)?.focus());
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) return;
    setError(undefined);
    if (!selected) {
      showErrors({ organization_id: "Select an organization from the search results." });
      return;
    }
    if (form.password !== form.password_confirmation) {
      showErrors({ password_confirmation: "The passwords do not match." });
      return;
    }
    setSubmitting(true);
    setErrors({});
    try {
      const submission = await authApi.registerUser({
        ...form,
        organization_id: selected.organization_id,
        first_name: form.first_name.trim(),
        middle_name: form.middle_name.trim() || undefined,
        last_name: form.last_name.trim(),
        username: form.username.trim(),
        email: form.email.trim(),
        department: form.department.trim(),
        position_title: form.position_title.trim() || undefined,
      });
      setReceipt(submission);
    } catch (failure) {
      const fields = failure instanceof ApiError ? Object.fromEntries(
        Object.entries(failure.fieldErrors).filter(([, messages]) => messages.length).map(([name, messages]) => [name, messages[0]]),
      ) : {};
      if (Object.keys(fields).length) showErrors(fields);
      else setError(failure instanceof Error ? failure.message : "The membership request could not be submitted.");
    } finally {
      setSubmitting(false);
    }
  };

  const accessibility = (name: keyof typeof INITIAL) => ({
    id: name,
    name,
    "aria-invalid": errors[name] ? true : undefined,
    "aria-describedby": errors[name] ? name + "-error" : undefined,
  });

  const input = (name: keyof typeof INITIAL, label: string, autoComplete: string, maxLength: number, optional = false, email = false) => (
    <AppFormField error={errors[name]} htmlFor={name} label={label} optional={optional}>
      <AppInput {...accessibility(name)} autoComplete={autoComplete} type={email ? "email" : "text"} maxLength={maxLength}
        required={!optional} value={form[name]} onChange={(event) => update(name, event.target.value)} />
    </AppFormField>
  );

  if (receipt) return (
    <AccessPage title="Membership request submitted" description={receipt.organization_name ?? selected?.organization_name}>
      <section className="application-panel">
        <h2>Pending administrator review</h2>
        <p>An administrator will verify your organization, department, and requested role. You can sign in with the password you created after your account is approved.</p>
        <dl className="application-summary">
          <div><dt>Application reference</dt><dd>{receipt.registration_id}</dd></div>
          <div><dt>Account email</dt><dd>{receipt.email}</dd></div>
        </dl>
        <Link className="button button--primary" to="/login">Return to sign in</Link>
      </section>
    </AccessPage>
  );

  return (
    <AccessPage title="Join an organization" description="Request access to an existing MangroScan organization. Your account becomes active after administrator approval.">
      <form className="application-panel membership-form" onSubmit={submit}>
        {error && <p className="access-feedback" role="alert">{error}</p>}
        <fieldset className="application-fields" disabled={submitting}>
          <legend>Organization and role</legend>
          <OrganizationSearch
            loading={loading}
            result={result}
            selected={selected}
            search={search}
            error={errors.organization_id}
            onSearch={setSearch}
            onSelect={(value) => { setSelected(value); setErrors((current) => ({ ...current, organization_id: undefined })); }}
            onRetry={() => setAttempt((current) => current + 1)}
          />
          <AppFormGrid>
            <AppFormField error={errors.department} htmlFor="department" label="Department">
              <AppInput {...accessibility("department")} list="membership-departments" required maxLength={120}
                value={form.department} onChange={(event) => update("department", event.target.value)} />
              <datalist id="membership-departments">
                {options?.departments.map((department) => <option key={department} value={department} />)}
              </datalist>
            </AppFormField>
            <AppFormField error={errors.role_code} htmlFor="role_code" label="Requested role">
              <AppSelect {...accessibility("role_code")} required value={form.role_code} onChange={(event) => update("role_code", event.target.value)}>
                <option value="">Select a role</option>
                {options?.roles.map((role) => <option key={role.role_code} value={role.role_code}>{role.role_name}</option>)}
              </AppSelect>
            </AppFormField>
          </AppFormGrid>
          {input("position_title", "Position title", "organization-title", 100, true)}
        </fieldset>
        <fieldset className="application-fields" disabled={submitting}>
          <legend>Account details</legend>
          <AppFormGrid>
            {input("first_name", "First name", "given-name", 100)}
            {input("last_name", "Last name", "family-name", 100)}
            {input("middle_name", "Middle name", "additional-name", 100, true)}
            {input("username", "Username", "username", 80)}
          </AppFormGrid>
          {input("email", "Work email address", "email", 150, false, true)}
          <AppFormGrid>
            <PasswordField name="password" autoComplete="new-password" minLength={8} error={errors.password}
              value={form.password} onChange={(value) => update("password", value)} />
            <PasswordField name="password_confirmation" autoComplete="new-password" label="Confirm password" error={errors.password_confirmation}
              value={form.password_confirmation} onChange={(value) => update("password_confirmation", value)} />
          </AppFormGrid>
          <p className="application-hint">Use at least eight characters with upper and lowercase letters, a number, and a symbol.</p>
        </fieldset>
        <footer className="application-actions">
          <Button loading={submitting} type="submit">{submitting ? "Submitting…" : "Submit membership request"}</Button>
        </footer>
      </form>
    </AccessPage>
  );
}
