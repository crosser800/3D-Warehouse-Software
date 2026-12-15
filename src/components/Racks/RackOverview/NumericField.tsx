import { useState, type FocusEvent, type KeyboardEvent } from "react";

type NumericFieldProps = {
  value: number;
  onValueChange: (value: number) => void;
  onFocus?: (event: FocusEvent<HTMLInputElement>) => void;
  min?: number;
  max?: number;
  step?: number;
  integer?: boolean;
  ariaLabel?: string;
  id?: string;
};

const roundToStep = (val: number, step: number) => {
  const decimals = (String(step).split(".")[1] ?? "").length;
  return Number(val.toFixed(decimals));
};

export default function NumericField({
  value,
  onValueChange,
  onFocus,
  min,
  max,
  step,
  integer = false,
  ariaLabel,
  id,
}: NumericFieldProps) {
  const [isFocused, setIsFocused] = useState(false);
  const [draftText, setDraftText] = useState(String(value));

  const clamp = (num: number) =>
    Math.min(max ?? Infinity, Math.max(min ?? -Infinity, integer ? Math.round(num) : num));

  const change = (raw: string) => {
    const next = raw === "." || raw === "," ? `0${raw}` : raw;
    const pattern = integer ? /^-?\d*$/ : /^-?\d*(?:[.,]\d*)?$/;
    if (!pattern.test(next)) return;
    setDraftText(next);
    if (next === "" || next === "-" || next.endsWith(".") || next.endsWith(",")) return;
    const parsed = Number(next.replace(",", "."));
    if (Number.isFinite(parsed)) onValueChange(parsed);
  };

  const keyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowUp" || event.key === "ArrowDown") {
      event.preventDefault();
      const delta = (step ?? 1) * (event.shiftKey ? 10 : 1) * (event.key === "ArrowUp" ? 1 : -1);
      const parsed = Number(draftText.replace(",", "."));
      const base = Number.isFinite(parsed) ? parsed : value;
      const next = clamp(roundToStep(base + delta, step ?? 1));
      setDraftText(String(next));
      onValueChange(next);
      return;
    }
    if (draftText === "0" && /^[1-9]$/.test(event.key) &&
        event.currentTarget.selectionStart === event.currentTarget.selectionEnd) {
      event.preventDefault();
      change(event.key);
    }
  };

  return (
    <input
      id={id}
      type="text"
      role="spinbutton"
      inputMode={integer ? "numeric" : "decimal"}
      value={isFocused ? draftText : String(value)}
      onKeyDown={keyDown}
      onChange={(event) => change(event.target.value)}
      onFocus={(event) => {
        setIsFocused(true);
        setDraftText(String(value));
        onFocus?.(event);
      }}
      onBlur={() => {
        setIsFocused(false);
        const parsed = Number(draftText.replace(",", "."));
        if (draftText !== "" && draftText !== "-" && Number.isFinite(parsed)) {
          const constrained = clamp(parsed);
          if (constrained !== value) onValueChange(constrained);
          setDraftText(String(constrained));
        } else {
          setDraftText(String(value));
        }
      }}
      aria-label={ariaLabel}
      aria-valuenow={value}
      aria-valuemin={min}
      aria-valuemax={max}
      data-step={step}
    />
  );
}
