import { KEYWORDS, Token, TokenType } from './tokens';

export class LexerError extends Error {
  line: number;
  column: number;

  constructor(message: string, line: number, column: number) {
    super(message);
    this.name = 'LexerError';
    this.line = line;
    this.column = column;
  }
}

const ARABIC_DIGITS: Record<string, string> = {
  '٠': '0',
  '١': '1',
  '٢': '2',
  '٣': '3',
  '٤': '4',
  '٥': '5',
  '٦': '6',
  '٧': '7',
  '٨': '8',
  '٩': '9',
};

function isDigit(ch: string): boolean {
  return (ch >= '0' && ch <= '9') || ch in ARABIC_DIGITS;
}

function normalizeDigits(str: string): string {
  return str.replace(/[٠-٩]/g, (d) => ARABIC_DIGITS[d] ?? d);
}

function isArabicLetter(ch: string): boolean {
  const code = ch.charCodeAt(0);
  // Arabic letters & presentation forms, excluding Arabic punctuation (، ؛ ؟) and Arabic-Indic digits
  if (ch in ARABIC_DIGITS) return false;
  if (ch === '،' || ch === '؛' || ch === '؟' || ch === 'ـ') return false;
  return (
    (code >= 0x0621 && code <= 0x064a) ||
    (code >= 0x066e && code <= 0x06d3) ||
    code === 0x0671
  );
}

function isAlphaStart(ch: string): boolean {
  return (
    (ch >= 'a' && ch <= 'z') ||
    (ch >= 'A' && ch <= 'Z') ||
    ch === '_' ||
    isArabicLetter(ch)
  );
}

function isAlphaNumeric(ch: string): boolean {
  return isAlphaStart(ch) || isDigit(ch);
}

export function tokenize(source: string): Token[] {
  const tokens: Token[] = [];
  let current = 0;
  let line = 1;
  let column = 1;

  const isAtEnd = () => current >= source.length;
  const peek = (offset = 0) => source[current + offset] ?? '\0';

  const advance = () => {
    const ch = source[current++];
    if (ch === '\n') {
      line++;
      column = 1;
    } else {
      column++;
    }
    return ch;
  };

  const addToken = (
    type: TokenType,
    lexeme: string,
    startLine: number,
    startCol: number,
    literal?: number | string | boolean | null
  ) => {
    tokens.push({ type, lexeme, literal, line: startLine, column: startCol });
  };

  while (!isAtEnd()) {
    const startLine = line;
    const startCol = column;
    const ch = peek();

    // Whitespace
    if (ch === ' ' || ch === '\r' || ch === '\t' || ch === '\n') {
      advance();
      continue;
    }

    // Comments (# or // or /* ... */)
    if (ch === '#') {
      while (!isAtEnd() && peek() !== '\n') advance();
      continue;
    }
    if (ch === '/' && peek(1) === '/') {
      while (!isAtEnd() && peek() !== '\n') advance();
      continue;
    }
    if (ch === '/' && peek(1) === '*') {
      advance();
      advance();
      while (!isAtEnd() && !(peek() === '*' && peek(1) === '/')) {
        advance();
      }
      if (isAtEnd()) {
        throw new LexerError(
          `خطأ في التعليق (السطر ${startLine}): فتحت تعليق /* وما غلقتوش بـ */`,
          startLine,
          startCol
        );
      }
      advance();
      advance();
      continue;
    }

    // Single or double-char operators & delimiters
    if (ch === '(') {
      advance();
      addToken(TokenType.LPAREN, '(', startLine, startCol);
      continue;
    }
    if (ch === ')') {
      advance();
      addToken(TokenType.RPAREN, ')', startLine, startCol);
      continue;
    }
    if (ch === '{') {
      advance();
      addToken(TokenType.LBRACE, '{', startLine, startCol);
      continue;
    }
    if (ch === '}') {
      advance();
      addToken(TokenType.RBRACE, '}', startLine, startCol);
      continue;
    }
    if (ch === '[') {
      advance();
      addToken(TokenType.LBRACKET, '[', startLine, startCol);
      continue;
    }
    if (ch === ']') {
      advance();
      addToken(TokenType.RBRACKET, ']', startLine, startCol);
      continue;
    }
    if (ch === ',' || ch === '،') {
      advance();
      addToken(TokenType.COMMA, ch, startLine, startCol);
      continue;
    }
    if (ch === ':') {
      advance();
      addToken(TokenType.COLON, ':', startLine, startCol);
      continue;
    }
    if (ch === '.') {
      advance();
      addToken(TokenType.DOT, '.', startLine, startCol);
      continue;
    }
    if (ch === ';' || ch === '؛') {
      advance();
      addToken(TokenType.SEMICOLON, ch, startLine, startCol);
      continue;
    }
    if (ch === '+') {
      advance();
      if (peek() === '=') {
        advance();
        addToken(TokenType.PLUS_ASSIGN, '+=', startLine, startCol);
      } else {
        addToken(TokenType.PLUS, '+', startLine, startCol);
      }
      continue;
    }
    if (ch === '-') {
      advance();
      if (peek() === '=') {
        advance();
        addToken(TokenType.MINUS_ASSIGN, '-=', startLine, startCol);
      } else {
        addToken(TokenType.MINUS, '-', startLine, startCol);
      }
      continue;
    }
    if (ch === '*') {
      advance();
      if (peek() === '*') {
        advance();
        addToken(TokenType.POWER, '**', startLine, startCol);
      } else {
        addToken(TokenType.STAR, '*', startLine, startCol);
      }
      continue;
    }
    if (ch === '/') {
      advance();
      addToken(TokenType.SLASH, '/', startLine, startCol);
      continue;
    }
    if (ch === '%') {
      advance();
      addToken(TokenType.PERCENT, '%', startLine, startCol);
      continue;
    }
    if (ch === '=') {
      advance();
      if (peek() === '=') {
        advance();
        addToken(TokenType.EQ, '==', startLine, startCol);
      } else {
        addToken(TokenType.ASSIGN, '=', startLine, startCol);
      }
      continue;
    }
    if (ch === '!') {
      advance();
      if (peek() === '=') {
        advance();
        addToken(TokenType.NEQ, '!=', startLine, startCol);
      } else {
        addToken(TokenType.BANG, '!', startLine, startCol);
      }
      continue;
    }
    if (ch === '<') {
      advance();
      if (peek() === '=') {
        advance();
        addToken(TokenType.LTE, '<=', startLine, startCol);
      } else {
        addToken(TokenType.LT, '<', startLine, startCol);
      }
      continue;
    }
    if (ch === '>') {
      advance();
      if (peek() === '=') {
        advance();
        addToken(TokenType.GTE, '>=', startLine, startCol);
      } else {
        addToken(TokenType.GT, '>', startLine, startCol);
      }
      continue;
    }
    if (ch === '&' && peek(1) === '&') {
      advance();
      advance();
      addToken(TokenType.AND, '&&', startLine, startCol);
      continue;
    }
    if (ch === '|' && peek(1) === '|') {
      advance();
      advance();
      addToken(TokenType.OR, '||', startLine, startCol);
      continue;
    }

    // Strings ("..." or '...' or «...»)
    if (ch === '"' || ch === "'" || ch === '«') {
      const closing = ch === '«' ? '»' : ch;
      advance();
      let value = '';
      while (!isAtEnd() && peek() !== closing) {
        if (peek() === '\n') {
          throw new LexerError(
            `خطأ في النص (السطر ${startLine}): نسيت ما غلقتش النص بـ ${closing}`,
            startLine,
            startCol
          );
        }
        if (peek() === '\\') {
          advance();
          const esc = advance();
          if (esc === 'n') value += '\n';
          else if (esc === 't') value += '\t';
          else if (esc === '\\') value += '\\';
          else if (esc === '"') value += '"';
          else if (esc === "'") value += "'";
          else value += esc;
        } else {
          value += advance();
        }
      }
      if (isAtEnd()) {
        throw new LexerError(
          `خطأ في النص (السطر ${startLine}): النص بقى مفتوح وما تغلقش بـ ${closing}`,
          startLine,
          startCol
        );
      }
      advance(); // consume closing quote
      addToken(TokenType.STRING, value, startLine, startCol, value);
      continue;
    }

    // Support Arabizi keywords/identifiers starting with '3' or '7' followed by Latin letter (e.g. 3awed, 7abes, 3achwa2i)
    if ((ch === '3' || ch === '7') && /[a-zA-Z]/.test(peek(1))) {
      let lexeme = '';
      while (!isAtEnd() && isAlphaNumeric(peek())) {
        lexeme += advance();
      }
      const lower = lexeme.toLowerCase();
      const kwType = KEYWORDS[lower];
      if (kwType !== undefined) {
        let lit: boolean | null | undefined;
        if (kwType === TokenType.KW_TRUE) lit = true;
        else if (kwType === TokenType.KW_FALSE) lit = false;
        else if (kwType === TokenType.KW_NULL) lit = null;
        addToken(kwType, lexeme, startLine, startCol, lit);
      } else {
        addToken(TokenType.IDENT, lexeme, startLine, startCol);
      }
      continue;
    }

    // Numbers (ASCII or Arabic-Indic digits)
    if (isDigit(ch)) {
      let raw = '';
      while (!isAtEnd() && isDigit(peek())) {
        raw += advance();
      }
      if (peek() === '.' && isDigit(peek(1))) {
        raw += advance();
        while (!isAtEnd() && isDigit(peek())) {
          raw += advance();
        }
      }
      const numVal = Number(normalizeDigits(raw));
      addToken(TokenType.NUMBER, raw, startLine, startCol, numVal);
      continue;
    }

    // Identifiers & Keywords
    if (isAlphaStart(ch)) {
      let lexeme = '';
      while (!isAtEnd() && isAlphaNumeric(peek())) {
        lexeme += advance();
      }
      const kwType = KEYWORDS[lexeme] ?? KEYWORDS[lexeme.toLowerCase()];
      if (kwType !== undefined) {
        let lit: boolean | null | undefined;
        if (kwType === TokenType.KW_TRUE) lit = true;
        else if (kwType === TokenType.KW_FALSE) lit = false;
        else if (kwType === TokenType.KW_NULL) lit = null;
        addToken(kwType, lexeme, startLine, startCol, lit);
      } else {
        addToken(TokenType.IDENT, lexeme, startLine, startCol);
      }
      continue;
    }

    throw new LexerError(
      `حرف ماشي معروف "${ch}" في السطر ${startLine}، العمود ${startCol}`,
      startLine,
      startCol
    );
  }

  tokens.push({
    type: TokenType.EOF,
    lexeme: '',
    line,
    column,
  });

  return tokens;
}
