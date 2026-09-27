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
  // Everyone else
  AF: '93',
  AL: '355',
  AD: '376',
  AO: '244',
  AG: '1',
  AM: '374',
  AZ: '994',
  BY: '375',
  BZ: '501',
  BJ: '229',
  BT: '975',
  BO: '591',
  BA: '387',
  BN: '673',
  BF: '226',
  BI: '257',
  CV: '238',
  KH: '855',
  CF: '236',
  TD: '235',
  KM: '269',
  CG: '242',
  CD: '243',
  CU: '53',
  DJ: '253',
  DM: '1',
  EC: '593',
  SV: '503',
  GQ: '240',
  ER: '291',
  SZ: '268',
  FJ: '679',
  GA: '241',
  GM: '220',
  GE: '995',
  GD: '1',
  GT: '502',
  GN: '224',
  GW: '245',
  GY: '592',
  HT: '509',
  HN: '504',
  IR: '98',
  IQ: '964',
  JO: '962',
  KZ: '7',
  KI: '686',
  KP: '850',
  KG: '996',
  LA: '856',
  LB: '961',
  LS: '266',
  LR: '231',
  LY: '218',
  LI: '423',
  MG: '261',
  MW: '265',
  MV: '960',
  ML: '223',
  MH: '692',
  MR: '222',
  FM: '691',
  MD: '373',
  MN: '976',
  ME: '382',
  MZ: '258',
  MM: '95',
  NR: '674',
  NI: '505',
  NE: '227',
  MK: '389',
  PW: '680',
  PS: '970',
  PG: '675',
  PY: '595',
  KN: '1',
  LC: '1',
  VC: '1',
  WS: '685',
  SM: '378',
  ST: '239',
  SC: '248',
  SL: '232',
  SB: '677',
  SO: '252',
  SS: '211',
  SD: '249',
  SR: '597',
  SY: '963',
  TJ: '992',
  TL: '670',
  TG: '228',
  TO: '676',
  TM: '993',
  TV: '688',
  UZ: '998',
  VU: '678',
  VA: '39',
  VE: '58',
  YE: '967',
  MO: '853',
  PR: '1',
  XK: '383',
  MQ: '596',
  GP: '590',
  RE: '262',
  CW: '599',
  AW: '297',
  BM: '1',
  KY: '1',
  GI: '350',
  JE: '44',
  GG: '44',
  IM: '44',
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
  // Everyone else: capital first, then the main cities
  AF: ['Kabul', 'Kandahar', 'Herat', 'Mazar-i-Sharif'],
  AL: ['Tirana', 'Durrës', 'Vlorë', 'Shkodër'],
  DZ: ['Algiers', 'Oran', 'Constantine', 'Annaba', 'Blida', 'Sétif'],
  AD: ['Andorra la Vella', 'Escaldes-Engordany'],
  AO: ['Luanda', 'Huambo', 'Lobito', 'Benguela'],
  AG: ['St. John\'s', 'All Saints'],
  AM: ['Yerevan', 'Gyumri', 'Vanadzor'],
  AT: ['Vienna', 'Graz', 'Linz', 'Salzburg', 'Innsbruck'],
  AZ: ['Baku', 'Ganja', 'Sumqayit'],
  BS: ['Nassau', 'Freeport'],
  BH: ['Manama', 'Muharraq', 'Riffa'],
  BD: ['Dhaka', 'Chittagong', 'Khulna', 'Sylhet', 'Rajshahi'],
  BB: ['Bridgetown', 'Speightstown'],
  BY: ['Minsk', 'Gomel', 'Mogilev', 'Vitebsk', 'Grodno', 'Brest'],
  BZ: ['Belmopan', 'Belize City', 'San Ignacio'],
  BJ: ['Porto-Novo', 'Cotonou', 'Parakou'],
  BT: ['Thimphu', 'Phuntsholing'],
  BO: ['La Paz', 'Santa Cruz de la Sierra', 'Cochabamba', 'Sucre'],
  BA: ['Sarajevo', 'Banja Luka', 'Tuzla', 'Mostar'],
  BN: ['Bandar Seri Begawan'],
  BG: ['Sofia', 'Plovdiv', 'Varna', 'Burgas'],
  BF: ['Ouagadougou', 'Bobo-Dioulasso'],
  BI: ['Gitega', 'Bujumbura'],
  CV: ['Praia', 'Mindelo'],
  KH: ['Phnom Penh', 'Siem Reap', 'Battambang'],
  CM: ['Yaoundé', 'Douala', 'Garoua', 'Bamenda'],
  CF: ['Bangui'],
  TD: ['N\'Djamena', 'Moundou'],
  CL: ['Santiago', 'Valparaíso', 'Concepción', 'Antofagasta'],
  CO: ['Bogotá', 'Medellín', 'Cali', 'Barranquilla', 'Cartagena'],
  KM: ['Moroni'],
  CG: ['Brazzaville', 'Pointe-Noire'],
  CD: ['Kinshasa', 'Lubumbashi', 'Mbuji-Mayi', 'Goma', 'Kisangani'],
  CR: ['San José', 'Alajuela', 'Cartago', 'Heredia'],
  CI: ['Abidjan', 'Yamoussoukro', 'Bouaké', 'San-Pédro'],
  HR: ['Zagreb', 'Split', 'Rijeka', 'Osijek'],
  CU: ['Havana', 'Santiago de Cuba', 'Camagüey'],
  CY: ['Nicosia', 'Limassol', 'Larnaca', 'Paphos'],
  CZ: ['Prague', 'Brno', 'Ostrava', 'Plzeň', 'Olomouc'],
  DJ: ['Djibouti'],
  DM: ['Roseau'],
  DO: ['Santo Domingo', 'Santiago de los Caballeros', 'Punta Cana'],
  EC: ['Quito', 'Guayaquil', 'Cuenca'],
  SV: ['San Salvador', 'Santa Ana', 'San Miguel'],
  GQ: ['Malabo', 'Bata'],
  ER: ['Asmara'],
  EE: ['Tallinn', 'Tartu', 'Narva'],
  SZ: ['Mbabane', 'Manzini'],
  ET: ['Addis Ababa', 'Dire Dawa', 'Mekelle', 'Gondar', 'Bahir Dar'],
  FJ: ['Suva', 'Nadi', 'Lautoka'],
  FI: ['Helsinki', 'Espoo', 'Tampere', 'Turku', 'Oulu'],
  GA: ['Libreville', 'Port-Gentil'],
  GM: ['Banjul', 'Serekunda'],
  GE: ['Tbilisi', 'Batumi', 'Kutaisi'],
  GD: ['St. George\'s'],
  GT: ['Guatemala City', 'Quetzaltenango', 'Antigua Guatemala'],
  GN: ['Conakry', 'Nzérékoré', 'Kankan'],
  GW: ['Bissau'],
  GY: ['Georgetown', 'Linden'],
  HT: ['Port-au-Prince', 'Cap-Haïtien'],
  HN: ['Tegucigalpa', 'San Pedro Sula', 'La Ceiba'],
  HU: ['Budapest', 'Debrecen', 'Szeged', 'Miskolc', 'Pécs'],
  IS: ['Reykjavík', 'Akureyri'],
  IR: ['Tehran', 'Mashhad', 'Isfahan', 'Shiraz', 'Tabriz'],
  IQ: ['Baghdad', 'Basra', 'Erbil', 'Mosul'],
  JO: ['Amman', 'Zarqa', 'Irbid', 'Aqaba'],
  KZ: ['Astana', 'Almaty', 'Shymkent'],
  KI: ['South Tarawa'],
  KP: ['Pyongyang'],
  KG: ['Bishkek', 'Osh'],
  LA: ['Vientiane', 'Luang Prabang'],
  LV: ['Riga', 'Daugavpils', 'Liepāja'],
  LB: ['Beirut', 'Tripoli', 'Sidon'],
  LS: ['Maseru'],
  LR: ['Monrovia'],
  LY: ['Tripoli', 'Benghazi', 'Misrata'],
  LI: ['Vaduz'],
  LT: ['Vilnius', 'Kaunas', 'Klaipėda'],
  LU: ['Luxembourg City', 'Esch-sur-Alzette'],
  MG: ['Antananarivo', 'Toamasina'],
  MW: ['Lilongwe', 'Blantyre', 'Mzuzu'],
  MV: ['Malé'],
  ML: ['Bamako', 'Sikasso'],
  MT: ['Valletta', 'Sliema', 'Birkirkara'],
  MH: ['Majuro'],
  MR: ['Nouakchott', 'Nouadhibou'],
  MU: ['Port Louis', 'Curepipe', 'Vacoas-Phoenix'],
  FM: ['Palikir'],
  MD: ['Chișinău', 'Bălți'],
  MC: ['Monaco'],
  MN: ['Ulaanbaatar', 'Erdenet'],
  ME: ['Podgorica', 'Nikšić', 'Budva'],
  MZ: ['Maputo', 'Beira', 'Nampula'],
  MM: ['Naypyidaw', 'Yangon', 'Mandalay'],
  NR: ['Yaren'],
  NP: ['Kathmandu', 'Pokhara', 'Lalitpur'],
  NI: ['Managua', 'León', 'Granada'],
  NE: ['Niamey', 'Zinder'],
  MK: ['Skopje', 'Bitola', 'Ohrid'],
  OM: ['Muscat', 'Salalah', 'Sohar'],
  PW: ['Ngerulmud', 'Koror'],
  PS: ['Ramallah', 'Gaza', 'Hebron', 'Nablus'],
  PA: ['Panama City', 'Colón', 'David'],
  PG: ['Port Moresby', 'Lae'],
  PY: ['Asunción', 'Ciudad del Este', 'Encarnación'],
  PE: ['Lima', 'Arequipa', 'Trujillo', 'Cusco'],
  RO: ['Bucharest', 'Cluj-Napoca', 'Timișoara', 'Iași', 'Constanța'],
  RU: ['Moscow', 'Saint Petersburg', 'Novosibirsk', 'Yekaterinburg', 'Kazan'],
  KN: ['Basseterre'],
  LC: ['Castries'],
  VC: ['Kingstown'],
  WS: ['Apia'],
  SM: ['San Marino'],
  ST: ['São Tomé'],
  SN: ['Dakar', 'Touba', 'Thiès', 'Saint-Louis'],
  RS: ['Belgrade', 'Novi Sad', 'Niš'],
  SC: ['Victoria'],
  SL: ['Freetown', 'Bo', 'Kenema'],
  SK: ['Bratislava', 'Košice', 'Prešov', 'Žilina'],
  SI: ['Ljubljana', 'Maribor', 'Celje'],
  SB: ['Honiara'],
  SO: ['Mogadishu', 'Hargeisa', 'Bosaso'],
  SS: ['Juba'],
  LK: ['Colombo', 'Sri Jayawardenepura Kotte', 'Kandy', 'Galle'],
  SD: ['Khartoum', 'Omdurman', 'Port Sudan'],
  SR: ['Paramaribo'],
  SY: ['Damascus', 'Aleppo', 'Homs', 'Latakia'],
  TW: ['Taipei', 'Kaohsiung', 'Taichung', 'Tainan'],
  TJ: ['Dushanbe', 'Khujand'],
  TL: ['Dili'],
  TG: ['Lomé', 'Sokodé'],
  TO: ['Nuku\'alofa'],
  TN: ['Tunis', 'Sfax', 'Sousse', 'Kairouan'],
  TM: ['Ashgabat', 'Türkmenabat'],
  TV: ['Funafuti'],
  UA: ['Kyiv', 'Kharkiv', 'Odesa', 'Dnipro', 'Lviv'],
  UY: ['Montevideo', 'Salto', 'Punta del Este'],
  UZ: ['Tashkent', 'Samarkand', 'Bukhara', 'Namangan'],
  VU: ['Port Vila'],
  VA: ['Vatican City'],
  VE: ['Caracas', 'Maracaibo', 'Valencia', 'Barquisimeto'],
  VN: ['Hanoi', 'Ho Chi Minh City', 'Da Nang', 'Hai Phong'],
  YE: ['Sana\'a', 'Aden', 'Taiz'],
  MO: ['Macau'],
  PR: ['San Juan', 'Bayamón', 'Ponce'],
  XK: ['Pristina', 'Prizren'],
  MQ: ['Fort-de-France'],
  GP: ['Pointe-à-Pitre', 'Basse-Terre'],
  RE: ['Saint-Denis', 'Saint-Pierre'],
  CW: ['Willemstad'],
  AW: ['Oranjestad'],
  BM: ['Hamilton'],
  KY: ['George Town'],
  GI: ['Gibraltar'],
  JE: ['Saint Helier'],
  GG: ['Saint Peter Port'],
  IM: ['Douglas'],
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
