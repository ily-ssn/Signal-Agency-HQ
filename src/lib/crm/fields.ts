/**
 * Signal Management — the CRM's field map.
 *
 * EVERY AIRTABLE FIELD ID IN THE PRODUCT LIVES HERE. Scattering `fldoZmtG…`
 * through components is how a renamed column becomes a week of grep, and how
 * a typo becomes a field that silently reads undefined forever.
 *
 * IDS, NOT NAMES. A field renamed in the Airtable UI keeps its id, and the
 * server asks for `returnFieldsByFieldId`, so records arrive keyed this way.
 *
 * WHAT IS NOT HERE, AND WHY. Campaigns, Deals, Finance, Applications and
 * Campaign Candidates have table ids but no documented field ids, and the
 * base could not be introspected from the build environment. Rather than
 * invent field names that would read as blank columns forever, those tables
 * are rendered from whatever fields each record actually carries — see
 * `describeRecord` below. When the ids are known they get first-class maps
 * like the two here and nothing else has to change.
 */

export const CREATOR_FIELDS = {
  name:             'fldoZmtG6dSMRS7F4',
  handle:           'fld4TAx5bUfsvnkoU',
  email:            'fldN4ERvnQAQ8fCbX',
  country:          'fldueiLddxDMaKhoW',
  profileUrls:      'fldK0lWyN0U7Vd3eU',
  niche:            'fldizjJ73ZLW7k9oQ',
  followers:        'fld5snuH3ENupWlLe',
  typicalViews:     'fldhWQElkCrgXEN2i',
  engagement:       'fldllZnTgSqsehigb',
  audienceCountries:'flddxx5mRdXlPTmL5',
  previousDeals:    'fld0FVVPYyYFn5qFk',
  typicalRate:      'fld37a7cpqIz5BprI',
  minimumRate:      'fldYbimTLwQvczMkm',
  representation:   'flda9Dye0K4NTZTyf',
  commissionPct:    'fldztsWV2MIXbYaEm',
  manager:          'fldEKS3HjJ06b57vl',
  lastContact:      'fldqDiK6FGsHeoTh4',
  nextAction:       'fldBzrV9vPkiL3XGC',
  nextActionDate:   'fldW3tHOgHb0XcKlw',
  notes:            'fldeENARoLCLI2NZ2',
  status:           'fldntN8RXrdptOK92',
  dreamBrands:      'fldJi0xk0HDVr9Lr6',
  exclusions:       'fldtnsWpXQcOsqEjp',
  goal:             'fldPenwEUa2gX4zyo',
} as const;

export const BRAND_FIELDS = {
  company:          'fldOrANvABCzG6aw8',
  website:          'fldLReDwiCp8Rn6K1',
  industry:         'fldBu5mkMGwWTHvVP',
  country:          'fldw33Gbfb7Mz05gY',
  contactName:      'fldoV2n5SSwEdgVRy',
  contactEmail:     'fld7DWNnkV7EPNbbT',
  previousInfluencer:'fldOPwqCRap94dTCh',
  priority:         'fldq0Thwwejh965ue',
  lastContact:      'fld5ZWg3ofURl1pik',
  nextAction:       'fldhwlXbmzaEFuAf6',
  nextActionDate:   'fldug9Xh2U0vDeZou',
  notes:            'fldpgkmbMNFxBvK7q',
  status:           'fldjO1DNFfLcZGrZR',
} as const;

/** The statuses the CRM actually uses, in pipeline order. */
export const CREATOR_STATUSES = [
  'Lead', 'Contacted', 'Interested', 'Application Submitted', 'Call Booked',
  'Qualified', 'Agreement Sent', 'Onboarded', 'Campaign Ready',
  'Active Campaign', 'Inactive', 'Rejected',
] as const;

export const BRAND_STATUSES = [
  'Research', 'Qualified', 'Contact Ready', 'Contacted', 'Follow-Up',
  'Replied', 'Interested', 'Call Booked', 'Opportunity', 'Proposal',
  'Negotiation', 'Won', 'Lost', 'Repeat', 'Active', 'Prospect',
] as const;

export type CreatorStatus = typeof CREATOR_STATUSES[number];
export type BrandStatus = typeof BRAND_STATUSES[number];

/**
 * Statuses that mean "not part of the working roster".
 *
 * Rejected and Inactive records stay in the CRM — deleting somebody's history
 * because they said no once is how you cold-approach them again next year —
 * but they do not belong in the default list.
 */
export const CREATOR_ARCHIVED: readonly string[] = ['Rejected', 'Inactive'];
export const BRAND_ARCHIVED: readonly string[] = ['Lost'];

/** Where a status sits, for colour. Not a judgement, just a stage. */
export function creatorStatusTone(s: string | undefined): 'quiet' | 'waiting' | 'live' | 'late' {
  if (!s) return 'quiet';
  if (['Active Campaign', 'Campaign Ready', 'Onboarded'].includes(s)) return 'live';
  if (['Rejected', 'Inactive'].includes(s)) return 'late';
  if (['Lead', 'Contacted'].includes(s)) return 'quiet';
  return 'waiting';
}

export function brandStatusTone(s: string | undefined): 'quiet' | 'waiting' | 'live' | 'late' {
  if (!s) return 'quiet';
  if (['Won', 'Active', 'Repeat'].includes(s)) return 'live';
  if (['Lost'].includes(s)) return 'late';
  if (['Research', 'Qualified', 'Contact Ready'].includes(s)) return 'quiet';
  return 'waiting';
}

/** Statuses that count as a live lead, for the lead views. */
export const CREATOR_LEAD_STATUSES = ['Lead', 'Contacted'];
export const BRAND_LEAD_STATUSES = ['Research', 'Qualified', 'Contact Ready', 'Contacted', 'Follow-Up'];
