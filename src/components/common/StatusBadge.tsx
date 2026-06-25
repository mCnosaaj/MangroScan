interface StatusBadgeProps {
  status: string;
}

export function StatusBadge({ status }: StatusBadgeProps) {
  const modifier = status.toLowerCase().replaceAll(" ", "-");
  return <span className={`status-badge status-badge--${modifier}`}>{status}</span>;
}
