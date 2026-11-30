// IS THE MICROSOFT LOGIN WORKING, AND CAN IT SEE THIS CLIENT'S FOLDER.
//
// Pressed by one of us on the Documents tab, before any client is sent a link.
// It answers in plain words and never with a stack trace: which of the three
// settings is missing, what Microsoft actually said, or the name of the folder
// it found.
//
// IT LOOKS FOR "Other file archive" RATHER THAN ASSUMING IT IS THERE. Fabio
// asked, on 30 Nov, whether adding it to the end would really work - and the
// honest answer was that nothing had been near a real folder. So this opens the
// client folder, reads what is inside it, and says what it found. If the
// subfolder is not there, nothing is sent and the screen says so.

import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseServer } from '@/lib/supabase-server'
import { microsoftToken } from '@/lib/the-microsoft-connection'
import { whereTheyLand, SUBFOLDER } from '@/lib/where-the-documents-land'
import { theArchiveFolder } from '@/lib/the-client-folder'

export async function POST(req: NextRequest) {
  try {
    const { dealId } = await req.json() as { dealId?: string }
    if (!dealId) return NextResponse.json({ ok: false, why: 'Missing dealId' }, { status: 400 })

    const supabase = await createSupabaseServer()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return NextResponse.json({ ok: false, why: 'Not signed in' }, { status: 401 })

    const { data: deal } = await supabase.from('deals')
      .select('onedrive_link').eq('id', dealId).maybeSingle()
    if (!deal) return NextResponse.json({ ok: false, why: 'Deal not found' }, { status: 404 })

    const land = whereTheyLand((deal as any).onedrive_link)
    if (!land.ok) return NextResponse.json({ ok: false, why: land.why })

    const token = await microsoftToken()
    if (!token.ok) return NextResponse.json({ ok: false, why: token.why })

    const found = await theArchiveFolder((deal as any).onedrive_link, token.token)
    if (!found.ok) return NextResponse.json({ ok: false, why: found.why })

    return NextResponse.json({
      ok: true,
      why: `Connected. Documents will land in ${found.path}.`,
      path: found.path,
      subfolder: SUBFOLDER,
    })
  } catch (e: any) {
    return NextResponse.json({ ok: false, why: e?.message || 'Something went wrong' }, { status: 500 })
  }
}
