import { describe, expect, it } from 'vitest';
import { planStatus, SYNC_FIELDS, PIPELINE } from '../../api/_lib/airtable-sync';
import { CREATOR_FIELDS, CREATOR_STATUSES } from './crm/fields';

describe('Airtable write-back mapping', () => {
  it('uses exactly the documented field ids and statuses', () => {
    expect(SYNC_FIELDS.status).toBe(CREATOR_FIELDS.status);
    expect(SYNC_FIELDS.nextAction).toBe(CREATOR_FIELDS.nextAction);
    expect([...PIPELINE]).toEqual([...CREATOR_STATUSES]);
  });
});

describe('planStatus', () => {
  it('moves forward along the pipeline', () => {
    expect(planStatus('Contacted', 'Application Submitted')).toEqual({ write: true });
    expect(planStatus('', 'Onboarded')).toEqual({ write: true });
    expect(planStatus('Qualified', 'Onboarded')).toEqual({ write: true });
  });
  it('never drags a creator backwards', () => {
    expect(planStatus('Campaign Ready', 'Onboarded').write).toBe(false);
    expect(planStatus('Active Campaign', 'Application Submitted').write).toBe(false);
    expect(planStatus('Onboarded', 'Onboarded').write).toBe(false);
  });
  it('declines only before onboarding', () => {
    expect(planStatus('Application Submitted', 'Rejected')).toEqual({ write: true });
    expect(planStatus('Active Campaign', 'Rejected').write).toBe(false);
  });
  it('lets a declined or inactive creator come back', () => {
    expect(planStatus('Rejected', 'Application Submitted')).toEqual({ write: true });
    expect(planStatus('Inactive', 'Active Campaign')).toEqual({ write: true });
  });
  it('refuses statuses the CRM does not have, and leaves unknown current ones to a person', () => {
    expect(planStatus('Lead', 'Approved').write).toBe(false);
    expect(planStatus('Paused (manual)', 'Onboarded').write).toBe(false);
  });
});
