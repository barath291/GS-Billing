const SMALL = [
  'Zero',
  'One',
  'Two',
  'Three',
  'Four',
  'Five',
  'Six',
  'Seven',
  'Eight',
  'Nine',
  'Ten',
  'Eleven',
  'Twelve',
  'Thirteen',
  'Fourteen',
  'Fifteen',
  'Sixteen',
  'Seventeen',
  'Eighteen',
  'Nineteen'
];

const TENS = [
  '',
  '',
  'Twenty',
  'Thirty',
  'Forty',
  'Fifty',
  'Sixty',
  'Seventy',
  'Eighty',
  'Ninety'
];

const SCALE: Array<[number, string]> = [
  [10_000_000, 'Crore'],
  [100_000, 'Lakh'],
  [1_000, 'Thousand'],
  [100, 'Hundred']
];

function say(n: number): string {
  if (n < 20) return SMALL[n];
  for (const [unit, label] of SCALE) {
    if (n >= unit) {
      const head = Math.floor(n / unit);
      const rest = n % unit;
      return `${say(head)} ${label}${rest ? ` ${say(rest)}` : ''}`;
    }
  }
  const ten = Math.floor(n / 10);
  const unit = n % 10;
  return `${TENS[ten]}${unit ? ` ${SMALL[unit]}` : ''}`;
}

export function numberToIndianWords(amount: number): string {
  const rounded = Math.max(0, Math.round(Number(amount) || 0));
  return `Rupees ${say(rounded)} Only`;
}
