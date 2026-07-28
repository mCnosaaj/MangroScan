type BrandLogoProps = {
  className?: string;
  variant?: "adaptive" | "full" | "drone";
};

const FULL_LOGO = "/logos/MangroScan%20Logo.png";
const DRONE_LOGO = "/logos/MangroScan%20Drone%20Logo.png";

export function BrandLogo({ className = "", variant = "full" }: BrandLogoProps) {
  return (
    <span aria-label="MangroScan" className={`brand-logo brand-logo--${variant} ${className}`} role="img">
      {variant !== "drone" ? <img aria-hidden="true" className="brand-logo__full" src={FULL_LOGO}/> : null}
      {variant !== "full" ? <img aria-hidden="true" className="brand-logo__drone" src={DRONE_LOGO}/> : null}
    </span>
  );
}
