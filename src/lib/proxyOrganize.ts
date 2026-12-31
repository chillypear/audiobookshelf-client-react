import { rejectCrossOriginRequest } from '@/lib/sameOriginRequest'
import { attachRefreshedSessionCookies, fetchBackendWithCookieRefresh, invalidPathParamResponse } from '@/lib/serverBackendProxy'
import { cookies } from 'next/headers'
import { NextRequest, NextResponse } from 'next/server'

/** The server also sends its reasons for refusing as JSON, so that is passed on. Anything else is plain text. */
function toErrorBody(error: string): object {
  try {
    const body = JSON.parse(error)
    if (body && Array.isArray(body.errors)) return body
  } catch {
    // Plain text
  }
  return { error }
}

/**
 * Proxy for the organize endpoints. Not a server action, because Next runs those one at a time, and moving a book to
 * another disk can take minutes. Actions such as syncing the player would have to wait for it.
 */
export async function proxyOrganizeRoute(request: NextRequest, backendUrl: string | null): Promise<NextResponse> {
  const rejected = rejectCrossOriginRequest(request, { requireJson: true })
  if (rejected) return rejected
  if (!backendUrl) return invalidPathParamResponse()

  try {
    const result = await fetchBackendWithCookieRefresh(backendUrl, await cookies(), {
      method: 'POST',
      body: await request.text(),
      headers: { 'Content-Type': 'application/json' }
    })
    const response = result.ok ? NextResponse.json(await result.upstream.json()) : NextResponse.json(toErrorBody(result.error), { status: result.status })
    return attachRefreshedSessionCookies(response, result.refreshedTokens)
  } catch (error) {
    // The server may still be moving files. The empty body tells the page that the outcome is not known.
    console.error('[OrganizeProxy] Lost the connection to the server:', error)
    return new NextResponse(null, { status: 502 })
  }
}
