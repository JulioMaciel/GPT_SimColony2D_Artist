import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

export const GuidanceContext = createContext(false);

/** Keep optional instructions one click away without hiding errors or saved content. */
export function Help({ children, summary = "How it works", className = "" }: {
  children: ReactNode;
  summary?: string;
  className?: string;
}) {
  const showGuidance = useContext(GuidanceContext);
  const [open, setOpen] = useState(showGuidance);
  useEffect(() => setOpen(showGuidance), [showGuidance]);
  return <details className={`ui-help ${className}`} open={open}
    onToggle={(event) => setOpen(event.currentTarget.open)}>
    <summary>{summary}</summary>
    <div className="ui-help-content">{children}</div>
  </details>;
}
