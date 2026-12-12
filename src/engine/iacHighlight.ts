import type { IacStackOption } from './iacGenerator';

export type IacTokenKind =
  | 'comment'
  | 'keyword'
  | 'key'
  | 'string'
  | 'literal'
  | 'plain';

export interface IacToken {
  kind: IacTokenKind;
  text: string;
}

const KEYWORDS_BY_LANG: Record<IacStackOption['language'], ReadonlySet<string>> = {
  hcl: new Set([
    'terraform',
    'required_version',
    'required_providers',
    'provider',
    'resource',
    'variable',
    'output',
    'module',
    'locals',
    'data',
  ]),
  typescript: new Set([
    'import',
    'from',
    'export',
    'const',
    'let',
    'new',
    'class',
    'extends',
    'constructor',
    'super',
    'as',
    'return',
    'type',
    'interface',
  ]),
  bicep: new Set([
    'targetScope',
    'param',
    'var',
    'resource',
    'output',
    'module',
    'string',
    'int',
    'bool',
  ]),
  yaml: new Set([
    'apiVersion',
    'kind',
    'metadata',
    'spec',
    'name',
    'services',
    'depends_on',
  ]),
  json: new Set(),
};

const LITERAL_WORDS = new Set(['true', 'false', 'null']);

function findCommentStart(line: string, marker: '#' | '//'): number {
  let quote: '"' | "'" | null = null;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (quote) {
      if (ch === '\\') {
        i += 1;
        continue;
      }
      if (ch === quote) {
        quote = null;
      }
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      continue;
    }
    if (marker === '#' && ch === '#') {
      return i;
    }
    if (marker === '//' && ch === '/' && line[i + 1] === '/') {
      return i;
    }
  }
  return -1;
}

function tokenizeCodeSegment(
  segment: string,
  language: IacStackOption['language'],
): IacToken[] {
  const tokens: IacToken[] = [];
  const keywords = KEYWORDS_BY_LANG[language];

  const push = (kind: IacTokenKind, text: string) => {
    if (!text) return;
    const prev = tokens[tokens.length - 1];
    if (prev && prev.kind === kind) {
      prev.text += text;
    } else {
      tokens.push({ kind, text });
    }
  };

  let i = 0;
  while (i < segment.length) {
    const ch = segment[i];

    // String literal ("..." or '...')
    if (ch === '"' || ch === "'") {
      const quote = ch;
      let j = i + 1;
      while (j < segment.length) {
        if (segment[j] === '\\') {
          j += 2;
          continue;
        }
        if (segment[j] === quote) {
          j += 1;
          break;
        }
        j += 1;
      }
      const raw = segment.slice(i, j);
      // In JSON, a quoted token followed immediately by ":" is an object key
      let lookahead = j;
      while (lookahead < segment.length && segment[lookahead] === ' ') {
        lookahead += 1;
      }
      const isJsonKey = language === 'json' && segment[lookahead] === ':';
      push(isJsonKey ? 'key' : 'string', raw);
      i = j;
      continue;
    }

    // Numbers (only outside identifiers)
    if (
      /[0-9]/.test(ch) &&
      (i === 0 || !/[A-Za-z0-9_-]/.test(segment[i - 1]))
    ) {
      let j = i + 1;
      while (j < segment.length && /[0-9.]/.test(segment[j])) {
        j += 1;
      }
      push('literal', segment.slice(i, j));
      i = j;
      continue;
    }

    // Identifiers, keywords, booleans, and attribute keys
    if (/[A-Za-z_]/.test(ch)) {
      let j = i + 1;
      while (j < segment.length && /[A-Za-z0-9_-]/.test(segment[j])) {
        j += 1;
      }
      const word = segment.slice(i, j);

      let lookahead = j;
      while (lookahead < segment.length && segment[lookahead] === ' ') {
        lookahead += 1;
      }
      const nextChar = segment[lookahead];

      if (keywords.has(word)) {
        push('keyword', word);
      } else if (LITERAL_WORDS.has(word)) {
        push('literal', word);
      } else if (
        (language === 'yaml' && nextChar === ':') ||
        (language === 'hcl' && nextChar === '=' && segment[lookahead + 1] !== '=') ||
        ((language === 'typescript' || language === 'bicep') && nextChar === ':')
      ) {
        push('key', word);
      } else {
        push('plain', word);
      }
      i = j;
      continue;
    }

    push('plain', ch);
    i += 1;
  }

  return tokens;
}

export function tokenizeIacLine(
  line: string,
  language: IacStackOption['language'],
): IacToken[] {
  if (line.length === 0) {
    return [{ kind: 'plain', text: ' ' }];
  }

  // JSON explanatory metadata lines ("_stackExplanation", "_providerExplanation")
  if (language === 'json' && /^\s*"_[A-Za-z0-9]+":/.test(line)) {
    return [{ kind: 'comment', text: line }];
  }

  const marker: '#' | '//' | null =
    language === 'hcl' || language === 'yaml'
      ? '#'
      : language === 'typescript' || language === 'bicep'
        ? '//'
        : null;

  if (marker) {
    const commentIndex = findCommentStart(line, marker);
    if (commentIndex === 0) {
      return [{ kind: 'comment', text: line }];
    }
    if (commentIndex > 0) {
      const codePart = line.slice(0, commentIndex);
      const commentPart = line.slice(commentIndex);
      const trimmedCode = codePart.trim();
      if (trimmedCode.length === 0) {
        return [{ kind: 'comment', text: line }];
      }
      return [
        ...tokenizeCodeSegment(codePart, language),
        { kind: 'comment', text: commentPart },
      ];
    }
  }

  return tokenizeCodeSegment(line, language);
}

export function tokenizeIacCode(
  code: string,
  language: IacStackOption['language'],
): IacToken[][] {
  return code.split('\n').map(line => tokenizeIacLine(line, language));
}
