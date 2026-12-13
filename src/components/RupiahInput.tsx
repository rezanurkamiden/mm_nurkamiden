import React from 'react';

interface RupiahInputProps {
  value: string | number;
  onChangeValue: (digits: string) => void;
  placeholder?: string;
  className?: string;
  style?: React.CSSProperties;
}

export const RupiahInput: React.FC<RupiahInputProps> = ({
  value,
  onChangeValue,
  placeholder = '0',
  className = 'form-input',
  style,
}) => {
  const rawDigits = String(value ?? '').replace(/\D/g, '');
  const formatted = rawDigits
    ? Number(rawDigits).toLocaleString('id-ID')
    : '';

  return (
    <input
      type="text"
      inputMode="numeric"
      className={className}
      style={style}
      placeholder={placeholder}
      value={formatted}
      onChange={(e) => {
        const nextDigits = e.target.value.replace(/\D/g, '');
        onChangeValue(nextDigits);
      }}
    />
  );
};
