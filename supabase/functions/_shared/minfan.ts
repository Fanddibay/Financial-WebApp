import { json, post, required, rpc } from './license.ts'

export const minfan = post(async (body, key, device) => {
  if (
    body.consent !== true || typeof body.message !== 'string' || !body.message.trim() ||
    body.message.length > 1500
  ) return json({}, 400)
  const access = await rpc('check', key, device)
  if (!access.success || access.data?.status !== 'active' || access.data.device_id !== device) {
    return json({}, 403)
  }
  const summary = Object.fromEntries(
    ['totalIncome', 'totalExpenses', 'balance'].filter((k) => Number.isFinite(body[k])).map(
      (k) => [k, body[k]],
    ),
  )
  const language = body.locale === 'en' ? 'English' : 'Indonesian'
  const response = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: 'Bearer ' + required('OPENAI_API_KEY'),
    },
    body: JSON.stringify({
      model: required('OPENAI_MODEL'),
      max_completion_tokens: 500,
      store: false,
      messages: [
        {
          role: 'system',
          content: 'You are Minfan. Answer personal budgeting questions briefly in ' + language +
            '. Amounts are IDR. Summary ' + JSON.stringify(summary),
        },
        { role: 'user', content: body.message },
      ],
    }),
    signal: AbortSignal.timeout(15000),
  })
  if (!response.ok) return json({}, 503)
  const reply = (await response.json())?.choices?.[0]?.message?.content
  return typeof reply === 'string' && reply.trim() ? json({ reply }) : json({}, 503)
})
