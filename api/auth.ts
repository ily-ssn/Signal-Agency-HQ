import type { Request, Response, NextFunction } from 'express';

export type AppRole = 'owner' | 'admin' | 'ops' | 'creator';
export interface AuthRequest extends Request {
  verifiedUser?: { id: string; email?: string; role: AppRole };
}
export interface AuthDependencies {
  configured: boolean;
  getUser: (token: string) => Promise<{ data: { user: { id: string; email?: string } | null }; error: unknown }>;
  getProfile: (id: string) => Promise<{ data: { role: string; approval_status: string } | null; error: unknown }>;
}

export function createAuthMiddleware(deps: AuthDependencies) {
  return async (req: AuthRequest, res: Response, next: NextFunction) => {
    const match = /^Bearer\s+(\S+)$/i.exec(req.headers.authorization ?? '');
    if (!match || ['demo-token', 'placeholder'].includes(match[1])) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!deps.configured) {
      res.status(503).json({ error: 'Authentication is unavailable.' });
      return;
    }
    try {
      const { data, error } = await deps.getUser(match[1]);
      if (error || !data.user) {
        res.status(401).json({ error: 'Invalid or expired session.' });
        return;
      }
      // Never use request body IDs or editable user metadata for authorization.
      const profile = await deps.getProfile(data.user.id);
      if (profile.error) {
        res.status(503).json({ error: 'Authorization is unavailable.' });
        return;
      }
      if (!profile.data || profile.data.approval_status !== 'approved' ||
          !['owner', 'admin', 'ops', 'creator'].includes(profile.data.role)) {
        res.status(403).json({ error: 'Approved account required.' });
        return;
      }
      req.verifiedUser = { id: data.user.id, email: data.user.email, role: profile.data.role as AppRole };
      next();
    } catch {
      res.status(503).json({ error: 'Authentication is unavailable.' });
    }
  };
}

export function requireStaff(req: AuthRequest, res: Response, next: NextFunction) {
  if (!req.verifiedUser || !['owner', 'admin', 'ops'].includes(req.verifiedUser.role)) {
    res.status(403).json({ error: 'Staff access required.' });
    return;
  }
  next();
}
