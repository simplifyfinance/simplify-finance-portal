// Writes the Review for Good email to a file so it can be looked at. Not shipped
// behaviour - it builds the real email through the real function.
import { writeFileSync } from 'fs'
import { reviewRequestEmail } from '../lib/review-request-email'
const { subject, html } = reviewRequestEmail({
  firstName: 'Sarah', brokerName: 'Mark Gallo',
  link: 'https://one.simplifyfinance.com.au/review/example',
})
writeFileSync('/tmp/review-email.html', html)
console.log(subject)
