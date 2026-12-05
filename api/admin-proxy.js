import app from '../server/index.js'

// Vercel tidak meneruskan path bersarang ke catch-all API pada konfigurasi ini,
// jadi /api/admin/:path* ditulis ulang ke fungsi ini beserta sisa path-nya.
export default function handler(req, res) {
  const url = new URL(req.url, 'http://localhost')
  const rest = url.searchParams.get('rest') ?? ''
  const query = new URLSearchParams(url.search)
  query.delete('rest')
  const search = query.toString()
  req.url = `/api/admin${rest ? `/${rest}` : ''}${search ? `?${search}` : ''}`
  return app(req, res)
}
