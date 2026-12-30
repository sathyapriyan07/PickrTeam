import { fetchProviderData, headerValue, verifyAdminCaller, type ApiRequest, type ApiResponse } from '../../server/providerProxy';

export default async function handler(req: ApiRequest, res: ApiResponse) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  const auth = await verifyAdminCaller(headerValue(req.headers.authorization));
  if (!auth.ok) return res.status(auth.status).json({ error: auth.error });
  const result = await fetchProviderData(req.body);
  return res.status(result.status).json(result.body);
}
