export interface CountryDialCode {
  iso: string;
  name: string;
  dialCode: string;
  flag: string;
  sample: string;
}

export const COUNTRY_DIAL_CODES: readonly CountryDialCode[] = [
  { iso: 'IN', name: 'India', dialCode: '+91', flag: '🇮🇳', sample: '9876543210' },
  { iso: 'PK', name: 'Pakistan', dialCode: '+92', flag: '🇵🇰', sample: '3001234567' },
  { iso: 'BD', name: 'Bangladesh', dialCode: '+880', flag: '🇧🇩', sample: '1712345678' },
  { iso: 'AE', name: 'United Arab Emirates', dialCode: '+971', flag: '🇦🇪', sample: '501234567' },
  { iso: 'SA', name: 'Saudi Arabia', dialCode: '+966', flag: '🇸🇦', sample: '501234567' },
  { iso: 'NP', name: 'Nepal', dialCode: '+977', flag: '🇳🇵', sample: '9841234567' },
  { iso: 'LK', name: 'Sri Lanka', dialCode: '+94', flag: '🇱🇰', sample: '712345678' },
  { iso: 'AF', name: 'Afghanistan', dialCode: '+93', flag: '🇦🇫', sample: '701234567' },
  { iso: 'GB', name: 'United Kingdom', dialCode: '+44', flag: '🇬🇧', sample: '7700900123' },
  { iso: 'US', name: 'United States', dialCode: '+1', flag: '🇺🇸', sample: '4155550132' },
  { iso: 'CA', name: 'Canada', dialCode: '+1', flag: '🇨🇦', sample: '4165550199' },
  { iso: 'AU', name: 'Australia', dialCode: '+61', flag: '🇦🇺', sample: '412345678' },
  { iso: 'NZ', name: 'New Zealand', dialCode: '+64', flag: '🇳🇿', sample: '211234567' },
  { iso: 'ZA', name: 'South Africa', dialCode: '+27', flag: '🇿🇦', sample: '721234567' },
  { iso: 'QA', name: 'Qatar', dialCode: '+974', flag: '🇶🇦', sample: '55123456' },
  { iso: 'OM', name: 'Oman', dialCode: '+968', flag: '🇴🇲', sample: '92123456' },
  { iso: 'KW', name: 'Kuwait', dialCode: '+965', flag: '🇰🇼', sample: '50123456' },
  { iso: 'BH', name: 'Bahrain', dialCode: '+973', flag: '🇧🇭', sample: '36123456' },
  { iso: 'MY', name: 'Malaysia', dialCode: '+60', flag: '🇲🇾', sample: '123456789' },
  { iso: 'SG', name: 'Singapore', dialCode: '+65', flag: '🇸🇬', sample: '81234567' },
  { iso: 'IE', name: 'Ireland', dialCode: '+353', flag: '🇮🇪', sample: '851234567' },
  { iso: 'NL', name: 'Netherlands', dialCode: '+31', flag: '🇳🇱', sample: '612345678' },
  { iso: 'ZW', name: 'Zimbabwe', dialCode: '+263', flag: '🇿🇼', sample: '712345678' },
  { iso: 'KE', name: 'Kenya', dialCode: '+254', flag: '🇰🇪', sample: '712345678' },
  { iso: 'JM', name: 'Jamaica', dialCode: '+1876', flag: '🇯🇲', sample: '5550199' },
  { iso: 'TT', name: 'Trinidad & Tobago', dialCode: '+1868', flag: '🇹🇹', sample: '5550199' },
];

/**
 * Formats a selected country dial code + local phone input into strict E.164 format.
 * If the user pastes a full international number starting with '+', preserves it cleanly.
 */
export function buildE164PhoneNumber(dialCode: string, localInput: string): string {
  const trimmed = localInput.trim();
  if (trimmed.startsWith('+')) {
    const digits = trimmed.replace(/\D/g, '');
    return digits ? `+${digits}` : '';
  }
  const dialDigits = dialCode.replace(/\D/g, '');
  let localDigits = trimmed.replace(/\D/g, '');
  // Strip leading trunk zeros (e.g. 09876543210 -> 9876543210, 03001234567 -> 3001234567)
  localDigits = localDigits.replace(/^0+/, '');
  if (!localDigits) return '';
  return `+${dialDigits}${localDigits}`;
}

export function isValidE164(phone: string): boolean {
  return /^\+[1-9]\d{7,14}$/.test(phone.trim());
}
