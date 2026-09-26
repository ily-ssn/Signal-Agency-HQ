import { describe, expect, it } from 'vitest';
import { linkedinHandle } from './MyProfile';

describe('linkedinHandle', () => {
  it('takes whatever people paste and keeps the handle', () => {
    expect(linkedinHandle('https://www.linkedin.com/in/shayne-lewis/')).toBe('shayne-lewis');
    expect(linkedinHandle('linkedin.com/in/shayne-lewis?utm=x')).toBe('shayne-lewis');
    expect(linkedinHandle('in/shayne-lewis')).toBe('shayne-lewis');
    expect(linkedinHandle('shayne-lewis')).toBe('shayne-lewis');
  });
  it('refuses things that are not a profile', () => {
    expect(linkedinHandle('javascript:alert(1)')).toBe('');
    expect(linkedinHandle('https://evil.example/x y')).toBe('');
  });
});
