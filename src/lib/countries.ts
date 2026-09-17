/**
 * Signal — countries, for the profile location field.
 *
 * Flags are DERIVED from the ISO 3166-1 alpha-2 code rather than shipped as
 * images: two regional-indicator code points render as the flag on every
 * platform that has one, and degrade to the two letters on platforms that do
 * not (notably Windows, which shows "GB" rather than a broken image). No
 * asset to load, nothing to 404, and nothing to keep in step with the list.
 *
 * The STORED value is the country name, not the code. `profiles.location` is
 * free text and already holds names for existing rows, so storing a code
 * would silently orphan them and break the media kit, which prints the value
 * straight out.
 */

export interface Country {
  /** ISO 3166-1 alpha-2. */
  code: string;
  name: string;
}

export const COUNTRIES: Country[] = [
  { code: 'GB', name: "United Kingdom" },
  { code: 'US', name: "United States" },
  { code: 'IE', name: "Ireland" },
  { code: 'CA', name: "Canada" },
  { code: 'AU', name: "Australia" },
  { code: 'NZ', name: "New Zealand" },
  { code: 'ZA', name: "South Africa" },
  { code: 'NG', name: "Nigeria" },
  { code: 'GH', name: "Ghana" },
  { code: 'KE', name: "Kenya" },
  { code: 'FR', name: "France" },
  { code: 'DE', name: "Germany" },
  { code: 'ES', name: "Spain" },
  { code: 'IT', name: "Italy" },
  { code: 'PT', name: "Portugal" },
  { code: 'NL', name: "Netherlands" },
  { code: 'BE', name: "Belgium" },
  { code: 'LU', name: "Luxembourg" },
  { code: 'CH', name: "Switzerland" },
  { code: 'AT', name: "Austria" },
  { code: 'DK', name: "Denmark" },
  { code: 'SE', name: "Sweden" },
  { code: 'NO', name: "Norway" },
  { code: 'FI', name: "Finland" },
  { code: 'IS', name: "Iceland" },
  { code: 'PL', name: "Poland" },
  { code: 'CZ', name: "Czechia" },
  { code: 'SK', name: "Slovakia" },
  { code: 'HU', name: "Hungary" },
  { code: 'RO', name: "Romania" },
  { code: 'BG', name: "Bulgaria" },
  { code: 'GR', name: "Greece" },
  { code: 'HR', name: "Croatia" },
  { code: 'SI', name: "Slovenia" },
  { code: 'RS', name: "Serbia" },
  { code: 'UA', name: "Ukraine" },
  { code: 'EE', name: "Estonia" },
  { code: 'LV', name: "Latvia" },
  { code: 'LT', name: "Lithuania" },
  { code: 'TR', name: "Türkiye" },
  { code: 'IL', name: "Israel" },
  { code: 'AE', name: "United Arab Emirates" },
  { code: 'SA', name: "Saudi Arabia" },
  { code: 'QA', name: "Qatar" },
  { code: 'KW', name: "Kuwait" },
  { code: 'BH', name: "Bahrain" },
  { code: 'OM', name: "Oman" },
  { code: 'EG', name: "Egypt" },
  { code: 'MA', name: "Morocco" },
  { code: 'TN', name: "Tunisia" },
  { code: 'DZ', name: "Algeria" },
  { code: 'ET', name: "Ethiopia" },
  { code: 'TZ', name: "Tanzania" },
  { code: 'UG', name: "Uganda" },
  { code: 'RW', name: "Rwanda" },
  { code: 'SN', name: "Senegal" },
  { code: 'CI', name: "Côte d'Ivoire" },
  { code: 'CM', name: "Cameroon" },
  { code: 'ZW', name: "Zimbabwe" },
  { code: 'ZM', name: "Zambia" },
  { code: 'BW', name: "Botswana" },
  { code: 'NA', name: "Namibia" },
  { code: 'MU', name: "Mauritius" },
  { code: 'IN', name: "India" },
  { code: 'PK', name: "Pakistan" },
  { code: 'BD', name: "Bangladesh" },
  { code: 'LK', name: "Sri Lanka" },
  { code: 'NP', name: "Nepal" },
  { code: 'CN', name: "China" },
  { code: 'HK', name: "Hong Kong SAR" },
  { code: 'TW', name: "Taiwan" },
  { code: 'JP', name: "Japan" },
  { code: 'KR', name: "South Korea" },
  { code: 'SG', name: "Singapore" },
  { code: 'MY', name: "Malaysia" },
  { code: 'ID', name: "Indonesia" },
  { code: 'TH', name: "Thailand" },
  { code: 'VN', name: "Vietnam" },
  { code: 'PH', name: "Philippines" },
  { code: 'BR', name: "Brazil" },
  { code: 'AR', name: "Argentina" },
  { code: 'CL', name: "Chile" },
  { code: 'CO', name: "Colombia" },
  { code: 'PE', name: "Peru" },
  { code: 'UY', name: "Uruguay" },
  { code: 'MX', name: "Mexico" },
  { code: 'CR', name: "Costa Rica" },
  { code: 'PA', name: "Panama" },
  { code: 'DO', name: "Dominican Republic" },
  { code: 'JM', name: "Jamaica" },
  { code: 'TT', name: "Trinidad and Tobago" },
  { code: 'BB', name: "Barbados" },
  { code: 'BS', name: "Bahamas" },
  { code: 'CY', name: "Cyprus" },
  { code: 'MT', name: "Malta" },
  { code: 'MC', name: "Monaco" },
  { code: 'RU', name: "Russia" },
];

/**
 * The flag emoji for an ISO code.
 *
 * 'GB' -> two regional indicator symbols. Anything that is not two ASCII
 * letters returns an empty string rather than a mojibake pair.
 */
export function flagEmoji(code: string): string {
  const c = String(code).trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(c)) return '';
  return String.fromCodePoint(
    ...[...c].map((ch) => 0x1f1e6 + (ch.charCodeAt(0) - 65)),
  );
}

/** Find a country by its stored NAME, which is what profiles hold. */
export function findCountryByName(name: string | null | undefined): Country | undefined {
  const n = String(name ?? '').trim().toLowerCase();
  if (!n) return undefined;
  return COUNTRIES.find((c) => c.name.toLowerCase() === n);
}

/** The flag for a stored location, or '' when it does not match a country. */
export function flagForLocation(name: string | null | undefined): string {
  const c = findCountryByName(name);
  return c ? flagEmoji(c.code) : '';
}
