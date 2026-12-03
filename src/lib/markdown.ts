const TASK_LIST_LINE_RE = /^(\s*(?:[-*+]|\d+[.)])\s+\[)([ xX])(\].*)$/

export function toggleMarkdownTaskAtLine(markdown: string, lineNumber: number): string {
  const lines = markdown.split('\n')
  const index = lineNumber - 1
  const line = lines[index]
  if (line === undefined) {
    return markdown
  }

  const match = TASK_LIST_LINE_RE.exec(line)
  if (!match) {
    return markdown
  }

  const nextMark = match[2] === ' ' ? 'x' : ' '
  lines[index] = `${match[1]}${nextMark}${match[3]}`
  return lines.join('\n')
}

export function getChecklistProgress(markdown: string): { done: number; total: number } | null {
  let total = 0
  let done = 0

  for (const line of markdown.split('\n')) {
    const match = TASK_LIST_LINE_RE.exec(line)
    if (!match) {
      continue
    }
    total += 1
    if (match[2] !== ' ') {
      done += 1
    }
  }

  return total > 0 ? { done, total } : null
}
