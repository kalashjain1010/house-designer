import { ruleSuggestion } from '../src/model/suggest.ts'
import type { Project } from '../src/model/types.ts'

type Req = { method?: string; body?: { project?: Project } }
type Res = { status: (code: number) => Res; json: (body: unknown) => void; setHeader: (k: string, v: string) => void }

export default async function handler(req: Req, res: Res) {
  res.setHeader('cache-control', 'no-store')
  if (req.method !== 'POST') {
    res.status(405).json({ note: 'POST only' })
    return
  }
  const project = req.body?.project
  if (!project) {
    res.status(400).json({ note: 'Missing project' })
    return
  }
  const fallback = ruleSuggestion(project)
  const key = process.env.OPENAI_API_KEY
  if (!key) {
    res.status(200).json(fallback)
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
          { role: 'user', content: JSON.stringify({ plot: project.plot, rooms: project.floors[0]?.rooms ?? [] }) },
        ],
      }),
    })
    const data = (await ai.json()) as { choices?: { message?: { content?: string } }[] }
    const text = data.choices?.[0]?.message?.content ?? ''
    const parsed = JSON.parse(text) as { note?: string }
    res.status(200).json({ note: parsed.note || fallback.note, project: fallback.project })
  } catch {
    res.status(200).json(fallback)
  }
}
