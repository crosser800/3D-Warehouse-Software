import { useEffect, useRef, useState, type FocusEvent, type KeyboardEvent } from "react";

type NumericFieldProps = {
  value: number;
  onValueChange: (value: number) => void;
  onFocus?: (event: FocusEvent<HTMLInputElement>) => void;
  min?: number;
  max?: number;
  step?: number;
  integer?: boolean;
};

export default function NumericField({ value, onValueChange, onFocus, min, max, step, integer = false }: NumericFieldProps) {
  const [text, setText] = useState(String(value));
  const focused = useRef(false);

  useEffect(() => {
    if (!focused.current) setText(String(value));
  }, [value]);

  const change = (raw: string) => {
    const next = raw === "." || raw === "," ? `0${raw}` : raw;
    const pattern = integer ? /^-?\d*$/ : /^-?\d*(?:[.,]\d*)?$/;
    if (!pattern.test(next)) return;
    setText(next);
    if (next === "" || next === "-" || next.endsWith(".") || next.endsWith(",")) return;
    const parsed = Number(next.replace(",", "."));
    if (Number.isFinite(parsed)) onValueChange(parsed);
  };

  const keyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (text === "0" && /^[1-9]$/.test(event.key) &&
        event.currentTarget.selectionStart === event.currentTarget.selectionEnd) {
      event.preventDefault();
      change(event.key);
    }
  };

  return (
    <input
      type="text"
      inputMode={integer ? "numeric" : "decimal"}
      value={text}
      onKeyDown={keyDown}
      onChange={(event) => change(event.target.value)}
      onFocus={(event) => { focused.current = true; onFocus?.(event); }}
      onBlur={() => {
        focused.current = false;
        const parsed = Number(text.replace(",", "."));
        if (text !== "" && text !== "-" && Number.isFinite(parsed)) {
          const constrained = Math.min(max ?? Infinity, Math.max(min ?? -Infinity, parsed));
          if (constrained !== value) onValueChange(constrained);
          setText(String(constrained));
        } else setText(String(value));
      }}
      aria-valuemin={min}
      aria-valuemax={max}
      data-step={step}
    />
  );
}
