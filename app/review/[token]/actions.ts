'use server'

import { saveReview, recordPosted, type Submission } from '@/lib/review-flow'

// The form posts here rather than to an API route, so there is no endpoint a
// stranger can find without the signed token that is already in the URL.

export async function submitReview(token: string, given: Submission) {
  return saveReview(token, given)
}

export async function markPosted(token: string, where: 'google' | 'productreview') {
  await recordPosted(token, where)
}
