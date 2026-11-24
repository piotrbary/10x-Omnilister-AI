import { useState, useRef, useEffect } from "react";

export type StatusType = "idle" | "info" | "progress" | "success" | "error";

export interface StatusEntry {
  type: StatusType;
  message?: string;
  percent?: number;
}

const COLORS: Record<StatusType, { bar: string; dot: string; text: string; btnBorder: string }> = {
  idle: {
    bar: "bg-ds-surface border-ds-border",
    dot: "bg-ds-disabled",
    text: "text-ds-subtle",
    btnBorder: "border-ds-border-strong",
  },
  info: {
    bar: "bg-ds-surface border-ds-border",
    dot: "bg-ds-muted",
    text: "text-ds-muted",
    btnBorder: "border-ds-border-strong",
  },
  progress: {
    bar: "bg-ds-info-soft border-ds-info/25",
    dot: "bg-ds-info",
    text: "text-ds-info",
    btnBorder: "border-ds-info/40",
  },
  success: {
    bar: "bg-ds-success-soft border-ds-success/25",
    dot: "bg-ds-success",
    text: "text-ds-success",
    btnBorder: "border-ds-success/40",
  },
  error: {
    bar: "bg-ds-danger-soft border-ds-danger/25",
    dot: "bg-ds-danger",
    text: "text-ds-danger",
    btnBorder: "border-ds-danger/40",
  },
};

interface StatusBarProps {
  entry: StatusEntry;
}

export default function StatusBar({ entry }: StatusBarProps) {
  const [expanded, setExpanded] = useState(false);
  const [isClamped, setIsClamped] = useState(false);
  const textRef = useRef<HTMLSpanElement>(null);
  const c = COLORS[entry.type];

  useEffect(() => {
    setExpanded(false);
    const timer = setTimeout(() => {
      if (textRef.current) {
        setIsClamped(textRef.current.scrollHeight > textRef.current.clientHeight + 2);
      }
    }, 60);
    return () => {
      clearTimeout(timer);
    };
  }, [entry.message, entry.type]);

  const message = entry.message ?? (entry.type === "idle" ? "Gotowy" : "");
  const toggleClass = `shrink-0 cursor-pointer rounded-[4px] border bg-transparent px-2 py-px mt-0.5 text-[11px] whitespace-nowrap focus-visible:shadow-ds-focus ${c.text} ${c.btnBorder}`;

  return (
    <div className={`border-b ${c.bar}`}>
      <div className="flex min-h-[30px] items-start gap-2 px-5 py-[5px]">
        {/* Indicator dot */}
        <div className={`mt-[5px] size-[7px] shrink-0 rounded-full ${c.dot}`} />

        {/* Message text — clamped to 2 lines unless expanded */}
        <span
          ref={textRef}
          className={`flex-1 overflow-hidden text-xs leading-normal ${c.text}`}
          style={{
            display: "-webkit-box",
            WebkitBoxOrient: "vertical",
            WebkitLineClamp: expanded ? "unset" : 2,
          }}
        >
          {message}
        </span>

        {/* Progress bar */}
        {entry.type === "progress" && entry.percent !== undefined && (
          <div className="flex shrink-0 items-center gap-1.5 pt-[3px]">
            <div className="bg-ds-info/20 h-[3px] w-[90px] rounded-[2px]">
              <div
                className="bg-ds-info h-full rounded-[2px] transition-[width] duration-200"
                style={{ width: `${entry.percent}%` }}
              />
            </div>
            <span className="text-ds-info text-[11px] tabular-nums">{entry.percent}%</span>
          </div>
        )}

        {/* Szczegóły / Zwiń */}
        {isClamped && !expanded && (
          <button
            onClick={() => {
              setExpanded(true);
            }}
            className={toggleClass}
          >
            Szczegóły
          </button>
        )}
        {expanded && (
          <button
            onClick={() => {
              setExpanded(false);
            }}
            className={toggleClass}
          >
            Zwiń
          </button>
        )}
      </div>
    </div>
  );
}
