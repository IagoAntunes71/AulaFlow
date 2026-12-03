export const dynamic = 'force-dynamic';

export function GET() {
    return Response.json({
        versao: process.env.VERCEL_DEPLOYMENT_ID || process.env.VERCEL_GIT_COMMIT_SHA || null,
    }, { headers: { 'Cache-Control': 'no-store' } });
}
