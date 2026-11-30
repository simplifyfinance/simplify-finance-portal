// A 'use server' file may only export async functions, so the two names the
// page and the actions both need live here instead.

export const phoneCookie = (linkId: string) => `dl_${linkId}`
export const thisVisitCookie = (linkId: string) => `dl_${linkId}_now`
