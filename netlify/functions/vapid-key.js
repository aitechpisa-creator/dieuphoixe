/**
 * Netlify Serverless Function: GET /.netlify/functions/vapid-key
 *
 * Trả về VAPID public key từ env server-side tại runtime.
 * Giải quyết vấn đề VITE_VAPID_PUBLIC_KEY trống trong bundle
 * (build trước khi thêm biến, hoặc PWA cache bundle cũ).
 *
 * Env cần có: VITE_VAPID_PUBLIC_KEY (cùng biến đặt trên Netlify Dashboard)
 */

exports.handler = async () => {
  const key = (process.env.VITE_VAPID_PUBLIC_KEY || '').trim();

  if (!key) {
    return {
      statusCode: 404,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ error: 'not_configured' }),
    };
  }

  return {
    statusCode: 200,
    headers: {
      'Content-Type': 'application/json',
      // Cache 24h trên CDN/browser — key thay đổi rất hiếm
      'Cache-Control': 'public, max-age=86400',
    },
    body: JSON.stringify({ key }),
  };
};
