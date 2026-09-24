/**
 * Signal — countries, dialling codes, flags and cities.
 *
 * WHY IMAGE FLAGS AND NOT EMOJI. countries.ts derives the flag from the ISO
 * code as two regional-indicator code points, and notes that Windows shows
 * the two letters instead. Windows is most of the people filling this form
 * in, so "the flag degrades to GB" is not a graceful fallback, it is the
 * normal case — and "GB" next to "United Kingdom" is noise. These come from
 * flagcdn, which serves a PNG per ISO code, and the `alt` is empty because
 * the country's name is always right next to it.
 *
 * WHY A CITY LIST AND NOT A TEXT BOX. A free text box beside "United
 * Kingdom" collects Joburg, and a creator in Johannesburg who typed it into
 * the wrong country is invisible to every search for South Africa. The list
 * is curated rather than exhaustive — the cities creators are actually in —
 * and every country keeps a free-text escape, because a list that cannot
 * spell your home town is worse than no list.
 */

import { COUNTRIES, type Country } from './countries';

export { COUNTRIES };
export type { Country };

/**
 * A flag image for an ISO 3166-1 alpha-2 code.
 *
 * Served from our own origin (public/flags, built by scripts/build-flags.mjs)
 * rather than a CDN: an SVG at any size, nothing extra to connect to, and no
 * third party standing in the path of the sign-up form. `width` is kept in
 * the signature because callers size the element, not the file.
 */
export function flagUrl(code: string, _width?: number): string {
  return `/flags/${String(code).toLowerCase()}.svg`;
}

/**
 * International dialling codes, by ISO code.
 *
 * Several countries share +1 (the North American plan), which is why the
 * picker shows the country name rather than the code alone — "+1" on its own
 * does not tell you whether you picked Canada or Jamaica.
 */
export const DIAL_CODES: Record<string, string> = {
  GB: '44', US: '1', IE: '353', CA: '1', AU: '61', NZ: '64', ZA: '27',
  NG: '234', GH: '233', KE: '254', FR: '33', DE: '49', ES: '34', IT: '39',
  PT: '351', NL: '31', BE: '32', LU: '352', CH: '41', AT: '43', DK: '45',
  SE: '46', NO: '47', FI: '358', IS: '354', PL: '48', CZ: '420', SK: '421',
  HU: '36', RO: '40', BG: '359', GR: '30', HR: '385', SI: '386', RS: '381',
  UA: '380', EE: '372', LV: '371', LT: '370', TR: '90', IL: '972', AE: '971',
  SA: '966', QA: '974', KW: '965', BH: '973', OM: '968', EG: '20', MA: '212',
  TN: '216', DZ: '213', ET: '251', TZ: '255', UG: '256', RW: '250', SN: '221',
  CI: '225', CM: '237', ZW: '263', ZM: '260', BW: '267', NA: '264', MU: '230',
  IN: '91', PK: '92', BD: '880', LK: '94', NP: '977', CN: '86', HK: '852',
  TW: '886', JP: '81', KR: '82', SG: '65', MY: '60', ID: '62', TH: '66',
  VN: '84', PH: '63', BR: '55', AR: '54', CL: '56', CO: '57', PE: '51',
  UY: '598', MX: '52', CR: '506', PA: '507', DO: '1', JM: '1', TT: '1',
  BB: '1', BS: '1', CY: '357', MT: '356', MC: '377', RU: '7',
};

/** '+44' for a country, or '' when the code is unknown. */
export function dialCode(iso: string): string {
  const d = DIAL_CODES[String(iso).toUpperCase()];
  return d ? `+${d}` : '';
}

/**
 * Cities, by ISO code.
 *
 * Ordered by where creators actually are rather than by population, so the
 * first few entries are usually the right one. Countries not listed here get
 * the free-text field, which is also always available as "Somewhere else".
 */
export const CITIES: Record<string, string[]> = {
  GB: ['London', 'Manchester', 'Birmingham', 'Leeds', 'Glasgow', 'Liverpool',
       'Bristol', 'Edinburgh', 'Sheffield', 'Nottingham', 'Newcastle upon Tyne',
       'Cardiff', 'Belfast', 'Leicester', 'Brighton', 'Coventry', 'Reading',
       'Southampton', 'Oxford', 'Cambridge', 'Durham', 'York', 'Norwich',
       'Aberdeen', 'Milton Keynes', 'Luton', 'Watford', 'Croydon'],
  US: ['New York', 'Los Angeles', 'Chicago', 'Houston', 'Miami', 'Atlanta',
       'Dallas', 'Austin', 'Phoenix', 'Philadelphia', 'San Diego', 'San Francisco',
       'Seattle', 'Denver', 'Boston', 'Las Vegas', 'Nashville', 'Detroit',
       'Washington DC', 'Portland', 'Charlotte', 'Orlando', 'Minneapolis'],
  ZA: ['Johannesburg', 'Cape Town', 'Durban', 'Pretoria', 'Port Elizabeth',
       'Bloemfontein', 'East London', 'Polokwane', 'Nelspruit', 'Kimberley',
       'Soweto', 'Sandton', 'Stellenbosch'],
  ZW: ['Harare', 'Bulawayo', 'Chitungwiza', 'Mutare', 'Gweru', 'Kwekwe',
       'Kadoma', 'Masvingo', 'Chinhoyi', 'Victoria Falls', 'Bindura', 'Marondera'],
  NG: ['Lagos', 'Abuja', 'Port Harcourt', 'Ibadan', 'Kano', 'Benin City',
       'Enugu', 'Kaduna', 'Uyo', 'Abeokuta', 'Jos', 'Owerri', 'Calabar'],
  GH: ['Accra', 'Kumasi', 'Takoradi', 'Tamale', 'Cape Coast', 'Tema', 'Koforidua'],
  KE: ['Nairobi', 'Mombasa', 'Kisumu', 'Nakuru', 'Eldoret', 'Thika', 'Malindi'],
  IE: ['Dublin', 'Cork', 'Galway', 'Limerick', 'Waterford', 'Kilkenny', 'Belfast'],
  CA: ['Toronto', 'Vancouver', 'Montreal', 'Calgary', 'Ottawa', 'Edmonton',
       'Winnipeg', 'Quebec City', 'Hamilton', 'Halifax', 'Victoria'],
  AU: ['Sydney', 'Melbourne', 'Brisbane', 'Perth', 'Adelaide', 'Gold Coast',
       'Canberra', 'Hobart', 'Newcastle', 'Darwin'],
  NZ: ['Auckland', 'Wellington', 'Christchurch', 'Hamilton', 'Tauranga', 'Dunedin'],
  AE: ['Dubai', 'Abu Dhabi', 'Sharjah', 'Ajman', 'Ras Al Khaimah', 'Fujairah'],
  IN: ['Mumbai', 'Delhi', 'Bengaluru', 'Hyderabad', 'Chennai', 'Kolkata',
       'Pune', 'Ahmedabad', 'Jaipur', 'Chandigarh', 'Kochi', 'Goa'],
  FR: ['Paris', 'Marseille', 'Lyon', 'Toulouse', 'Nice', 'Nantes', 'Bordeaux',
       'Lille', 'Montpellier', 'Strasbourg'],
  DE: ['Berlin', 'Munich', 'Hamburg', 'Cologne', 'Frankfurt', 'Stuttgart',
       'Düsseldorf', 'Leipzig', 'Dresden', 'Hanover'],
  ES: ['Madrid', 'Barcelona', 'Valencia', 'Seville', 'Málaga', 'Bilbao',
       'Palma', 'Alicante', 'Granada', 'Marbella'],
  IT: ['Rome', 'Milan', 'Naples', 'Turin', 'Florence', 'Bologna', 'Venice',
       'Palermo', 'Verona', 'Genoa'],
  PT: ['Lisbon', 'Porto', 'Braga', 'Faro', 'Coimbra', 'Funchal'],
  NL: ['Amsterdam', 'Rotterdam', 'The Hague', 'Utrecht', 'Eindhoven', 'Groningen'],
  BE: ['Brussels', 'Antwerp', 'Ghent', 'Bruges', 'Liège', 'Leuven'],
  CH: ['Zurich', 'Geneva', 'Basel', 'Bern', 'Lausanne', 'Lugano'],
  SE: ['Stockholm', 'Gothenburg', 'Malmö', 'Uppsala'],
  NO: ['Oslo', 'Bergen', 'Trondheim', 'Stavanger'],
  DK: ['Copenhagen', 'Aarhus', 'Odense', 'Aalborg'],
  PL: ['Warsaw', 'Kraków', 'Wrocław', 'Gdańsk', 'Poznań', 'Łódź'],
  BR: ['São Paulo', 'Rio de Janeiro', 'Brasília', 'Belo Horizonte', 'Salvador',
       'Curitiba', 'Fortaleza', 'Recife', 'Porto Alegre'],
  MX: ['Mexico City', 'Guadalajara', 'Monterrey', 'Cancún', 'Puebla', 'Tijuana'],
  AR: ['Buenos Aires', 'Córdoba', 'Rosario', 'Mendoza'],
  JP: ['Tokyo', 'Osaka', 'Kyoto', 'Yokohama', 'Nagoya', 'Fukuoka', 'Sapporo'],
  KR: ['Seoul', 'Busan', 'Incheon', 'Daegu', 'Jeju'],
  SG: ['Singapore'],
  MY: ['Kuala Lumpur', 'Penang', 'Johor Bahru', 'Kota Kinabalu', 'Kuching'],
  ID: ['Jakarta', 'Bali (Denpasar)', 'Surabaya', 'Bandung', 'Medan', 'Yogyakarta'],
  TH: ['Bangkok', 'Chiang Mai', 'Phuket', 'Pattaya'],
  PH: ['Manila', 'Cebu City', 'Davao City', 'Quezon City'],
  EG: ['Cairo', 'Alexandria', 'Giza', 'Hurghada', 'Sharm El Sheikh'],
  MA: ['Casablanca', 'Marrakesh', 'Rabat', 'Tangier', 'Fez', 'Agadir'],
  TZ: ['Dar es Salaam', 'Arusha', 'Dodoma', 'Zanzibar City', 'Mwanza'],
  UG: ['Kampala', 'Entebbe', 'Gulu', 'Jinja'],
  ZM: ['Lusaka', 'Kitwe', 'Ndola', 'Livingstone'],
  BW: ['Gaborone', 'Francistown', 'Maun'],
  NA: ['Windhoek', 'Swakopmund', 'Walvis Bay'],
  RW: ['Kigali', 'Musanze', 'Rubavu'],
  TR: ['Istanbul', 'Ankara', 'Izmir', 'Antalya', 'Bodrum'],
  GR: ['Athens', 'Thessaloniki', 'Heraklion', 'Patras'],
  IL: ['Tel Aviv', 'Jerusalem', 'Haifa', 'Herzliya'],
  SA: ['Riyadh', 'Jeddah', 'Dammam', 'Mecca', 'Medina'],
  QA: ['Doha', 'Al Rayyan'],
  KW: ['Kuwait City'],
  HK: ['Hong Kong'],
  CN: ['Shanghai', 'Beijing', 'Shenzhen', 'Guangzhou', 'Chengdu', 'Hangzhou'],
  PK: ['Karachi', 'Lahore', 'Islamabad', 'Rawalpindi', 'Faisalabad'],
  JM: ['Kingston', 'Montego Bay', 'Ocho Rios', 'Negril'],
  TT: ['Port of Spain', 'San Fernando', 'Chaguanas'],
};

/** The cities offered for a country name, newest-first is not a thing here. */
export function citiesForCountryName(name: string | null | undefined): string[] {
  const iso = COUNTRIES.find(c => c.name === String(name ?? '').trim())?.code;
  return (iso && CITIES[iso]) ? CITIES[iso] : [];
}

/** The ISO code for a stored country NAME, which is what the tables hold. */
export function isoForCountryName(name: string | null | undefined): string {
  return COUNTRIES.find(c => c.name === String(name ?? '').trim())?.code ?? '';
}

/**
 * Split a stored phone number into its dialling code and the rest.
 *
 * Stored as one string ("+263 77 353 7511"), because that is what anyone
 * ringing it needs. Split on the way INTO the form and rejoined on the way
 * out, so the two halves never disagree about what was typed.
 *
 * Longest code first: +1 is a prefix of +1868, so matching shortest-first
 * turns a Trinidad number into an American one.
 */
const BY_LENGTH = Object.entries(DIAL_CODES)
  .sort((a, b) => b[1].length - a[1].length);

export function splitPhone(stored: string | null | undefined): { iso: string; rest: string } {
  const raw = String(stored ?? '').trim();
  if (!raw.startsWith('+')) return { iso: '', rest: raw };
  const digits = raw.slice(1).replace(/[^\d]/g, '');
  for (const [iso, code] of BY_LENGTH) {
    if (digits.startsWith(code)) return { iso, rest: digits.slice(code.length) };
  }
  return { iso: '', rest: digits };
}

/** Rejoin a dialling code and the rest into one stored value. */
export function joinPhone(iso: string, rest: string): string {
  const digits = String(rest ?? '').replace(/[^\d]/g, '');
  if (!digits) return '';
  const code = DIAL_CODES[String(iso).toUpperCase()];
  return code ? `+${code} ${digits}` : digits;
}
