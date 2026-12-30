type Req = { method?: string; body?: { project?: unknown } }
type Res = { status: (code: number) => Res; json: (body: unknown) => void; setHeader: (k: string, v: string) => void }

const FALLBACK =
  'Rule layout: keep walls inside the setback box, put living to the south, and leave a clear door path.'

export default async function handler(req: Req, res: Res) {
  res.setHeader('cache-control', 'no-store')
  if (req.method !== 'POST') {
    res.status(405).json({ note: 'POST only' })
    return
  }
  if (!req.body?.project) {
    res.status(400).json({ note: 'Missing project' })
    return
  }
  const key = process.env.OPENAI_API_KEY
  if (!key) {
    res.status(200).json({ note: FALLBACK })
    return
  }
  try {
    const ai = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
      body: JSON.stringify({
        model: 'gpt-4o-mini',
        messages: [
          {
            role: 'system',
            content:
              'You help lay out a small house. Reply with JSON only: {"note": string}. Do not invent a full project. Keep the note under 400 characters.',
          },
          { role: 'user', content: JSON.stringify(req.body.project) },
        ],
      }),
    })
    const data = (await ai.json()) as { choices?: { message?: { content?: string } }[] }
    const text = data.choices?.[0]?.message?.content ?? ''
    const parsed = JSON.parse(text) as { note?: string }
    res.status(200).json({ note: parsed.note || FALLBACK })
  } catch {
    res.status(200).json({ note: FALLBACK })
  }
}
