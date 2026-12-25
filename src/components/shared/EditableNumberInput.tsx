import React, { useEffect, useRef, useState } from 'react';

interface EditableNumberInputProps {
  id?: string;
  value: number | '';
  min: number;
  max?: number;
  placeholder?: string;
  ariaLabel?: string;
  allowEmpty?: boolean;
  /** Optional live callback invoked when the typed value is already within [min, max] (or empty when allowEmpty is true), without rewriting the displayed text while focused. */
  commitLiveInRange?: boolean;
  disabled?: boolean;
  className?: string;
  onCommit: (rawValue: string) => void;
}

/**
 * Numeric text input that allows free typing, deleting, and clearing while focused.
 * Clamping and normalization only occur once committed (blur / Enter) or when
 * already strictly inside [min, max], preventing cursor jumps and premature clamping.
 */
export function EditableNumberInput({
  id,
  value,
  min,
  max,
  placeholder,
  ariaLabel,
  allowEmpty = false,
  commitLiveInRange = true,
  disabled = false,
  className = '',
  onCommit,
}: EditableNumberInputProps) {
  const formatProp = (v: number | '') => (v === '' ? '' : String(v));
  const [text, setText] = useState<string>(() => formatProp(value));
  const isFocusedRef = useRef(false);
  const skipNextBlurCommitRef = useRef(false);
  const initialOnFocusRef = useRef<string>(formatProp(value));

  useEffect(() => {
    if (!isFocusedRef.current) {
      setText(formatProp(value));
    }
  }, [value]);

  const isInRange = (num: number) =>
    Number.isFinite(num) && num >= min && (max === undefined || num <= max);

  const commitFinal = (raw: string) => {
    const trimmed = raw.trim();
    if (!trimmed) {
      if (allowEmpty) {
        onCommit('');
        setText('');
      } else {
        setText(formatProp(value));
      }
      return;
    }

    const parsed = Number(trimmed);
    if (!Number.isFinite(parsed)) {
      setText(formatProp(value));
      return;
    }

    const rounded = Math.round(parsed);
    const clamped =
      max !== undefined
        ? Math.max(min, Math.min(max, rounded))
        : Math.max(min, rounded);
    onCommit(String(clamped));
    setText(String(clamped));
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const digitsOnly = e.target.value.replace(/[^\d]/g, '');
    setText(digitsOnly);

    if (!commitLiveInRange) return;
    if (!digitsOnly) {
      if (allowEmpty) onCommit('');
      return;
    }
    const parsed = Number(digitsOnly);
    if (isInRange(parsed)) {
      onCommit(String(Math.round(parsed)));
    }
  };

  const handleFocus = (e: React.FocusEvent<HTMLInputElement>) => {
    isFocusedRef.current = true;
    skipNextBlurCommitRef.current = false;
    initialOnFocusRef.current = formatProp(value);
    e.currentTarget.select();
  };

  const handleBlur = () => {
    isFocusedRef.current = false;
    if (skipNextBlurCommitRef.current) {
      skipNextBlurCommitRef.current = false;
      return;
    }
    commitFinal(text);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      e.currentTarget.blur();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      const restored = initialOnFocusRef.current;
      isFocusedRef.current = false;
      skipNextBlurCommitRef.current = true;
      setText(restored);
      if (restored !== formatProp(value)) {
        onCommit(restored);
      }
      e.currentTarget.blur();
    }
  };

  return (
    <input
      id={id}
      type="text"
      inputMode="numeric"
      pattern="[0-9]*"
      disabled={disabled}
      value={text}
      placeholder={placeholder}
      aria-label={ariaLabel}
      onChange={handleChange}
      onFocus={handleFocus}
      onBlur={handleBlur}
      onKeyDown={handleKeyDown}
      className={className}
    />
  );
}
