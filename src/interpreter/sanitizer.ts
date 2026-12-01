import { Role } from '../protocol.js';

export interface SanitizedMessage {
  role: Role;
  content: string;
}

export function sanitizeMessages(messages: any[]): SanitizedMessage[] {
  if (!Array.isArray(messages) || messages.length === 0) {
    return [{ role: 'user', content: '(empty prompt)' }];
  }

  return messages.map((m) => {
    let role: Role = 'user';
    const rawRole = String(m?.role || 'user').toLowerCase();

    if (rawRole === 'system') role = 'system';
    else if (rawRole === 'assistant' || rawRole === 'tool' || rawRole === 'function') role = 'assistant';
    else role = 'user';

    let content = typeof m?.content === 'string' ? m.content : '';
    if (!content) content = '(empty message)';

    return { role, content };
  });
}
