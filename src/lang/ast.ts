export type Stmt =
  | VarDeclStmt
  | BlockStmt
  | IfStmt
  | WhileStmt
  | RepeatStmt
  | ForRangeStmt
  | ForInStmt
  | FuncDeclStmt
  | ReturnStmt
  | BreakStmt
  | ContinueStmt
  | ExprStmt;

export interface Program {
  type: 'Program';
  body: Stmt[];
}

export interface VarDeclStmt {
  type: 'VarDecl';
  name: string;
  isConst: boolean;
  initializer: Expr | null;
  line: number;
}

export interface BlockStmt {
  type: 'Block';
  statements: Stmt[];
  line: number;
}

export interface IfBranch {
  condition: Expr;
  body: BlockStmt;
}

export interface IfStmt {
  type: 'IfStmt';
  branches: IfBranch[];
  elseBranch: BlockStmt | null;
  line: number;
}

export interface WhileStmt {
  type: 'WhileStmt';
  condition: Expr;
  body: BlockStmt;
  line: number;
}

export interface RepeatStmt {
  type: 'RepeatStmt';
  count: Expr;
  body: BlockStmt;
  line: number;
}

export interface ForRangeStmt {
  type: 'ForRangeStmt';
  variable: string;
  start: Expr;
  end: Expr;
  step: Expr | null;
  body: BlockStmt;
  line: number;
}

export interface ForInStmt {
  type: 'ForInStmt';
  variable: string;
  iterable: Expr;
  body: BlockStmt;
  line: number;
}

export interface FuncDeclStmt {
  type: 'FuncDecl';
  name: string;
  params: string[];
  body: BlockStmt;
  line: number;
}

export interface ReturnStmt {
  type: 'ReturnStmt';
  value: Expr | null;
  line: number;
}

export interface BreakStmt {
  type: 'BreakStmt';
  line: number;
}

export interface ContinueStmt {
  type: 'ContinueStmt';
  line: number;
}

export interface ExprStmt {
  type: 'ExprStmt';
  expression: Expr;
  line: number;
}

export type Expr =
  | LiteralExpr
  | IdentifierExpr
  | UnaryExpr
  | BinaryExpr
  | AssignExpr
  | CompoundAssignExpr
  | CallExpr
  | IndexExpr
  | MemberExpr
  | ArrayLitExpr
  | ObjectLitExpr;

export interface LiteralExpr {
  type: 'Literal';
  value: number | string | boolean | null;
  line: number;
}

export interface IdentifierExpr {
  type: 'Identifier';
  name: string;
  line: number;
}

export interface UnaryExpr {
  type: 'Unary';
  operator: string;
  operand: Expr;
  line: number;
}

export interface BinaryExpr {
  type: 'Binary';
  operator: string;
  left: Expr;
  right: Expr;
  line: number;
}

export interface AssignExpr {
  type: 'Assign';
  target: IdentifierExpr | IndexExpr | MemberExpr;
  value: Expr;
  line: number;
}

export interface CompoundAssignExpr {
  type: 'CompoundAssign';
  target: IdentifierExpr | IndexExpr | MemberExpr;
  operator: '+=' | '-=';
  value: Expr;
  line: number;
}

export interface CallExpr {
  type: 'Call';
  callee: Expr;
  args: Expr[];
  line: number;
}

export interface IndexExpr {
  type: 'Index';
  object: Expr;
  index: Expr;
  line: number;
}

export interface MemberExpr {
  type: 'Member';
  object: Expr;
  property: string;
  line: number;
}

export interface ArrayLitExpr {
  type: 'ArrayLit';
  elements: Expr[];
  line: number;
}

export interface ObjectLitExpr {
  type: 'ObjectLit';
  entries: { key: string; value: Expr }[];
  line: number;
}
