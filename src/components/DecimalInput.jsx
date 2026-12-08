import React, { useState, useEffect, useRef } from 'react';
import { sanitizeDecimalInput, parseDecimal } from '../utils/numberInput';

/**
 * Controlled numeric/decimal input that:
 * - Accepts Arabic/Persian digits and converts them automatically to English digits
 * - Accepts both '.' and ',' / '٫' as decimal separators
 * - Preserves intermediate typing states like "", "0.", "15.", ".5" without snapping to 0
 * - Commits clean numeric value on change (when valid) and normalizes cleanly on blur
 */
export default function DecimalInput({
  value,
  onChange,
  onNumericChange,
  min,
  max,
  decimals = 4,
  allowNegative = false,
  placeholder = '0.00',
  className = '',
  required = false,
  disabled = false,
  title,
  id,
  name,
  autoFocus = false,
}) {
  const formatPropValue = (v) => {
    if (v === '' || v === null || v === undefined) return '';
    return String(v);
  };

  const [text, setText] = useState(() => formatPropValue(value));
  const focusedRef = useRef(false);

  useEffect(() => {
    if (!focusedRef.current) {
      setText(formatPropValue(value));
    }
  }, [value]);

  const clamp = (num) => {
    let out = num;
    if (typeof min === 'number' && out < min) out = min;
    if (typeof max === 'number' && out > max) out = max;
    return out;
  };

  const handleChange = (e) => {
    const cleaned = sanitizeDecimalInput(e.target.value, {
      allowNegative,
      maxDecimals: decimals,
    });
    setText(cleaned);

    if (onChange) {
      onChange(cleaned);
    }
    if (onNumericChange) {
      if (cleaned === '' || cleaned === '.' || cleaned === '-' || cleaned === '-.') {
        onNumericChange(typeof min === 'number' && min > 0 ? min : 0);
      } else {
        onNumericChange(clamp(parseDecimal(cleaned, 0)));
      }
    }
  };

  const handleFocus = () => {
    focusedRef.current = true;
  };

  const handleBlur = () => {
    focusedRef.current = false;
    if (text === '' || text === '.' || text === '-' || text === '-.') {
      if (typeof min === 'number' && min > 0) {
        const str = String(min);
        setText(str);
        if (onChange) onChange(str);
        if (onNumericChange) onNumericChange(min);
      } else {
        setText('');
        if (onChange) onChange('');
        if (onNumericChange) onNumericChange(0);
      }
      return;
    }

    const parsed = clamp(parseDecimal(text, 0));
    const normalizedStr = String(parsed);
    setText(normalizedStr);
    if (onChange) onChange(normalizedStr);
    if (onNumericChange) onNumericChange(parsed);
  };

  return (
    <input
      id={id}
      name={name}
      type="text"
      inputMode="decimal"
      dir="ltr"
      autoComplete="off"
      autoFocus={autoFocus}
      required={required}
      disabled={disabled}
      title={title}
      placeholder={placeholder}
      value={text}
      onFocus={handleFocus}
      onBlur={handleBlur}
      onChange={handleChange}
      className={className}
    />
  );
}
