// deno-lint-ignore no-import-prefix -- the Edge bundler and isolated tests share this pinned import without a global import map.
import { buildPushPayload, type PushSubscription } from 'npm:@block65/webcrypto-web-push@2.0.0'
import { json } from './license.ts'
import { allowedEndpoint, rpc, tokenPattern, vapid, type Vapid } from './push.ts'

type Job = Pick<PushSubscription, 'endpoint' | 'keys'> & { attempt: string; locale: string; slot: string }

async function send(job: Job, signing: Vapid) {
  if (!allowedEndpoint(job.endpoint)) return 'rejected'
  try {
    const payload = await buildPushPayload({
      data: { type: 'fanplanner-reminder', id: job.attempt, locale: job.locale, slot: job.slot },
      options: { ttl: 900, urgency: 'high', topic: 'fanplanner-activity' },
    }, { endpoint: job.endpoint, keys: job.keys, expirationTime: null }, signing)
    const result = await fetch(job.endpoint, {
      ...payload, redirect: 'error', signal: AbortSignal.timeout(6500),
    })
    await result.body?.cancel()
    if (result.status === 404 || result.status === 410) return 'expired'
    return result.ok ? 'accepted' : 'rejected'
  } catch {
    // The provider may already have received it. Never replay this slot.
    return 'unknown'
  }
}

export async function dispatch(request: Request) {
  const token = request.headers.get('X-Push-Dispatch')
  if (request.method !== 'POST' || !token || !tokenPattern.test(token)) {
    return json({ success: false }, 403)
  }
  try {
    const jobs = await rpc<Job[]>('claim', { p_token: token })
    if (!jobs.length) return json({ claimed: 0 })
    const signing = await vapid()
    const results = []
    for (let i = 0; i < jobs.length; i += 8) {
      results.push(...await Promise.all(jobs.slice(i, i + 8).map(async job => ({
        attempt: job.attempt, status: await send(job, signing),
      }))))
    }
    await rpc('finish', { p_results: results })
    return json({ claimed: jobs.length, accepted: results.filter(r => r.status === 'accepted').length })
  } catch (error) {
    return error instanceof Response ? error : json({ success: false }, 503)
  }
}
