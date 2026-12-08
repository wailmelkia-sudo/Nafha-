import {
  AssignExpr,
  BlockStmt,
  Expr,
  FuncDeclStmt,
  IdentifierExpr,
  IfBranch,
  IndexExpr,
  MemberExpr,
  Program,
  Stmt,
} from './ast';
import { Token, TokenType } from './tokens';

export class ParseError extends Error {
  line: number;
  column: number;

  constructor(message: string, line: number, column: number) {
    super(message);
    this.name = 'ParseError';
    this.line = line;
    this.column = column;
  }
}

export function parse(tokens: Token[]): Program {
  let current = 0;

  const peek = (offset = 0): Token => {
    const idx = current + offset;
    if (idx >= tokens.length) return tokens[tokens.length - 1];
    return tokens[idx];
  };

  const previous = (): Token => tokens[Math.max(0, current - 1)];
  const isAtEnd = (): boolean => peek().type === TokenType.EOF;

  const check = (type: TokenType): boolean => {
    if (isAtEnd()) return false;
    return peek().type === type;
  };

  const advance = (): Token => {
    if (!isAtEnd()) current++;
    return previous();
  };

  const match = (...types: TokenType[]): boolean => {
    for (const t of types) {
      if (check(t)) {
        advance();
        return true;
      }
    }
    return false;
  };

  const consume = (type: TokenType, message: string): Token => {
    if (check(type)) return advance();
    const tok = peek();
    throw new ParseError(
      `${message} (السطر ${tok.line}، العمود ${tok.column})`,
      tok.line,
      tok.column
    );
  };

  const skipSemicolons = () => {
    while (match(TokenType.SEMICOLON)) {
      // optional semicolons
    }
  };

  const parseProgram = (): Program => {
    const body: Stmt[] = [];
    skipSemicolons();
    while (!isAtEnd()) {
      body.push(parseStatement());
      skipSemicolons();
    }
    return { type: 'Program', body };
  };

  const parseBlock = (): BlockStmt => {
    const open = consume(TokenType.LBRACE, 'لازم تفتح البلوك بالقوس "{"');
    const statements: Stmt[] = [];
    skipSemicolons();
    while (!check(TokenType.RBRACE) && !isAtEnd()) {
      statements.push(parseStatement());
      skipSemicolons();
    }
    consume(TokenType.RBRACE, 'نسيت ما غلقتش البلوك بالقوس "}"');
    return { type: 'Block', statements, line: open.line };
  };

  const parseStatement = (): Stmt => {
    if (match(TokenType.KW_VAR, TokenType.KW_CONST)) {
      const kw = previous();
      const isConst = kw.type === TokenType.KW_CONST;
      const nameTok = consume(
        TokenType.IDENT,
        isConst ? 'لازم تكتب اسم الثابت بعد "ثابت"' : 'لازم تكتب اسم المتغير'
      );
      let initializer: Expr | null = null;
      if (match(TokenType.ASSIGN)) {
        initializer = parseExpression();
      } else if (isConst) {
        throw new ParseError(
          `الثابت "${nameTok.lexeme}" لازم تعطيلو قيمة مباشرة بـ "=" (السطر ${nameTok.line})`,
          nameTok.line,
          nameTok.column
        );
      }
      return {
        type: 'VarDecl',
        name: nameTok.lexeme,
        isConst,
        initializer,
        line: kw.line,
      };
    }

    if (match(TokenType.KW_FUNC)) {
      return parseFuncDecl();
    }

    if (match(TokenType.KW_IF)) {
      return parseIfStmt();
    }

    if (match(TokenType.KW_WHILE)) {
      const kw = previous();
      const condition = parseExpression();
      const body = parseBlock();
      return { type: 'WhileStmt', condition, body, line: kw.line };
    }

    if (match(TokenType.KW_REPEAT)) {
      const kw = previous();
      const count = parseExpression();
      match(TokenType.KW_TIMES); // optional 'مرات' / 'marat'
      const body = parseBlock();
      return { type: 'RepeatStmt', count, body, line: kw.line };
    }

    if (match(TokenType.KW_FOR)) {
      return parseForStmt();
    }

    if (match(TokenType.KW_RETURN)) {
      const kw = previous();
      let value: Expr | null = null;
      if (
        !check(TokenType.RBRACE) &&
        !check(TokenType.SEMICOLON) &&
        !isAtEnd() &&
        peek().line === kw.line
      ) {
        value = parseExpression();
      }
      return { type: 'ReturnStmt', value, line: kw.line };
    }

    if (match(TokenType.KW_BREAK)) {
      return { type: 'BreakStmt', line: previous().line };
    }

    if (match(TokenType.KW_CONTINUE)) {
      return { type: 'ContinueStmt', line: previous().line };
    }

    if (check(TokenType.LBRACE) && !isObjectLiteralStart()) {
      return parseBlock();
    }

    const expr = parseExpression();
    return { type: 'ExprStmt', expression: expr, line: expr.line };
  };

  const parseFuncDecl = (): FuncDeclStmt => {
    const kw = previous();
    const nameTok = consume(TokenType.IDENT, 'لازم تكتب اسم الدالة بعد "خدمة"');
    consume(TokenType.LPAREN, 'لازم تفتح قوس المعاملات "(" بعد اسم الدالة');
    const params: string[] = [];
    if (!check(TokenType.RPAREN)) {
      do {
        const param = consume(TokenType.IDENT, 'لازم تكتب اسم المعامل');
        params.push(param.lexeme);
      } while (match(TokenType.COMMA));
    }
    consume(TokenType.RPAREN, 'نسيت تغلق قوس المعاملات ")"');
    const body = parseBlock();
    return {
      type: 'FuncDecl',
      name: nameTok.lexeme,
      params,
      body,
      line: kw.line,
    };
  };

  const parseIfStmt = (): Stmt => {
    const kw = previous();
    const branches: IfBranch[] = [];
    const firstCond = parseExpression();
    const firstBody = parseBlock();
    branches.push({ condition: firstCond, body: firstBody });

    while (true) {
      if (match(TokenType.KW_ELIF)) {
        const cond = parseExpression();
        const body = parseBlock();
        branches.push({ condition: cond, body });
      } else if (check(TokenType.KW_ELSE) && peek(1).type === TokenType.KW_IF) {
        advance(); // consume 'ولا'
        advance(); // consume 'لوكان'
        const cond = parseExpression();
        const body = parseBlock();
        branches.push({ condition: cond, body });
      } else {
        break;
      }
    }

    let elseBranch: BlockStmt | null = null;
    if (match(TokenType.KW_ELSE)) {
      elseBranch = parseBlock();
    }

    return {
      type: 'IfStmt',
      branches,
      elseBranch,
      line: kw.line,
    };
  };

  const parseForStmt = (): Stmt => {
    const kw = previous();
    const varTok = consume(TokenType.IDENT, 'لازم تكتب اسم المتغير بعد "لكل"');

    if (match(TokenType.KW_FROM)) {
      const start = parseExpression();
      consume(TokenType.KW_TO, 'لازم تكتب "الى" بعد بداية المجال في حلقة لكل');
      const end = parseExpression();
      let step: Expr | null = null;
      if (match(TokenType.KW_STEP)) {
        step = parseExpression();
      }
      const body = parseBlock();
      return {
        type: 'ForRangeStmt',
        variable: varTok.lexeme,
        start,
        end,
        step,
        body,
        line: kw.line,
      };
    }

    if (match(TokenType.KW_IN)) {
      const iterable = parseExpression();
      const body = parseBlock();
      return {
        type: 'ForInStmt',
        variable: varTok.lexeme,
        iterable,
        body,
        line: kw.line,
      };
    }

    const tok = peek();
    throw new ParseError(
      `في حلقة "لكل"، لازم تستعمل "من ... الى" أو "في" (السطر ${tok.line})`,
      tok.line,
      tok.column
    );
  };

  const isObjectLiteralStart = (): boolean => {
    if (!check(TokenType.LBRACE)) return false;
    const next = peek(1);
    if (next.type === TokenType.RBRACE) return true;
    if (
      (next.type === TokenType.IDENT || next.type === TokenType.STRING) &&
      peek(2).type === TokenType.COLON
    ) {
      return true;
    }
    return false;
  };

  const parseExpression = (): Expr => parseAssignment();

  const parseAssignment = (): Expr => {
    const expr = parseOr();

    if (match(TokenType.ASSIGN, TokenType.PLUS_ASSIGN, TokenType.MINUS_ASSIGN)) {
      const op = previous();
      const value = parseAssignment();

      if (
        expr.type === 'Identifier' ||
        expr.type === 'Index' ||
        expr.type === 'Member'
      ) {
        const target = expr as IdentifierExpr | IndexExpr | MemberExpr;
        if (op.type === TokenType.ASSIGN) {
          return {
            type: 'Assign',
            target,
            value,
            line: op.line,
          } satisfies AssignExpr;
        }
        return {
          type: 'CompoundAssign',
          target,
          operator: op.type === TokenType.PLUS_ASSIGN ? '+=' : '-=',
          value,
          line: op.line,
        };
      }

      throw new ParseError(
        `ما تقدرش تحط قيمة فهاد المكان (السطر ${op.line})`,
        op.line,
        op.column
      );
    }

    return expr;
  };

  const parseOr = (): Expr => {
    let expr = parseAnd();
    while (match(TokenType.OR, TokenType.KW_OR)) {
      const op = previous();
      const right = parseAnd();
      expr = { type: 'Binary', operator: '||', left: expr, right, line: op.line };
    }
    return expr;
  };

  const parseAnd = (): Expr => {
    let expr = parseEquality();
    while (match(TokenType.AND, TokenType.KW_AND)) {
      const op = previous();
      const right = parseEquality();
      expr = { type: 'Binary', operator: '&&', left: expr, right, line: op.line };
    }
    return expr;
  };

  const parseEquality = (): Expr => {
    let expr = parseComparison();
    while (match(TokenType.EQ, TokenType.NEQ)) {
      const op = previous();
      const right = parseComparison();
      expr = { type: 'Binary', operator: op.lexeme, left: expr, right, line: op.line };
    }
    return expr;
  };

  const parseComparison = (): Expr => {
    let expr = parseAdditive();
    while (match(TokenType.LT, TokenType.GT, TokenType.LTE, TokenType.GTE)) {
      const op = previous();
      const right = parseAdditive();
      expr = { type: 'Binary', operator: op.lexeme, left: expr, right, line: op.line };
    }
    return expr;
  };

  const parseAdditive = (): Expr => {
    let expr = parseMultiplicative();
    while (match(TokenType.PLUS, TokenType.MINUS)) {
      const op = previous();
      const right = parseMultiplicative();
      expr = { type: 'Binary', operator: op.lexeme, left: expr, right, line: op.line };
    }
    return expr;
  };

  const parseMultiplicative = (): Expr => {
    let expr = parsePower();
    while (match(TokenType.STAR, TokenType.SLASH, TokenType.PERCENT)) {
      const op = previous();
      const right = parsePower();
      expr = { type: 'Binary', operator: op.lexeme, left: expr, right, line: op.line };
    }
    return expr;
  };

  const parsePower = (): Expr => {
    let expr = parseUnary();
    if (match(TokenType.POWER)) {
      const op = previous();
      const right = parsePower();
      expr = { type: 'Binary', operator: '**', left: expr, right, line: op.line };
    }
    return expr;
  };

  const parseUnary = (): Expr => {
    if (match(TokenType.BANG, TokenType.MINUS, TokenType.KW_NOT)) {
      const op = previous();
      const operand = parseUnary();
      return {
        type: 'Unary',
        operator: op.type === TokenType.MINUS ? '-' : '!',
        operand,
        line: op.line,
      };
    }
    return parsePostfix();
  };

  const parsePostfix = (): Expr => {
    let expr = parsePrimary();

    while (true) {
      if (match(TokenType.LPAREN)) {
        const paren = previous();
        const args: Expr[] = [];
        if (!check(TokenType.RPAREN)) {
          do {
            args.push(parseExpression());
          } while (match(TokenType.COMMA));
        }
        consume(TokenType.RPAREN, 'نسيت تغلق قوس استدعاء الدالة ")"');
        expr = { type: 'Call', callee: expr, args, line: paren.line };
      } else if (match(TokenType.LBRACKET)) {
        const bracket = previous();
        const index = parseExpression();
        consume(TokenType.RBRACKET, 'نسيت تغلق قوس الفهرس "]"');
        expr = { type: 'Index', object: expr, index, line: bracket.line };
      } else if (match(TokenType.DOT)) {
        const dot = previous();
        const prop = consume(TokenType.IDENT, 'لازم تكتب اسم الخاصية بعد النقطة "."');
        expr = { type: 'Member', object: expr, property: prop.lexeme, line: dot.line };
      } else {
        break;
      }
    }

    return expr;
  };

  const parsePrimary = (): Expr => {
    if (match(TokenType.NUMBER, TokenType.STRING, TokenType.KW_TRUE, TokenType.KW_FALSE, TokenType.KW_NULL)) {
      const tok = previous();
      return { type: 'Literal', value: tok.literal ?? null, line: tok.line };
    }

    if (match(TokenType.IDENT)) {
      const tok = previous();
      return { type: 'Identifier', name: tok.lexeme, line: tok.line };
    }

    if (match(TokenType.LPAREN)) {
      const expr = parseExpression();
      consume(TokenType.RPAREN, 'نسيت تغلق القوس ")"');
      return expr;
    }

    if (match(TokenType.LBRACKET)) {
      const bracket = previous();
      const elements: Expr[] = [];
      if (!check(TokenType.RBRACKET)) {
        do {
          if (check(TokenType.RBRACKET)) break;
          elements.push(parseExpression());
        } while (match(TokenType.COMMA));
      }
      consume(TokenType.RBRACKET, 'نسيت تغلق القائمة بـ "]"');
      return { type: 'ArrayLit', elements, line: bracket.line };
    }

    if (isObjectLiteralStart()) {
      const brace = advance();
      const entries: { key: string; value: Expr }[] = [];
      if (!check(TokenType.RBRACE)) {
        do {
          if (check(TokenType.RBRACE)) break;
          const keyTok = check(TokenType.STRING)
            ? advance()
            : consume(TokenType.IDENT, 'لازم تكتب اسم المفتاح داخل السجل');
          consume(TokenType.COLON, 'لازم تدير ":" بين المفتاح والقيمة');
          const value = parseExpression();
          entries.push({ key: String(keyTok.literal ?? keyTok.lexeme), value });
        } while (match(TokenType.COMMA));
      }
      consume(TokenType.RBRACE, 'نسيت تغلق السجل بـ "}"');
      return { type: 'ObjectLit', entries, line: brace.line };
    }

    const tok = peek();
    throw new ParseError(
      `تعبير غير متوقع "${tok.lexeme || 'نهاية الملف'}" في السطر ${tok.line}، العمود ${tok.column}`,
      tok.line,
      tok.column
    );
  };

  return parseProgram();
}
