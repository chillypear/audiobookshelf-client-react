import { proxyOrganizeRoute } from '@/lib/proxyOrganize'
import { buildBackendUrl } from '@/lib/serverBackendProxy'
import { NextRequest } from 'next/server'

/** Move the files of a book. Responds when the move is done. */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return proxyOrganizeRoute(request, buildBackendUrl`/api/tools/item/${id}/organize`)
}
