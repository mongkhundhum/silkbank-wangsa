import React from 'react';

const THAI_MONTHS = [
  'มกราคม',
  'กุมภาพันธ์',
  'มีนาคม',
  'เมษายน',
  'พฤษภาคม',
  'มิถุนายน',
  'กรกฎาคม',
  'สิงหาคม',
  'กันยายน',
  'ตุลาคม',
  'พฤศจิกายน',
  'ธันวาคม',
];

const YEAR_BE_OPTIONS = Array.from({ length: 21 }, (_, i) => 2560 + i); // 2560 - 2580

function daysInMonth(ceYear: number, month1To12: number): number {
  return new Date(ceYear, month1To12, 0).getDate();
}

function parseIsoDate(iso: string): { ceYear: number; month: number; day: number } {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec((iso || '').trim());
  if (match) {
    const ceYear = Number(match[1]);
    const month = Math.min(12, Math.max(1, Number(match[2])));
    const maxDay = daysInMonth(ceYear, month);
    const day = Math.min(maxDay, Math.max(1, Number(match[3])));
    return { ceYear, month, day };
  }
  const now = new Date();
  return { ceYear: now.getFullYear(), month: now.getMonth() + 1, day: now.getDate() };
}

function toIsoDate(ceYear: number, month1To12: number, day: number): string {
  const maxDay = daysInMonth(ceYear, month1To12);
  const clampedDay = Math.min(maxDay, Math.max(1, day));
  const y = String(ceYear).padStart(4, '0');
  const m = String(month1To12).padStart(2, '0');
  const d = String(clampedDay).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

interface ThaiDateInlinePickerProps {
  value: string; // YYYY-MM-DD (CE ISO)
  onChange: (nextIso: string) => void;
  ariaLabelPrefix?: string;
}

export const ThaiDateInlinePicker: React.FC<ThaiDateInlinePickerProps> = ({
  value,
  onChange,
  ariaLabelPrefix = 'วันที่',
}) => {
  const { ceYear, month, day } = parseIsoDate(value);
  const beYear = ceYear + 543;
  const maxDay = daysInMonth(ceYear, month);
  const yearOptions = YEAR_BE_OPTIONS.includes(beYear)
    ? YEAR_BE_OPTIONS
    : [...YEAR_BE_OPTIONS, beYear].sort((a, b) => a - b);

  const selectCls =
    'min-h-[30px] rounded-md border border-[#D9CEB8] bg-[#FCF9F2] px-1.5 py-0.5 text-xs font-medium text-stone-800 focus:border-[#1B365D] focus:outline-none';

  return (
    <span className="no-print inline-flex items-center gap-1">
      <select
        value={day}
        onChange={(e) => onChange(toIsoDate(ceYear, month, Number(e.target.value)))}
        aria-label={`วัน (${ariaLabelPrefix})`}
        className={`${selectCls} w-12 text-center font-mono tabular-nums`}
      >
        {Array.from({ length: maxDay }, (_, i) => i + 1).map((d) => (
          <option key={d} value={d}>
            {d}
          </option>
        ))}
      </select>
      <select
        value={month}
        onChange={(e) => onChange(toIsoDate(ceYear, Number(e.target.value), day))}
        aria-label={`เดือน (${ariaLabelPrefix})`}
        className={selectCls}
      >
        {THAI_MONTHS.map((label, idx) => (
          <option key={label} value={idx + 1}>
            {label}
          </option>
        ))}
      </select>
      <select
        value={beYear}
        onChange={(e) => onChange(toIsoDate(Number(e.target.value) - 543, month, day))}
        aria-label={`ปี พ.ศ. (${ariaLabelPrefix})`}
        className={`${selectCls} w-[4.6rem] text-center font-mono tabular-nums`}
      >
        {yearOptions.map((y) => (
          <option key={y} value={y}>
            {y}
          </option>
        ))}
      </select>
    </span>
  );
};
