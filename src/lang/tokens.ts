export enum TokenType {
  // Literals
  NUMBER = 'NUMBER',
  STRING = 'STRING',
  IDENT = 'IDENT',

  // Keywords - Declarations & Control Flow
  KW_VAR = 'KW_VAR',           // دير، متغير، dir
  KW_CONST = 'KW_CONST',       // ثابت، tabet
  KW_FUNC = 'KW_FUNC',         // خدمة، دالة، khedma، dala
  KW_RETURN = 'KW_RETURN',     // رجع، reja3
  KW_IF = 'KW_IF',             // لوكان، اذا، إذا، loukan، ila
  KW_ELIF = 'KW_ELIF',         // ولا_لوكان، wela_loukan
  KW_ELSE = 'KW_ELSE',         // ولا، والا، wela، sinon
  KW_WHILE = 'KW_WHILE',       // مدام، مادام، madam
  KW_REPEAT = 'KW_REPEAT',     // عاود، تعاود، 3awed
  KW_TIMES = 'KW_TIMES',       // مرات، مرة، marat
  KW_FOR = 'KW_FOR',           // لكل، lkoul
  KW_FROM = 'KW_FROM',         // من، men
  KW_TO = 'KW_TO',             // الى، إلى
  KW_STEP = 'KW_STEP',         // بخطوة، step
  KW_IN = 'KW_IN',             // في، fi
  KW_BREAK = 'KW_BREAK',       // حبس، 7abes
  KW_CONTINUE = 'KW_CONTINUE', // كمل، kemel

  // Boolean & Null
  KW_TRUE = 'KW_TRUE',         // صح، sa7
  KW_FALSE = 'KW_FALSE',       // غلط، ghalet
  KW_NULL = 'KW_NULL',         // والو، walou

  // Logical keywords
  KW_AND = 'KW_AND',           // و، w
  KW_OR = 'KW_OR',             // أو، او، wala
  KW_NOT = 'KW_NOT',           // ماشي، machi

  // Operators
  PLUS = 'PLUS',
  MINUS = 'MINUS',
  STAR = 'STAR',
  SLASH = 'SLASH',
  PERCENT = 'PERCENT',
  POWER = 'POWER',             // **
  ASSIGN = 'ASSIGN',           // =
  PLUS_ASSIGN = 'PLUS_ASSIGN', // +=
  MINUS_ASSIGN = 'MINUS_ASSIGN', // -=
  EQ = 'EQ',                   // ==
  NEQ = 'NEQ',                 // !=
  LT = 'LT',                   // <
  GT = 'GT',                   // >
  LTE = 'LTE',                 // <=
  GTE = 'GTE',                 // >=
  AND = 'AND',                 // &&
  OR = 'OR',                   // ||
  BANG = 'BANG',               // !

  // Delimiters
  LPAREN = 'LPAREN',
  RPAREN = 'RPAREN',
  LBRACE = 'LBRACE',
  RBRACE = 'RBRACE',
  LBRACKET = 'LBRACKET',
  RBRACKET = 'RBRACKET',
  COMMA = 'COMMA',
  COLON = 'COLON',
  DOT = 'DOT',
  SEMICOLON = 'SEMICOLON',

  EOF = 'EOF',
}

export interface Token {
  type: TokenType;
  lexeme: string;
  literal?: number | string | boolean | null;
  line: number;
  column: number;
}

export const KEYWORDS: Record<string, TokenType> = {
  // Variables
  'دير': TokenType.KW_VAR,
  'متغير': TokenType.KW_VAR,
  'dir': TokenType.KW_VAR,
  'ثابت': TokenType.KW_CONST,
  'tabet': TokenType.KW_CONST,

  // Functions
  'خدمة': TokenType.KW_FUNC,
  'دالة': TokenType.KW_FUNC,
  'khedma': TokenType.KW_FUNC,
  'dala': TokenType.KW_FUNC,
  'رجع': TokenType.KW_RETURN,
  'reja3': TokenType.KW_RETURN,

  // Conditionals
  'لوكان': TokenType.KW_IF,
  'اذا': TokenType.KW_IF,
  'إذا': TokenType.KW_IF,
  'loukan': TokenType.KW_IF,
  'ila': TokenType.KW_IF,
  'ولا_لوكان': TokenType.KW_ELIF,
  'wela_loukan': TokenType.KW_ELIF,
  'ولا': TokenType.KW_ELSE,
  'والا': TokenType.KW_ELSE,
  'wela': TokenType.KW_ELSE,
  'sinon': TokenType.KW_ELSE,

  // Loops
  'مدام': TokenType.KW_WHILE,
  'مادام': TokenType.KW_WHILE,
  'madam': TokenType.KW_WHILE,
  'عاود': TokenType.KW_REPEAT,
  'تعاود': TokenType.KW_REPEAT,
  '3awed': TokenType.KW_REPEAT,
  'مرات': TokenType.KW_TIMES,
  'مرة': TokenType.KW_TIMES,
  'marat': TokenType.KW_TIMES,
  'لكل': TokenType.KW_FOR,
  'lkoul': TokenType.KW_FOR,
  'من': TokenType.KW_FROM,
  'men': TokenType.KW_FROM,
  'الى': TokenType.KW_TO,
  'إلى': TokenType.KW_TO,
  'بخطوة': TokenType.KW_STEP,
  'step': TokenType.KW_STEP,
  'في': TokenType.KW_IN,
  'fi': TokenType.KW_IN,
  'حبس': TokenType.KW_BREAK,
  '7abes': TokenType.KW_BREAK,
  'كمل': TokenType.KW_CONTINUE,
  'kemel': TokenType.KW_CONTINUE,

  // Values
  'صح': TokenType.KW_TRUE,
  'sa7': TokenType.KW_TRUE,
  'غلط': TokenType.KW_FALSE,
  'ghalet': TokenType.KW_FALSE,
  'والو': TokenType.KW_NULL,
  'walou': TokenType.KW_NULL,

  // Logical
  'و': TokenType.KW_AND,
  'w': TokenType.KW_AND,
  'او': TokenType.KW_OR,
  'أو': TokenType.KW_OR,
  'wala': TokenType.KW_OR,
  'ماشي': TokenType.KW_NOT,
  'machi': TokenType.KW_NOT,
};
