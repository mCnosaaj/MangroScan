interface StatusBadgeProps {
  status: string;
}

export function StatusBadge({ status }: StatusBadgeProps) {
  const modifier = status.toLowerCase().replaceAll("_", "-").replaceAll(" ", "-");
  const display = status.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
  return <span className={`status-badge status-badge--${modifier}`}>{display}</span>;
}
