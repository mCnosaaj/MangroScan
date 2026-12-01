import { useState, type MouseEvent } from "react";

interface ExpandableTextProps {
  text?: string | null;
  maxChars?: number;
  fallback?: string;
  className?: string;
  inline?: boolean;
  stopPropagation?: boolean;
}

function truncateAtWordBoundary(value: string, maxChars: number): string {
  if (value.length <= maxChars) return value;
  const sliced = value.slice(0, maxChars);
  const lastSpace = sliced.lastIndexOf(" ");
  if (lastSpace > Math.floor(maxChars * 0.6)) {
    return sliced.slice(0, lastSpace).trimEnd();
  }
  return sliced.trimEnd();
}

export function ExpandableText({
  text,
  maxChars = 160,
  fallback = "",
  className = "",
  inline = false,
  stopPropagation = false,
}: ExpandableTextProps) {
  const [expanded, setExpanded] = useState(false);
  const normalized = (text ?? "").trim();

  if (!normalized) {
    if (!fallback) return null;
    return inline ? <span className={className}>{fallback}</span> : <p className={className}>{fallback}</p>;
  }

  const shouldTruncate = normalized.length > maxChars;
  const visibleText = !shouldTruncate || expanded
    ? normalized
    : `${truncateAtWordBoundary(normalized, maxChars)}…`;

  const handleToggle = (event: MouseEvent<HTMLButtonElement>) => {
    if (stopPropagation) {
      event.preventDefault();
      event.stopPropagation();
    }
    setExpanded((current) => !current);
  };

  const content = (
    <>
      <span>{visibleText}</span>
      {shouldTruncate ? (
        <button
          aria-expanded={expanded}
          className="expandable-text__toggle"
          onClick={handleToggle}
          type="button"
        >
          {expanded ? "See less" : "See more"}
        </button>
      ) : null}
    </>
  );

  if (inline) {
    return <span className={`expandable-text ${className}`.trim()}>{content}</span>;
  }

  return <p className={`expandable-text ${className}`.trim()}>{content}</p>;
}
