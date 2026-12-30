import { getProviderStatus, headerValue, verifyAdminCaller, type ApiRequest, type ApiResponse } from '../../server/providerProxy';

export default async function handler(req: ApiRequest, res: ApiResponse) {
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });
  const auth = await verifyAdminCaller(headerValue(req.headers.authorization));
  if (!auth.ok) return res.status(auth.status).json({ error: auth.error });
  return res.status(200).json(getProviderStatus());
}
